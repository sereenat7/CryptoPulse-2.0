"""
Local Enrichment Module — Offline Replacement for URLScan.io, Shodan, Censys.

For PNB bank's air-gapped deployment — uses internal asset inventory,
certificate inventory, and subdomain lists instead of external OSINT APIs.

All external API calls (Shodan, Censys, URLScan) have been REMOVED.
Data comes from config/asset_inventory.json, config/cert_inventory.json,
and config/internal_subdomains.json — maintained by the bank's IT team.
"""

import logging
import re
from typing import Dict, Optional, Set
from scanner.local_asset_inventory import (
    enrich_domain as local_enrich_domain,
    get_certs_for_domain,
    get_subdomains_for_domain,
    check_inventory_health,
)

logger = logging.getLogger(__name__)


def update_keys(keys: dict):
    """
    No-op — external API keys are no longer used.
    Kept for backward compatibility with existing callers.
    """
    logger.info("External OSINT API keys not used in offline mode — using local inventory")


async def urlscan_search(domain: str, api_key: Optional[str] = None) -> dict:
    """
    Offline replacement for URLScan.io — returns empty compatible result.
    URL scanning is replaced by local HTTP header scanning.
    """
    return {
        "source": "local_inventory",
        "available": False,
        "scans": [],
        "technologies": [],
        "certificates": [],
        "ips": [],
        "crypto_libraries": [],
        "security_headers": {},
        "tls_connection": {},
        "certificates_chain": [],
        "hsts_enabled": False,
        "csp_present": False,
        "cookies_secure": True,
        "cookies_total": 0,
        "screenshot_url": None,
        "scan_submitted": False,
        "error": "URLScan.io disabled in offline mode — using local scanning",
    }


async def shodan_lookup(domain: str, api_key: Optional[str] = None) -> dict:
    """
    Offline replacement for Shodan — returns empty compatible result.
    Port/service discovery is replaced by direct port probing.
    """
    return {
        "source": "local_inventory",
        "available": False,
        "ip": None,
        "ports": [],
        "services": [],
        "vulns": [],
        "ssl_versions": [],
        "organization": None,
        "os": None,
        "last_update": None,
        "error": "Shodan disabled in offline mode — using direct port scanning",
    }


async def censys_certificate_search(domain: str, pat: Optional[str] = None) -> dict:
    """
    Offline replacement for Censys — uses local certificate inventory.
    Data comes from config/cert_inventory.json (bank's PKI system).
    """
    certs = get_certs_for_domain(domain)

    result = {
        "source": "local_pki_inventory",
        "available": bool(certs),
        "certificates": [],
        "key_algorithms": [],
        "issuers": [],
        "signature_algorithms": [],
        "total": len(certs),
        "error": None if certs else "No certificates in local inventory for this domain",
    }

    for cert in certs:
        cert_entry = {
            "names": cert.get("san", []),
            "issuer": cert.get("issuer", ""),
            "subject": cert.get("subject_cn", ""),
            "key_algorithm": cert.get("key_algorithm", ""),
            "key_size": cert.get("key_size"),
            "signature_algorithm": cert.get("signature_algorithm", ""),
            "valid_from": cert.get("not_before", ""),
            "valid_to": cert.get("not_after", ""),
            "fingerprint_sha256": cert.get("fingerprint_sha256", "")[:16] + "...",
        }
        result["certificates"].append(cert_entry)

        ka = cert.get("key_algorithm", "")
        if ka and ka not in result["key_algorithms"]:
            result["key_algorithms"].append(ka)
        issuer = cert.get("issuer", "")
        if issuer and issuer not in result["issuers"]:
            result["issuers"].append(issuer)
        sa = cert.get("signature_algorithm", "")
        if sa and sa not in result["signature_algorithms"]:
            result["signature_algorithms"].append(sa)

    return result


async def enrich_domain(domain: str, keys: Optional[dict] = None) -> dict:
    """
    Enrich domain using LOCAL data sources only.
    Replaces the combined Shodan + Censys + URLScan pipeline.

    Uses:
    - config/asset_inventory.json (CMDB/IPAM/Firewall exports)
    - config/cert_inventory.json (PKI certificate data)
    - config/internal_subdomains.json (DNS zone exports)
    """
    local_data = await local_enrich_domain(domain)
    censys_compat = await censys_certificate_search(domain)

    enrichment = {
        "domain": domain,
        "source": "local_inventory",
        "urlscan": await urlscan_search(domain),
        "shodan": await shodan_lookup(domain),
        "censys": censys_compat,
        "local_inventory": local_data,
    }

    # Build summary compatible with existing consumers
    enrichment["summary"] = {
        "sources_available": 1 if censys_compat.get("available") else 0,
        "total_sources": 1,
        "source_type": "internal_inventory",
        "open_ports": [],
        "vulnerabilities": [],
        "key_algorithms_found": censys_compat.get("key_algorithms", []),
        "certificate_count": censys_compat.get("total", 0),
        "technologies": [],
        "crypto_libraries": [],
        "security_headers": {},
        "hsts_enabled": False,
        "csp_present": False,
        "cookies_secure": True,
        "screenshot_url": None,
        "asset_count": local_data.get("assets", {}).get("total", 0),
        "subdomain_count": local_data.get("subdomains", {}).get("total", 0),
    }

    return enrichment


def extract_subdomains_from_osint(enrichment: Dict, domain: str) -> Set[str]:
    """
    Extract subdomains from local inventory enrichment.
    Compatible replacement for the OSINT-based subdomain extraction.
    """
    subs = set()
    domain_lower = domain.lower()

    # From local inventory
    local = enrichment.get("local_inventory", {})
    if isinstance(local, dict):
        sub_list = local.get("subdomains", {}).get("list", [])
        for s in sub_list:
            if domain_lower in s.lower():
                subs.add(s.lower())

        # From asset hostnames
        for asset in local.get("assets", {}).get("details", []):
            hostname = asset.get("hostname", "").lower()
            if domain_lower in hostname:
                subs.add(hostname)

    # From local cert inventory
    censys = enrichment.get("censys", {})
    if isinstance(censys, dict):
        for cert_entry in censys.get("certificates", []):
            if isinstance(cert_entry, dict):
                for name in cert_entry.get("names", []):
                    if domain_lower in str(name).lower():
                        subs.add(str(name).lower())

    return subs
