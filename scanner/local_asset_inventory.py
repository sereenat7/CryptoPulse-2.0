# scanner/local_asset_inventory.py
# Local Asset Inventory — Replaces OSINT enrichment (Shodan/Censys/URLScan)
#
# Reads from internal bank data sources:
#   - config/asset_inventory.json (CMDB/IPAM feed)
#   - config/cert_inventory.json (internal PKI data)
#   - config/internal_subdomains.json (DNS zone exports)
#
# For PNB bank's air-gapped deployment — no external API calls.
#
# The bank's IT team maintains these JSON files, or they can be
# auto-populated from CMDB/IPAM/firewall exports.

import json
import logging
import os
from pathlib import Path
from typing import Dict, List, Set, Optional, Any
from datetime import datetime, timezone

logger = logging.getLogger("cryptopulse.inventory")

CONFIG_DIR = Path(__file__).parent.parent / "config"


# ============================================================================
# ASSET INVENTORY — Replaces Shodan/Censys for service discovery
# ============================================================================

def load_asset_inventory() -> List[Dict[str, Any]]:
    """
    Load internal asset inventory from config/asset_inventory.json.

    Replaces Shodan/Censys API calls for service discovery.
    Each asset represents a public-facing service with metadata from
    the bank's CMDB, IPAM, firewall/NAT rules, and load balancer VIPs.

    Returns:
        List of asset dictionaries with fields:
        - hostname: FQDN of the service
        - ip: VIP or public IP
        - port: Service port (typically 443)
        - service_type: web|api|vpn|mail|proxy
        - environment: production|staging|dr
        - owner: Team/department name
        - criticality: critical|high|medium|low
        - source: Where this asset was discovered (CMDB, firewall, LB, etc.)
        - tags: List of classification tags
    """
    inventory_path = CONFIG_DIR / "asset_inventory.json"

    if not inventory_path.exists():
        logger.warning(f"Asset inventory not found at {inventory_path}")
        logger.info("Create config/asset_inventory.json from your CMDB/IPAM/firewall exports")
        return []

    try:
        with open(inventory_path, "r") as f:
            data = json.load(f)

        assets = data.get("assets", []) if isinstance(data, dict) else data
        logger.info(f"Loaded {len(assets)} assets from inventory")
        return assets

    except json.JSONDecodeError as e:
        logger.error(f"Invalid JSON in asset inventory: {e}")
        return []
    except Exception as e:
        logger.error(f"Failed to load asset inventory: {e}")
        return []


def get_assets_for_domain(domain: str) -> List[Dict[str, Any]]:
    """Get all assets matching a domain from the internal inventory."""
    assets = load_asset_inventory()
    matching = []

    domain_lower = domain.lower()
    for asset in assets:
        hostname = asset.get("hostname", "").lower()
        if hostname.endswith(domain_lower) or domain_lower in hostname:
            matching.append(asset)

    return matching


def get_vpn_endpoints(domain: str) -> List[Dict[str, Any]]:
    """Get known VPN endpoints from asset inventory."""
    assets = get_assets_for_domain(domain)
    return [a for a in assets if a.get("service_type") in ("vpn", "ssl-vpn", "ipsec")]


def get_api_endpoints(domain: str) -> List[Dict[str, Any]]:
    """Get known API endpoints from asset inventory."""
    assets = get_assets_for_domain(domain)
    return [a for a in assets if a.get("service_type") in ("api", "api-gateway", "microservice")]


# ============================================================================
# CERTIFICATE INVENTORY — Replaces Censys/CT logs for cert discovery
# ============================================================================

def load_cert_inventory() -> List[Dict[str, Any]]:
    """
    Load internal PKI certificate inventory from config/cert_inventory.json.

    Replaces Censys certificate search and crt.sh CT log queries.
    Data should come from the bank's internal PKI/CA or cert management system.

    Returns:
        List of certificate records with fields:
        - subject_cn: Common Name
        - issuer: Issuing CA
        - serial_number: Cert serial
        - not_before: Validity start (ISO 8601)
        - not_after: Validity end (ISO 8601)
        - signature_algorithm: Sig algo (e.g., sha256WithRSAEncryption)
        - key_algorithm: Key algo (e.g., RSA, ECDSA)
        - key_size: Key size in bits
        - san: List of Subject Alternative Names
        - fingerprint_sha256: SHA-256 fingerprint
        - associated_hosts: List of hostnames using this cert
    """
    cert_path = CONFIG_DIR / "cert_inventory.json"

    if not cert_path.exists():
        logger.warning(f"Certificate inventory not found at {cert_path}")
        logger.info("Create config/cert_inventory.json from your PKI/CA system")
        return []

    try:
        with open(cert_path, "r") as f:
            data = json.load(f)

        certs = data.get("certificates", []) if isinstance(data, dict) else data
        logger.info(f"Loaded {len(certs)} certificates from inventory")
        return certs

    except Exception as e:
        logger.error(f"Failed to load certificate inventory: {e}")
        return []


def get_certs_for_domain(domain: str) -> List[Dict[str, Any]]:
    """Get certificates associated with a domain."""
    certs = load_cert_inventory()
    matching = []

    domain_lower = domain.lower()
    for cert in certs:
        cn = cert.get("subject_cn", "").lower()
        sans = cert.get("san", [])
        hosts = cert.get("associated_hosts", [])

        all_names = [cn] + [s.lower() for s in sans] + [h.lower() for h in hosts]

        if any(domain_lower in name or name.endswith(domain_lower) for name in all_names):
            matching.append(cert)

    return matching


# ============================================================================
# SUBDOMAIN INVENTORY — Replaces crt.sh CT log queries
# ============================================================================

def load_subdomain_inventory() -> Dict[str, List[str]]:
    """
    Load known subdomains from config/internal_subdomains.json.

    Replaces crt.sh Certificate Transparency log queries.
    Data should come from internal DNS zone exports.

    Returns:
        Dict mapping base domain to list of FQDNs.
    """
    subdomain_path = CONFIG_DIR / "internal_subdomains.json"

    if not subdomain_path.exists():
        logger.warning(f"Subdomain inventory not found at {subdomain_path}")
        return {}

    try:
        with open(subdomain_path, "r") as f:
            data = json.load(f)

        subdomains = data.get("domains", data) if isinstance(data, dict) else {}
        total = sum(len(v) for v in subdomains.values()) if isinstance(subdomains, dict) else 0
        logger.info(f"Loaded {total} subdomains across {len(subdomains)} domains")
        return subdomains

    except Exception as e:
        logger.error(f"Failed to load subdomain inventory: {e}")
        return {}


def get_subdomains_for_domain(domain: str) -> Set[str]:
    """Get known subdomains for a domain from the inventory."""
    inventory = load_subdomain_inventory()

    domain_lower = domain.lower()
    subdomains = set()

    for base_domain, subs in inventory.items():
        if base_domain.lower() == domain_lower or domain_lower in base_domain.lower():
            subdomains.update(s.lower() for s in subs)

    return subdomains


# ============================================================================
# ENRICHMENT — Replaces osint_enrichment.py functionality
# ============================================================================

async def enrich_domain(domain: str) -> Dict[str, Any]:
    """
    Enrich domain information using local data sources only.
    Replaces the external OSINT enrichment (Shodan/Censys/URLScan).

    Returns a structured enrichment result compatible with the
    existing scanning pipeline.
    """
    assets = get_assets_for_domain(domain)
    certs = get_certs_for_domain(domain)
    subdomains = get_subdomains_for_domain(domain)

    # Classify assets by type
    vpn_assets = [a for a in assets if a.get("service_type") in ("vpn", "ssl-vpn", "ipsec")]
    api_assets = [a for a in assets if a.get("service_type") in ("api", "api-gateway")]
    web_assets = [a for a in assets if a.get("service_type") in ("web", "portal", "https")]

    enrichment = {
        "domain": domain,
        "source": "internal_inventory",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "assets": {
            "total": len(assets),
            "by_type": {
                "vpn": len(vpn_assets),
                "api": len(api_assets),
                "web": len(web_assets),
                "other": len(assets) - len(vpn_assets) - len(api_assets) - len(web_assets),
            },
            "details": assets,
        },
        "certificates": {
            "total": len(certs),
            "details": certs,
        },
        "subdomains": {
            "total": len(subdomains),
            "list": sorted(subdomains),
        },
        "vpn_endpoints": [
            {"hostname": a.get("hostname"), "ip": a.get("ip"), "port": a.get("port", 443)}
            for a in vpn_assets
        ],
        "api_endpoints": [
            {"hostname": a.get("hostname"), "ip": a.get("ip"), "port": a.get("port", 443)}
            for a in api_assets
        ],
    }

    return enrichment


# ============================================================================
# INVENTORY HEALTH CHECK
# ============================================================================

def check_inventory_health() -> Dict[str, Any]:
    """
    Check the health and completeness of local data sources.
    Useful for operational monitoring and onboarding.
    """
    health = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "sources": {},
    }

    # Check asset inventory
    asset_path = CONFIG_DIR / "asset_inventory.json"
    if asset_path.exists():
        assets = load_asset_inventory()
        health["sources"]["asset_inventory"] = {
            "status": "ok" if assets else "empty",
            "count": len(assets),
            "path": str(asset_path),
        }
    else:
        health["sources"]["asset_inventory"] = {
            "status": "missing",
            "count": 0,
            "path": str(asset_path),
            "action": "Create from CMDB/IPAM/firewall exports",
        }

    # Check cert inventory
    cert_path = CONFIG_DIR / "cert_inventory.json"
    if cert_path.exists():
        certs = load_cert_inventory()
        health["sources"]["cert_inventory"] = {
            "status": "ok" if certs else "empty",
            "count": len(certs),
            "path": str(cert_path),
        }
    else:
        health["sources"]["cert_inventory"] = {
            "status": "missing",
            "count": 0,
            "path": str(cert_path),
            "action": "Create from PKI/CA certificate management system",
        }

    # Check subdomain inventory
    sub_path = CONFIG_DIR / "internal_subdomains.json"
    if sub_path.exists():
        subs = load_subdomain_inventory()
        total_subs = sum(len(v) for v in subs.values()) if isinstance(subs, dict) else 0
        health["sources"]["subdomain_inventory"] = {
            "status": "ok" if total_subs > 0 else "empty",
            "count": total_subs,
            "domains": len(subs),
            "path": str(sub_path),
        }
    else:
        health["sources"]["subdomain_inventory"] = {
            "status": "missing",
            "count": 0,
            "path": str(sub_path),
            "action": "Create from internal DNS zone exports",
        }

    # Overall health
    statuses = [s["status"] for s in health["sources"].values()]
    if all(s == "ok" for s in statuses):
        health["overall"] = "healthy"
    elif any(s == "ok" for s in statuses):
        health["overall"] = "partial"
    else:
        health["overall"] = "unconfigured"

    return health
