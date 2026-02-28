"""
OSINT Enrichment Module — URLScan.io, Shodan, Censys
Real API integrations for domain intelligence gathering.
"""

import asyncio
import httpx
import logging
import os
from typing import Optional

logger = logging.getLogger(__name__)

# ── API Keys (from env or settings) ──────────────────────────
URLSCAN_API_KEY = os.getenv("URLSCAN_API_KEY", "")
SHODAN_API_KEY = os.getenv("SHODAN_API_KEY", "")
# Censys Platform API uses a single Personal Access Token (PAT)
# Legacy API ID/Secret is no longer needed
CENSYS_PAT = os.getenv("CENSYS_PAT", "") or os.getenv("CENSYS_API_ID", "")

TIMEOUT = 15.0


def update_keys(keys: dict):
    """Update API keys from settings at runtime."""
    global URLSCAN_API_KEY, SHODAN_API_KEY, CENSYS_PAT
    if keys.get("urlscan_api_key"):
        URLSCAN_API_KEY = keys["urlscan_api_key"]
    if keys.get("shodan_api_key"):
        SHODAN_API_KEY = keys["shodan_api_key"]
    # Accept either new censys_pat or legacy censys_api_id field
    if keys.get("censys_pat"):
        CENSYS_PAT = keys["censys_pat"]
    elif keys.get("censys_api_id"):
        CENSYS_PAT = keys["censys_api_id"]


# ── URLScan.io ───────────────────────────────────────────────
async def urlscan_search(domain: str, api_key: Optional[str] = None) -> dict:
    """
    Search URLScan.io for existing scans of a domain.
    Returns page technologies, IP addresses, certificates found.
    """
    key = api_key or URLSCAN_API_KEY
    result = {
        "source": "urlscan.io",
        "available": False,
        "scans": [],
        "technologies": [],
        "certificates": [],
        "ips": [],
        "error": None,
    }

    if not key:
        result["error"] = "No URLScan.io API key configured"
        return result

    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            # Search for existing scans
            resp = await client.get(
                f"https://urlscan.io/api/v1/search/",
                params={"q": f"domain:{domain}", "size": 5},
                headers={"API-Key": key},
            )
            if resp.status_code == 200:
                data = resp.json()
                results_list = data.get("results", [])
                result["available"] = True
                result["total"] = data.get("total", 0)

                for r in results_list[:5]:
                    page = r.get("page", {})
                    task = r.get("task", {})
                    scan_entry = {
                        "url": page.get("url", ""),
                        "domain": page.get("domain", ""),
                        "ip": page.get("ip", ""),
                        "server": page.get("server", ""),
                        "status": page.get("status", ""),
                        "tls_issuer": page.get("tlsIssuer", ""),
                        "tls_valid_from": page.get("tlsValidFrom", ""),
                        "tls_valid_to": page.get("tlsValidTo", ""),
                        "scan_time": task.get("time", ""),
                    }
                    result["scans"].append(scan_entry)

                    if page.get("ip") and page["ip"] not in result["ips"]:
                        result["ips"].append(page["ip"])

                    if page.get("tlsIssuer") and page["tlsIssuer"] not in result["certificates"]:
                        result["certificates"].append(page["tlsIssuer"])

                # Try to get the latest result detail for technologies
                if results_list:
                    latest_id = results_list[0].get("_id")
                    if latest_id:
                        detail_resp = await client.get(
                            f"https://urlscan.io/api/v1/result/{latest_id}/"
                        )
                        if detail_resp.status_code == 200:
                            detail = detail_resp.json()
                            # Extract technologies from meta
                            meta = detail.get("meta", {})
                            processors = meta.get("processors", {})
                            wappa = processors.get("wappa", {})
                            for tech in wappa.get("data", []):
                                app = tech.get("app", "")
                                if app and app not in result["technologies"]:
                                    result["technologies"].append(app)
            else:
                result["error"] = f"URLScan.io returned {resp.status_code}"
    except Exception as e:
        result["error"] = str(e)
        logger.warning(f"URLScan.io error for {domain}: {e}")

    return result


# ── Shodan ───────────────────────────────────────────────────
async def shodan_lookup(domain: str, api_key: Optional[str] = None) -> dict:
    """
    Query Shodan for host information: open ports, services, vulns, SSL certs.
    """
    key = api_key or SHODAN_API_KEY
    result = {
        "source": "shodan",
        "available": False,
        "ip": None,
        "ports": [],
        "services": [],
        "vulns": [],
        "ssl_versions": [],
        "organization": None,
        "os": None,
        "last_update": None,
        "error": None,
    }

    if not key:
        result["error"] = "No Shodan API key configured"
        return result

    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            # First resolve domain to IP via Shodan DNS
            dns_resp = await client.get(
                f"https://api.shodan.io/dns/resolve",
                params={"hostnames": domain, "key": key},
            )
            ip = None
            if dns_resp.status_code == 200:
                dns_data = dns_resp.json()
                ip = dns_data.get(domain)

            if not ip:
                # Try direct host search
                search_resp = await client.get(
                    f"https://api.shodan.io/shodan/host/search",
                    params={"query": f"hostname:{domain}", "key": key},
                )
                if search_resp.status_code == 200:
                    matches = search_resp.json().get("matches", [])
                    if matches:
                        ip = matches[0].get("ip_str")

            if not ip:
                result["error"] = f"Could not resolve {domain} via Shodan"
                return result

            result["ip"] = ip

            # Get host info
            host_resp = await client.get(
                f"https://api.shodan.io/shodan/host/{ip}",
                params={"key": key},
            )

            if host_resp.status_code == 200:
                host = host_resp.json()
                result["available"] = True
                result["ports"] = host.get("ports", [])
                result["organization"] = host.get("org", None)
                result["os"] = host.get("os", None)
                result["last_update"] = host.get("last_update", None)
                result["vulns"] = host.get("vulns", [])

                # Extract service details and SSL info
                for svc in host.get("data", []):
                    service_info = {
                        "port": svc.get("port"),
                        "transport": svc.get("transport", "tcp"),
                        "product": svc.get("product", ""),
                        "version": svc.get("version", ""),
                        "module": svc.get("_shodan", {}).get("module", ""),
                    }
                    result["services"].append(service_info)

                    # Extract SSL versions
                    ssl = svc.get("ssl", {})
                    if ssl:
                        versions = ssl.get("versions", [])
                        for v in versions:
                            if v not in result["ssl_versions"]:
                                result["ssl_versions"].append(v)
            else:
                result["error"] = f"Shodan returned {host_resp.status_code}"
    except Exception as e:
        result["error"] = str(e)
        logger.warning(f"Shodan error for {domain}: {e}")

    return result


# ── Censys (Platform API v3 — Bearer PAT auth) ──────────────
async def censys_certificate_search(domain: str, pat: Optional[str] = None) -> dict:
    """
    Search Censys Platform API for certificates issued to a domain.
    Uses Personal Access Token (PAT) with Bearer auth.
    Docs: https://api.platform.censys.io/v3/global/
    """
    token = pat or CENSYS_PAT
    result = {
        "source": "censys",
        "available": False,
        "certificates": [],
        "key_algorithms": [],
        "issuers": [],
        "signature_algorithms": [],
        "total": 0,
        "error": None,
    }

    if not token:
        result["error"] = "No Censys API token configured"
        return result

    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            # Use the Platform API v3 certificate search
            resp = await client.get(
                "https://api.platform.censys.io/v3/global/asset/certificate",
                params={
                    "q": f"names: {domain}",
                    "per_page": 25,
                },
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/json",
                },
            )

            if resp.status_code == 200:
                data = resp.json()
                result["available"] = True
                hits = data.get("result", {}).get("hits", data.get("hits", []))
                result["total"] = data.get("result", {}).get("total", len(hits))

                for cert in hits:
                    parsed = cert.get("parsed", {}) or cert
                    names = cert.get("names", parsed.get("names", []))
                    issuer = parsed.get("issuer_dn", cert.get("issuer_dn", ""))
                    subject = parsed.get("subject_dn", cert.get("subject_dn", ""))
                    key_algo = parsed.get("key_algorithm", cert.get("key_algorithm", ""))
                    sig_algo = parsed.get("signature_algorithm", cert.get("signature_algorithm", ""))
                    key_size = parsed.get("key_bit_size", cert.get("key_bit_size"))
                    validity = parsed.get("validity", cert.get("validity", {}))
                    fingerprint = cert.get("fingerprint_sha256", "")

                    cert_entry = {
                        "names": names[:5] if names else [],
                        "issuer": issuer,
                        "subject": subject,
                        "key_algorithm": key_algo,
                        "key_size": key_size,
                        "signature_algorithm": sig_algo,
                        "valid_from": validity.get("start", ""),
                        "valid_to": validity.get("end", ""),
                        "fingerprint_sha256": fingerprint[:16] + "..." if fingerprint else "",
                    }
                    result["certificates"].append(cert_entry)

                    if key_algo and key_algo not in result["key_algorithms"]:
                        result["key_algorithms"].append(key_algo)
                    if issuer and issuer not in result["issuers"]:
                        result["issuers"].append(issuer)
                    if sig_algo and sig_algo not in result["signature_algorithms"]:
                        result["signature_algorithms"].append(sig_algo)
            elif resp.status_code == 401:
                result["error"] = "Censys PAT invalid or expired — regenerate at Account > Personal Access Tokens"
            elif resp.status_code == 403:
                result["error"] = "Censys permission denied — ensure API Access role is assigned"
            elif resp.status_code == 422:
                result["error"] = f"Censys query error: {resp.text[:200]}"
            else:
                result["error"] = f"Censys returned {resp.status_code}"
    except Exception as e:
        result["error"] = str(e)
        logger.warning(f"Censys error for {domain}: {e}")

    return result


# ── Combined Enrichment ──────────────────────────────────────
async def enrich_domain(domain: str, keys: Optional[dict] = None) -> dict:
    """
    Run all OSINT sources in parallel and combine results.
    keys = {urlscan_api_key, shodan_api_key, censys_pat}
    """
    keys = keys or {}
    tasks = [
        urlscan_search(domain, keys.get("urlscan_api_key")),
        shodan_lookup(domain, keys.get("shodan_api_key")),
        censys_certificate_search(
            domain,
            keys.get("censys_pat") or keys.get("censys_api_id"),
        ),
    ]

    results = await asyncio.gather(*tasks, return_exceptions=True)

    enrichment = {
        "domain": domain,
        "urlscan": results[0] if not isinstance(results[0], Exception) else {"source": "urlscan.io", "error": str(results[0])},
        "shodan": results[1] if not isinstance(results[1], Exception) else {"source": "shodan", "error": str(results[1])},
        "censys": results[2] if not isinstance(results[2], Exception) else {"source": "censys", "error": str(results[2])},
    }

    # Summarize available intelligence
    enrichment["summary"] = {
        "sources_available": sum(1 for r in [enrichment["urlscan"], enrichment["shodan"], enrichment["censys"]] if r.get("available")),
        "total_sources": 3,
        "open_ports": enrichment["shodan"].get("ports", []) if isinstance(enrichment["shodan"], dict) else [],
        "vulnerabilities": enrichment["shodan"].get("vulns", []) if isinstance(enrichment["shodan"], dict) else [],
        "key_algorithms_found": enrichment["censys"].get("key_algorithms", []) if isinstance(enrichment["censys"], dict) else [],
        "certificate_count": enrichment["censys"].get("total", 0) if isinstance(enrichment["censys"], dict) else 0,
        "technologies": enrichment["urlscan"].get("technologies", []) if isinstance(enrichment["urlscan"], dict) else [],
    }

    return enrichment
