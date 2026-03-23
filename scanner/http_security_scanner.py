# scanner/http_security_scanner.py
# HTTP security header scanning and grading
# Checks HSTS, CSP, X-Frame-Options, Permissions-Policy, CORS, etc.
# Also probes for common misconfigurations (exposed .env, directory listings)

import asyncio
import logging
import http.client
import ssl
import socket
from typing import Dict, List, Any, Optional, Set
from datetime import datetime, timezone

logger = logging.getLogger("cryptopulse.http_security")

# ── Security headers to check ───────────────────────────────────
SECURITY_HEADERS = {
    "Strict-Transport-Security": {
        "weight": 15,
        "description": "HSTS — prevents SSL stripping attacks",
        "critical": True,
    },
    "Content-Security-Policy": {
        "weight": 15,
        "description": "CSP — prevents XSS and injection attacks",
        "critical": True,
    },
    "X-Frame-Options": {
        "weight": 10,
        "description": "Prevents clickjacking attacks",
        "critical": False,
    },
    "X-Content-Type-Options": {
        "weight": 10,
        "description": "Prevents MIME-type sniffing",
        "critical": False,
    },
    "Permissions-Policy": {
        "weight": 8,
        "description": "Controls browser feature access (camera, mic, etc.)",
        "critical": False,
    },
    "Referrer-Policy": {
        "weight": 7,
        "description": "Controls referrer information leakage",
        "critical": False,
    },
    "X-XSS-Protection": {
        "weight": 5,
        "description": "XSS filter (legacy but still checked)",
        "critical": False,
    },
    "Cross-Origin-Opener-Policy": {
        "weight": 5,
        "description": "COOP — isolates browsing context",
        "critical": False,
    },
    "Cross-Origin-Resource-Policy": {
        "weight": 5,
        "description": "CORP — restricts cross-origin resource loading",
        "critical": False,
    },
    "Cross-Origin-Embedder-Policy": {
        "weight": 5,
        "description": "COEP — controls cross-origin embedding",
        "critical": False,
    },
    "Cache-Control": {
        "weight": 5,
        "description": "Controls caching of sensitive responses",
        "critical": False,
    },
    "X-Permitted-Cross-Domain-Policies": {
        "weight": 3,
        "description": "Controls Flash/PDF cross-domain access",
        "critical": False,
    },
}

# Paths to probe for common misconfigurations
MISCONFIG_PROBES = [
    {"path": "/.env", "risk": "CRITICAL", "desc": "Exposed environment variables (secrets, DB passwords)"},
    {"path": "/.git/config", "risk": "CRITICAL", "desc": "Exposed Git repository (source code leak)"},
    {"path": "/.git/HEAD", "risk": "CRITICAL", "desc": "Exposed Git HEAD reference"},
    {"path": "/server-status", "risk": "HIGH", "desc": "Apache server-status page exposed"},
    {"path": "/server-info", "risk": "HIGH", "desc": "Apache server-info page exposed"},
    {"path": "/phpinfo.php", "risk": "HIGH", "desc": "PHP info page exposed"},
    {"path": "/wp-admin/", "risk": "MEDIUM", "desc": "WordPress admin panel accessible"},
    {"path": "/actuator", "risk": "HIGH", "desc": "Spring Boot Actuator exposed"},
    {"path": "/actuator/env", "risk": "CRITICAL", "desc": "Spring Boot env endpoint (secrets leak)"},
    {"path": "/debug/pprof/", "risk": "HIGH", "desc": "Go pprof debug endpoint exposed"},
    {"path": "/.well-known/security.txt", "risk": "INFO", "desc": "Security contact information"},
    {"path": "/crossdomain.xml", "risk": "MEDIUM", "desc": "Flash cross-domain policy (if overly permissive)"},
    {"path": "/robots.txt", "risk": "INFO", "desc": "Robots.txt (may reveal hidden paths)"},
    {"path": "/.DS_Store", "risk": "MEDIUM", "desc": "macOS directory metadata exposed"},
    {"path": "/backup.sql", "risk": "CRITICAL", "desc": "Database backup file exposed"},
    {"path": "/dump.sql", "risk": "CRITICAL", "desc": "Database dump file exposed"},
    {"path": "/config.json", "risk": "HIGH", "desc": "Configuration file exposed"},
    {"path": "/config.yaml", "risk": "HIGH", "desc": "Configuration file exposed"},
    {"path": "/config.yml", "risk": "HIGH", "desc": "Configuration file exposed"},
]

USER_AGENT = "CryptoPulse-Security-Scanner/2.0 (research@cryptopulse.in)"
TIMEOUT = 8


def scan_security_headers(hostname: str, port: int = 443) -> Dict[str, Any]:
    """
    Scan a host for HTTP security headers and grade the configuration.
    Returns header presence, values, score out of 100, and letter grade.
    """
    result = {
        "hostname": hostname,
        "scan_time": datetime.now(timezone.utc).isoformat(),
        "headers_found": {},
        "headers_missing": [],
        "score": 0,
        "grade": "F",
        "issues": [],
        "server": None,
        "error": None,
    }

    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        conn = http.client.HTTPSConnection(hostname, port, timeout=TIMEOUT, context=ctx)
        conn.request("GET", "/", headers={"User-Agent": USER_AGENT})
        resp = conn.getresponse()
        # Read body to free connection
        resp.read()

        result["status_code"] = resp.status
        result["server"] = resp.getheader("Server", "")

        # Check dangerous Server header leak
        server_header = result["server"]
        if server_header and any(v in server_header.lower() for v in ["apache/", "nginx/", "iis/", "tomcat/"]):
            result["issues"].append({
                "severity": "MEDIUM",
                "header": "Server",
                "issue": f"Server version exposed: {server_header}",
            })

        # Check X-Powered-By header (should not be present)
        powered_by = resp.getheader("X-Powered-By", "")
        if powered_by:
            result["issues"].append({
                "severity": "MEDIUM",
                "header": "X-Powered-By",
                "issue": f"Technology stack exposed: {powered_by}",
            })

        # Check each security header
        total_weight = sum(h["weight"] for h in SECURITY_HEADERS.values())
        earned = 0

        for header_name, meta in SECURITY_HEADERS.items():
            value = resp.getheader(header_name, "")
            if value:
                result["headers_found"][header_name] = {
                    "value": value[:500],
                    "weight": meta["weight"],
                    "description": meta["description"],
                }
                earned += meta["weight"]

                # Validate specific header values
                _validate_header(header_name, value, result["issues"])
            else:
                result["headers_missing"].append({
                    "header": header_name,
                    "weight": meta["weight"],
                    "description": meta["description"],
                    "critical": meta["critical"],
                })
                if meta["critical"]:
                    result["issues"].append({
                        "severity": "HIGH",
                        "header": header_name,
                        "issue": f"Critical security header missing: {header_name}",
                    })

        # Check CORS misconfiguration
        cors_origin = resp.getheader("Access-Control-Allow-Origin", "")
        if cors_origin == "*":
            result["issues"].append({
                "severity": "HIGH",
                "header": "CORS",
                "issue": "Wildcard CORS (*) — allows any origin to read responses",
            })
            result["cors_wildcard"] = True
        elif cors_origin:
            result["cors_origin"] = cors_origin

        # Calculate score (0-100)
        raw_score = round((earned / total_weight) * 100) if total_weight > 0 else 0
        result["score"] = raw_score
        result["grade"] = (
            "A+" if raw_score >= 95
            else "A" if raw_score >= 85
            else "B" if raw_score >= 70
            else "C" if raw_score >= 50
            else "D" if raw_score >= 30
            else "F"
        )
        result["headers_present_count"] = len(result["headers_found"])
        result["headers_total_checked"] = len(SECURITY_HEADERS)

        conn.close()

    except Exception as e:
        result["error"] = f"Header scan failed: {str(e)[:80]}"
        logger.warning(f"[HTTP-SEC] Header scan failed for {hostname}: {e}")

    return result


def _validate_header(header_name: str, value: str, issues: list):
    """Validate specific header values for common misconfigurations."""
    val_lower = value.lower()

    if header_name == "Strict-Transport-Security":
        # HSTS max-age should be at least 1 year (31536000)
        try:
            for part in val_lower.split(";"):
                if "max-age=" in part:
                    max_age = int(part.split("=")[1].strip())
                    if max_age < 31536000:
                        issues.append({
                            "severity": "MEDIUM",
                            "header": header_name,
                            "issue": f"HSTS max-age too short: {max_age}s (should be >= 31536000)",
                        })
                    break
        except (ValueError, IndexError):
            pass
        if "includesubdomains" not in val_lower:
            issues.append({
                "severity": "LOW",
                "header": header_name,
                "issue": "HSTS missing includeSubDomains directive",
            })

    elif header_name == "Content-Security-Policy":
        if "unsafe-inline" in val_lower:
            issues.append({
                "severity": "HIGH",
                "header": header_name,
                "issue": "CSP allows unsafe-inline (XSS risk)",
            })
        if "unsafe-eval" in val_lower:
            issues.append({
                "severity": "HIGH",
                "header": header_name,
                "issue": "CSP allows unsafe-eval (code injection risk)",
            })
        if "*" in value and "default-src *" in val_lower:
            issues.append({
                "severity": "HIGH",
                "header": header_name,
                "issue": "CSP default-src allows all origins (*)",
            })

    elif header_name == "X-Frame-Options":
        if val_lower not in ("deny", "sameorigin"):
            issues.append({
                "severity": "MEDIUM",
                "header": header_name,
                "issue": f"X-Frame-Options has unusual value: {value}",
            })

    elif header_name == "X-Content-Type-Options":
        if val_lower != "nosniff":
            issues.append({
                "severity": "LOW",
                "header": header_name,
                "issue": f"X-Content-Type-Options should be 'nosniff', got: {value}",
            })


def probe_misconfigurations(hostname: str, port: int = 443) -> Dict[str, Any]:
    """
    Probe for common security misconfigurations on a host.
    Only flags issues where the server responds with 200 and content looks real.
    """
    result = {
        "hostname": hostname,
        "scan_time": datetime.now(timezone.utc).isoformat(),
        "findings": [],
        "probes_checked": 0,
        "error": None,
    }

    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        for probe in MISCONFIG_PROBES:
            result["probes_checked"] += 1
            try:
                conn = http.client.HTTPSConnection(hostname, port, timeout=5, context=ctx)
                conn.request("GET", probe["path"], headers={"User-Agent": USER_AGENT})
                resp = conn.getresponse()
                body = resp.read(2048).decode("utf-8", errors="ignore")

                # Only flag as found if status is 200 and body doesn't look like a generic error page
                if resp.status == 200 and len(body) > 10:
                    # Filter out generic "not found" pages that return 200
                    body_lower = body.lower()
                    is_real = not any(fp in body_lower for fp in [
                        "page not found", "404", "not found", "error", "forbidden",
                        "access denied", "does not exist", "unavailable",
                    ])

                    if is_real:
                        finding = {
                            "path": probe["path"],
                            "risk": probe["risk"],
                            "description": probe["desc"],
                            "status_code": resp.status,
                            "content_length": len(body),
                            "content_preview": body[:200].replace("\n", " ").strip(),
                        }
                        result["findings"].append(finding)
                        logger.info(f"[MISCONFIG] Found {probe['path']} on {hostname} (risk: {probe['risk']})")

                conn.close()
            except Exception:
                pass  # Skip individual probe failures

    except Exception as e:
        result["error"] = f"Misconfiguration probe failed: {str(e)[:80]}"
        logger.warning(f"[MISCONFIG] Probe failed for {hostname}: {e}")

    result["findings_count"] = len(result["findings"])
    result["critical_findings"] = sum(1 for f in result["findings"] if f["risk"] == "CRITICAL")
    result["high_findings"] = sum(1 for f in result["findings"] if f["risk"] == "HIGH")

    return result


async def scan_http_security_batch(hostnames: List[str], max_concurrent: int = 5) -> List[Dict]:
    """Scan multiple hosts for HTTP security headers and misconfigurations concurrently."""
    results = []
    semaphore = asyncio.Semaphore(max_concurrent)
    loop = asyncio.get_event_loop()

    async def scan_one(hostname: str):
        async with semaphore:
            header_result = await loop.run_in_executor(None, scan_security_headers, hostname)
            misconfig_result = await loop.run_in_executor(None, probe_misconfigurations, hostname)
            return {
                "hostname": hostname,
                "security_headers": header_result,
                "misconfigurations": misconfig_result,
            }

    tasks = [scan_one(h) for h in hostnames]
    batch_results = await asyncio.gather(*tasks, return_exceptions=True)

    for r in batch_results:
        if isinstance(r, dict):
            results.append(r)
        elif isinstance(r, Exception):
            logger.error(f"[HTTP-SEC] Batch scan exception: {r}")

    return results


def check_dnssec(domain: str) -> Dict[str, Any]:
    """
    Check if a domain has DNSSEC enabled by querying for DNSKEY records
    and attempting DNSSEC validation.
    """
    import dns.resolver
    import dns.rdatatype

    result = {
        "domain": domain,
        "enabled": False,
        "dnskey_found": False,
        "ds_found": False,
        "nsec_type": None,
        "issues": [],
        "note": "",
    }

    resolver = dns.resolver.Resolver()
    resolver.timeout = 5
    resolver.lifetime = 5
    resolver.nameservers = ["8.8.8.8", "1.1.1.1"]

    # Check for DNSKEY records (indicates DNSSEC signing)
    try:
        dnskey_answers = resolver.resolve(domain, "DNSKEY")
        result["dnskey_found"] = True
        result["dnskey_count"] = len(list(dnskey_answers))
    except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN):
        pass
    except Exception as e:
        logger.debug(f"[DNSSEC] DNSKEY query failed for {domain}: {e}")

    # Check for DS records (delegation signer — proves parent zone validates)
    try:
        ds_answers = resolver.resolve(domain, "DS")
        result["ds_found"] = True
        result["ds_count"] = len(list(ds_answers))
    except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN):
        pass
    except Exception as e:
        logger.debug(f"[DNSSEC] DS query failed for {domain}: {e}")

    # Check for NSEC/NSEC3 (authenticated denial of existence)
    try:
        # Query a non-existent subdomain to trigger NSEC/NSEC3 response
        resolver.resolve(f"nonexistent-cryptopulse-test.{domain}", "A")
    except dns.resolver.NXDOMAIN as e:
        # Check if the response contained NSEC or NSEC3 records
        if hasattr(e, 'response') and e.response:
            for rrset in e.response.authority:
                if rrset.rdtype == dns.rdatatype.NSEC:
                    result["nsec_type"] = "NSEC"
                elif rrset.rdtype == dns.rdatatype.NSEC3:
                    result["nsec_type"] = "NSEC3"
    except Exception:
        pass

    # Determine DNSSEC status
    if result["dnskey_found"] and result["ds_found"]:
        result["enabled"] = True
        result["note"] = "DNSSEC fully enabled (DNSKEY + DS records present)"
    elif result["dnskey_found"]:
        result["enabled"] = True
        result["note"] = "DNSSEC signing keys present but DS may be missing in parent zone"
        result["issues"].append("DS record not found in parent zone — chain may be incomplete")
    elif result["ds_found"]:
        result["enabled"] = True
        result["note"] = "DS record in parent zone but DNSKEY not returned"
    else:
        result["enabled"] = False
        result["note"] = "DNSSEC not enabled — DNS responses are unauthenticated"
        result["issues"].append("No DNSSEC — vulnerable to DNS spoofing/cache poisoning")

    return result
