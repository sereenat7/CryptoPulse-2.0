"""
Celery Scan Tasks for CryptoPulse.
Background task workers for running scans asynchronously.
"""

import asyncio
import json
import logging
from datetime import datetime, timezone

from workers.celery_app import celery_app

logger = logging.getLogger("cryptopulse.worker")


def _run_async(coro):
    """Run an async function in a sync context (for Celery tasks)."""
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            import concurrent.futures
            with concurrent.futures.ThreadPoolExecutor() as pool:
                return pool.submit(asyncio.run, coro).result()
        return loop.run_until_complete(coro)
    except RuntimeError:
        return asyncio.run(coro)


@celery_app.task(bind=True, name="workers.scan_tasks.run_full_scan", max_retries=2)
def run_full_scan(self, domain: str, scan_id: str, email: str = None):
    """
    Run a full 5-layer scan as a background Celery task.
    Updates scan status in memory/DB as it progresses.
    """
    from scanner.discovery import (
        validate_domain, ct_log_search, resolve_subdomains,
        resolve_cname_chain, discover_ecosystem, classify_vendor_role,
        extract_root_domain
    )
    from scanner.tls_scanner import scan_single_host, scan_hosts_batch, categorize_endpoint
    from scanner.qms_engine import (
        calculate_endpoint_qms, calculate_bank_qms, calculate_ecosystem_qms,
        calculate_confidentiality_horizon, get_threat_attribution, get_tier
    )
    from scanner.cbom_generator import generate_cbom

    logger.info(f"[CELERY] Starting full scan: {domain} (ID: {scan_id})")

    try:
        self.update_state(state="PROGRESS", meta={"step": "discovery", "progress": 10})

        # Layer 1: CT Log Discovery
        ct_domains = _run_async(ct_log_search(domain))
        self.update_state(state="PROGRESS", meta={"step": "ct_logs", "progress": 20, "ct_count": len(ct_domains)})

        # Layer 2: DNS Resolution
        all_hosts = set()
        all_hosts.add(domain)
        for d in ct_domains[:30]:
            all_hosts.add(d)

        subdomains = _run_async(resolve_subdomains(list(all_hosts)))
        live_hosts = [s for s in subdomains if s.get("resolved")]
        self.update_state(state="PROGRESS", meta={"step": "dns", "progress": 35, "live_hosts": len(live_hosts)})

        # Layer 3: TLS Scanning
        hosts_to_scan = [s["hostname"] for s in live_hosts[:50]]
        if domain not in hosts_to_scan:
            hosts_to_scan.insert(0, domain)

        tls_results = _run_async(scan_hosts_batch(hosts_to_scan, max_concurrent=10))
        successful_tls = [r for r in tls_results if r.get("success")]
        self.update_state(state="PROGRESS", meta={"step": "tls", "progress": 60, "scanned": len(tls_results), "successful": len(successful_tls)})

        # Layer 4: Ecosystem Discovery
        cname_data = {}
        for host in hosts_to_scan[:20]:
            chain = _run_async(resolve_cname_chain(host))
            if chain:
                cname_data[host] = chain

        ecosystem = discover_ecosystem(cname_data, successful_tls)
        vendor_data = []
        for vendor_domain, info in ecosystem.items():
            role = classify_vendor_role(vendor_domain, info)
            vendor_data.append({
                "domain": vendor_domain,
                "role": role,
                "endpoint_count": info.get("endpoint_count", 0),
                "tls_results": info.get("tls_results", []),
            })

        self.update_state(state="PROGRESS", meta={"step": "ecosystem", "progress": 80, "vendors": len(vendor_data)})

        # Layer 5: QMS + CBOM
        for r in tls_results:
            r["qms"] = calculate_endpoint_qms(r)
            r["category"] = categorize_endpoint(r.get("hostname", ""))

        bank_qms_data = calculate_bank_qms(tls_results)
        ecosystem_qms_data = calculate_ecosystem_qms(tls_results, vendor_data)
        conf_horizon = calculate_confidentiality_horizon(bank_qms_data["score"])

        cbom = generate_cbom(
            scan_id=scan_id,
            domain=domain,
            bank_qms_data=bank_qms_data,
            ecosystem_qms_data=ecosystem_qms_data,
            tls_results=tls_results,
            vendor_data=vendor_data,
            confidentiality_horizon=conf_horizon,
        )

        # Build results
        results = {
            "scanId": scan_id,
            "domain": domain,
            "scanDate": datetime.now(timezone.utc).isoformat(),
            "bankQms": bank_qms_data["score"],
            "ecosystemQms": ecosystem_qms_data["score"],
            "tier": bank_qms_data["tier"],
            "tierLabel": bank_qms_data.get("tier_label", ""),
            "endpoints": {
                "total": len(tls_results),
                "successful": len(successful_tls),
                "failed": len(tls_results) - len(successful_tls),
            },
            "vendorCount": len(vendor_data),
            "hndlStatus": conf_horizon.get("hndl_status", "UNKNOWN"),
            "crqcEstimate": conf_horizon.get("crqc_estimate", "2032-2035"),
            "source": "celery_worker",
        }

        logger.info(f"[CELERY] Scan complete: {domain} — QMS {bank_qms_data['score']}")

        return {
            "status": "completed",
            "scan_id": scan_id,
            "domain": domain,
            "results": results,
            "cbom_component_count": len(cbom.get("components", [])),
        }

    except Exception as e:
        logger.error(f"[CELERY] Scan failed for {domain}: {e}")
        self.update_state(state="FAILURE", meta={"error": str(e)})
        raise self.retry(exc=e, countdown=60)


@celery_app.task(bind=True, name="workers.scan_tasks.run_quick_scan")
def run_quick_scan(self, domain: str):
    """Run a quick single-host TLS scan."""
    from scanner.discovery import validate_domain
    from scanner.tls_scanner import scan_single_host
    from scanner.qms_engine import calculate_endpoint_qms, get_tier, get_tier_label

    logger.info(f"[CELERY] Quick scan: {domain}")

    try:
        clean_domain = validate_domain(domain)
        tls_result = _run_async(scan_single_host(clean_domain))

        if tls_result.get("success"):
            qms = calculate_endpoint_qms(tls_result)
            tier = get_tier(qms)
            return {
                "domain": clean_domain,
                "qms": qms,
                "tier": tier,
                "tier_label": get_tier_label(tier),
                "tls_version": tls_result.get("tls_version"),
                "key_algorithm": tls_result.get("key_info", {}).get("algorithm"),
                "key_size": tls_result.get("key_info", {}).get("size"),
            }
        return {"domain": clean_domain, "error": tls_result.get("error", "Scan failed")}

    except Exception as e:
        logger.error(f"[CELERY] Quick scan failed for {domain}: {e}")
        return {"domain": domain, "error": str(e)}


@celery_app.task(bind=True, name="workers.scan_tasks.run_osint_enrichment")
def run_osint_enrichment(self, domain: str, api_keys: dict = None):
    """Run OSINT enrichment as a background task."""
    from scanner.osint_enrichment import enrich_domain

    logger.info(f"[CELERY] OSINT enrichment: {domain}")

    try:
        result = _run_async(enrich_domain(domain, api_keys or {}))
        return result
    except Exception as e:
        logger.error(f"[CELERY] OSINT failed for {domain}: {e}")
        return {"domain": domain, "error": str(e)}
