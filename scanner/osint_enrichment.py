"""
OSINT Enrichment Module — URLScan.io, Shodan, Censys
Real API integrations for domain intelligence gathering.
"""

import asyncio
import httpx
import logging
import os
import re
from typing import Dict, Optional, Set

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

# Crypto-related patterns to detect in DOM content
_CRYPTO_LIB_PATTERNS = [
    (r"crypto-js|CryptoJS", "CryptoJS"),
    (r"forge\.pki|node-forge", "node-forge"),
    (r"sjcl\.", "SJCL"),
    (r"nacl\.|tweetnacl", "TweetNaCl"),
    (r"elliptic\.(ec|eddsa)", "elliptic"),
    (r"webcrypto|subtle\.encrypt|subtle\.digest", "WebCrypto API"),
    (r"jsrsasign|KJUR\.", "jsrsasign"),
    (r"openpgp\.", "OpenPGP.js"),
    (r"libsodium|sodium\.", "libsodium"),
    (r"aes-js|aesjs", "aes-js"),
    (r"bcrypt|scrypt", "bcrypt/scrypt"),
    (r"jose\.|jsonwebtoken|jwt\.sign|jwt\.verify", "JWT/JOSE"),
]


async def urlscan_submit_scan(domain: str, api_key: str, visibility: str = "public") -> Optional[str]:
    """
    POST /api/v1/scan — Submit a new scan to URLScan.io.
    Returns the scan UUID if submission succeeds, None otherwise.
    Free tier: public scans only, no livescan.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.post(
                "https://urlscan.io/api/v1/scan/",
                json={"url": f"https://{domain}", "visibility": visibility},
                headers={"API-Key": api_key, "Content-Type": "application/json"},
            )
            if resp.status_code in (200, 201):
                data = resp.json()
                return data.get("uuid")
            else:
                logger.info(f"URLScan submit returned {resp.status_code} for {domain}: {resp.text[:200]}")
                return None
    except Exception as e:
        logger.warning(f"URLScan submit error for {domain}: {e}")
        return None


async def urlscan_poll_result(scan_id: str, api_key: str, max_wait: int = 30) -> Optional[dict]:
    """
    Poll GET /api/v1/result/{scanId}/ until the scan is ready.
    URLScan typically takes 10-25s. We poll every 5s up to max_wait.
    """
    url = f"https://urlscan.io/api/v1/result/{scan_id}/"
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            waited = 0
            while waited < max_wait:
                resp = await client.get(url)
                if resp.status_code == 200:
                    return resp.json()
                # 404 = still processing
                await asyncio.sleep(5)
                waited += 5
    except Exception as e:
        logger.warning(f"URLScan poll error for {scan_id}: {e}")
    return None


async def urlscan_get_dom(scan_id: str) -> Optional[str]:
    """
    GET /dom/{scanId}/ — Retrieve the DOM snapshot of a completed scan.
    Returns raw HTML/text content, or None.
    """
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            resp = await client.get(f"https://urlscan.io/dom/{scan_id}/")
            if resp.status_code == 200:
                return resp.text
    except Exception as e:
        logger.warning(f"URLScan DOM fetch error for {scan_id}: {e}")
    return None


def _extract_crypto_from_dom(dom_text: str) -> list:
    """Scan DOM text for references to client-side crypto libraries."""
    found = []
    if not dom_text:
        return found
    # Only scan the first 500KB to avoid slowness on huge DOMs
    snippet = dom_text[:512_000]
    for pattern, lib_name in _CRYPTO_LIB_PATTERNS:
        if re.search(pattern, snippet, re.IGNORECASE):
            found.append(lib_name)
    return found


def _extract_deep_tls(detail: dict) -> dict:
    """Extract deep TLS/crypto intelligence from a full URLScan result object."""
    info = {
        "certificates_chain": [],
        "security_headers": {},
        "cookies_secure": True,
        "cookies_total": 0,
        "hsts_enabled": False,
        "csp_present": False,
        "tls_details": {},
    }

    # Certificates from lists.certificates
    certs = detail.get("lists", {}).get("certificates", [])
    for cert in certs[:10]:
        info["certificates_chain"].append({
            "subject": cert.get("subjectName", ""),
            "issuer": cert.get("issuer", ""),
            "valid_from": cert.get("validFrom", ""),
            "valid_to": cert.get("validTo", ""),
            "protocol": cert.get("protocol", ""),
            "key_exchange": cert.get("keyExchange", ""),
            "cipher": cert.get("cipher", ""),
            "san_count": len(cert.get("sanList", [])),
        })

    # TLS connection details from data.requests
    requests_list = detail.get("data", {}).get("requests", [])
    for req in requests_list[:1]:  # Primary request
        response = req.get("response", {}).get("response", {})
        security = response.get("securityDetails", {})
        if security:
            info["tls_details"] = {
                "protocol": security.get("protocol", ""),
                "key_exchange": security.get("keyExchange", ""),
                "key_exchange_group": security.get("keyExchangeGroup", ""),
                "cipher": security.get("cipher", ""),
                "certificate_id": security.get("certificateId", ""),
                "subject_name": security.get("subjectName", ""),
                "issuer": security.get("issuer", ""),
                "san_list": security.get("sanList", [])[:5],
                "signed_cert_timestamps": len(security.get("signedCertificateTimestampList", [])),
            }
        # Security headers
        headers = response.get("headers", {})
        for h_name in ["strict-transport-security", "content-security-policy",
                        "x-frame-options", "x-content-type-options",
                        "permissions-policy", "referrer-policy"]:
            val = headers.get(h_name) or headers.get(h_name.title())
            if val:
                info["security_headers"][h_name] = val[:200]

    info["hsts_enabled"] = "strict-transport-security" in info["security_headers"]
    info["csp_present"] = "content-security-policy" in info["security_headers"]

    # Cookie analysis
    cookies = detail.get("data", {}).get("cookies", [])
    info["cookies_total"] = len(cookies)
    for c in cookies:
        if not c.get("secure", False):
            info["cookies_secure"] = False
            break

    return info


async def urlscan_search(domain: str, api_key: Optional[str] = None) -> dict:
    """
    Full URLScan.io enrichment pipeline:
    1. Search existing scans (GET /api/v1/search/)
    2. If no recent results, submit a fresh public scan (POST /api/v1/scan)
    3. Fetch full result detail (GET /api/v1/result/{id}/) — technologies + deep TLS
    4. Fetch DOM snapshot (GET /dom/{id}/) — detect client-side crypto libraries
    5. Attach screenshot URL for reports
    """
    key = api_key or URLSCAN_API_KEY
    result = {
        "source": "urlscan.io",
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
        "error": None,
    }

    if not key:
        result["error"] = "No URLScan.io API key configured"
        return result

    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            # ── Step 1: Search for existing scans ──
            resp = await client.get(
                "https://urlscan.io/api/v1/search/",
                params={"q": f"domain:{domain}", "size": 5},
                headers={"API-Key": key},
            )
            latest_scan_id = None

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

                if results_list:
                    latest_scan_id = results_list[0].get("_id")
            else:
                result["error"] = f"URLScan.io search returned {resp.status_code}"

        # ── Step 2: Submit fresh scan if no existing results ──
        if not latest_scan_id:
            submitted_id = await urlscan_submit_scan(domain, key, visibility="public")
            if submitted_id:
                result["scan_submitted"] = True
                # Poll for result (wait up to 30s)
                detail = await urlscan_poll_result(submitted_id, key, max_wait=30)
                if detail:
                    latest_scan_id = submitted_id
                    result["available"] = True

        # ── Step 3: Fetch full result detail ──
        if latest_scan_id:
            result["screenshot_url"] = f"https://urlscan.io/screenshots/{latest_scan_id}.png"

            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                detail_resp = await client.get(
                    f"https://urlscan.io/api/v1/result/{latest_scan_id}/"
                )
                if detail_resp.status_code == 200:
                    detail = detail_resp.json()

                    # Technologies (Wappalyzer)
                    meta = detail.get("meta", {})
                    processors = meta.get("processors", {})
                    wappa = processors.get("wappa", {})
                    for tech in wappa.get("data", []):
                        app = tech.get("app", "")
                        if app and app not in result["technologies"]:
                            result["technologies"].append(app)

                    # Deep TLS / security header extraction
                    deep = _extract_deep_tls(detail)
                    result["tls_connection"] = deep["tls_details"]
                    result["certificates_chain"] = deep["certificates_chain"]
                    result["security_headers"] = deep["security_headers"]
                    result["hsts_enabled"] = deep["hsts_enabled"]
                    result["csp_present"] = deep["csp_present"]
                    result["cookies_secure"] = deep["cookies_secure"]
                    result["cookies_total"] = deep["cookies_total"]

            # ── Step 4: DOM analysis for JS crypto libraries ──
            dom_text = await urlscan_get_dom(latest_scan_id)
            if dom_text:
                result["crypto_libraries"] = _extract_crypto_from_dom(dom_text)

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
    urlscan_data = enrichment["urlscan"] if isinstance(enrichment["urlscan"], dict) else {}
    shodan_data = enrichment["shodan"] if isinstance(enrichment["shodan"], dict) else {}
    censys_data = enrichment["censys"] if isinstance(enrichment["censys"], dict) else {}

    enrichment["summary"] = {
        "sources_available": sum(1 for r in [urlscan_data, shodan_data, censys_data] if r.get("available")),
        "total_sources": 3,
        "open_ports": shodan_data.get("ports", []),
        "vulnerabilities": shodan_data.get("vulns", []),
        "key_algorithms_found": censys_data.get("key_algorithms", []),
        "certificate_count": censys_data.get("total", 0),
        "technologies": urlscan_data.get("technologies", []),
        "crypto_libraries": urlscan_data.get("crypto_libraries", []),
        "security_headers": urlscan_data.get("security_headers", {}),
        "hsts_enabled": urlscan_data.get("hsts_enabled", False),
        "csp_present": urlscan_data.get("csp_present", False),
        "cookies_secure": urlscan_data.get("cookies_secure", True),
        "screenshot_url": urlscan_data.get("screenshot_url"),
    }

    return enrichment


def extract_subdomains_from_osint(enrichment: Dict, domain: str) -> Set[str]:
    """
    Extract subdomains of the target domain from OSINT enrichment results.
    Parses URLScan, Shodan, and Censys data for domain references.
    """
    import re
    subs = set()
    domain_lower = domain.lower()
    domain_regex = re.compile(
        r'(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+' + re.escape(domain),
        re.IGNORECASE
    )

    def _extract_from_text(text: str):
        if not text:
            return
        for match in domain_regex.finditer(text):
            found = match.group(0).lower()
            if domain_lower in found:
                subs.add(found)

    # URLScan results
    urlscan = enrichment.get("urlscan", {})
    if isinstance(urlscan, dict):
        for key in ["url", "domain", "page_url"]:
            _extract_from_text(str(urlscan.get(key, "")))
        # Check lists of domains/IPs
        for item in urlscan.get("domains", []):
            _extract_from_text(str(item))
        # Check technologies and headers text
        _extract_from_text(str(urlscan.get("technologies", "")))

    # Shodan results
    shodan = enrichment.get("shodan", {})
    if isinstance(shodan, dict):
        for key in ["hostnames", "domains"]:
            for item in shodan.get(key, []):
                _extract_from_text(str(item))
        # Check SSL cert data
        ssl_data = shodan.get("ssl", {})
        if isinstance(ssl_data, dict):
            cert = ssl_data.get("cert", {})
            if isinstance(cert, dict):
                for san in cert.get("extensions", {}).get("subjectAltName", "").split(","):
                    _extract_from_text(san.strip())

    # Censys results
    censys = enrichment.get("censys", {})
    if isinstance(censys, dict):
        for cert_entry in censys.get("certificates", []):
            if isinstance(cert_entry, dict):
                names = cert_entry.get("names", [])
                for name in names:
                    _extract_from_text(str(name))

    return subs
