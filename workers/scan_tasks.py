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
def run_full_scan(self, domain: str, scan_id: str, email: str = None, mode: str = "standard"):
    """
    Run a full scan as a background Celery task using the discovery-first
    ScanPipeline (crawler → classify → probe → correlate → score).

    Progress states: PROGRESS → COMPLETED / FAILURE
    """
    from scanner.pipeline import run_scan
    from scanner.discovery import validate_domain

    logger.info(f"[CELERY] Starting {mode} scan: {domain} (ID: {scan_id})")

    try:
        clean_domain = validate_domain(domain)

        self.update_state(state="PROGRESS", meta={
            "step": "graph_build", "progress": 10,
            "message": "Building asset graph (crawler + connectors)…"
        })

        # Run the full discovery-first pipeline
        summary = _run_async(run_scan(clean_domain, mode=mode))

        self.update_state(state="PROGRESS", meta={
            "step": "scoring", "progress": 90,
            "message": "Scoring complete, building results…"
        })

        # Serialise ScanSummary → plain dict for Celery JSON result backend
        try:
            results = summary.model_dump()
        except AttributeError:
            results = summary.dict()

        results["scanId"] = scan_id
        results["source"] = "celery_worker"

        logger.info(
            f"[CELERY] Scan complete: {clean_domain} — "
            f"QMS {summary.overall_qms}, findings {len(summary.all_findings)}"
        )

        return {
            "status": "completed",
            "scan_id": scan_id,
            "domain": clean_domain,
            "results": results,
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


@celery_app.task(bind=True, name="workers.scan_tasks.run_inventory_enrichment")
def run_inventory_enrichment(self, domain: str, api_keys: dict = None):
    """
    Run local inventory enrichment as a background task.
    Uses internal asset inventory + connectors only — no external OSINT APIs.
    (Renamed from run_osint_enrichment — all external calls removed.)
    """
    from scanner.local_asset_inventory import enrich_domain

    logger.info(f"[CELERY] Inventory enrichment: {domain}")

    try:
        result = _run_async(enrich_domain(domain))
        return result
    except Exception as e:
        logger.error(f"[CELERY] Inventory enrichment failed for {domain}: {e}")
        return {"domain": domain, "error": str(e)}
