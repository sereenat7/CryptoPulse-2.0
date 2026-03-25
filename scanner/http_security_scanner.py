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

USER_AGENT = "CryptoPulse-Security-Scanner/3.0 (research@cryptopulse.in)"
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
        "csp_vendors": [],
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
        if server_header and any(v in server_header.lower() for v in
                              ["apache/", "nginx/", "iis/", "tomcat/",
                               "openresty/", "jetty/", "express"]):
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

        # ── Cookie analysis ──
        result["cookies"] = _analyze_cookies(resp)
        for cookie in result["cookies"]:
            for issue in cookie.get("issues", []):
                result["issues"].append(issue)

        # ── Redirect chain (captured separately) ──
        result["redirect_chain"] = []

        # ── Security headers check ──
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

                # Extract vendors from CSP header
                if header_name == "Content-Security-Policy":
                    result["csp_vendors"] = extract_vendors_from_csp(value)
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
                        "issue": f"Critical security header not observed: {header_name}",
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


def _analyze_cookies(resp) -> List[Dict[str, Any]]:
    """Analyze Set-Cookie headers for security flags."""
    cookies = []
    raw_cookies = [
        v for k, v in resp.getheaders()
        if k.lower() == "set-cookie"
    ]

    for raw in raw_cookies:
        cookie = {"raw": raw[:200], "issues": []}
        parts = raw.split(";")
        if parts:
            name_val = parts[0].strip()
            cookie["name"] = name_val.split("=")[0].strip() if "=" in name_val else name_val

        flags_lower = raw.lower()
        cookie["secure"] = "secure" in flags_lower
        cookie["httponly"] = "httponly" in flags_lower
        cookie["samesite"] = None

        for part in parts:
            p = part.strip().lower()
            if p.startswith("samesite="):
                cookie["samesite"] = p.split("=")[1].strip()

        # Session cookie heuristics
        name_lower = cookie.get("name", "").lower()
        is_session = any(kw in name_lower for kw in [
            "session", "sess", "sid", "token", "auth", "jwt", "csrf",
            "jsessionid", "phpsessid", "asp.net_sessionid",
        ])
        cookie["likely_session"] = is_session

        if is_session:
            if not cookie["secure"]:
                cookie["issues"].append({
                    "severity": "HIGH",
                    "header": "Set-Cookie",
                    "issue": f"Session cookie '{cookie['name']}' missing Secure flag — "
                             f"transmitted over unencrypted connections",
                })
            if not cookie["httponly"]:
                cookie["issues"].append({
                    "severity": "HIGH",
                    "header": "Set-Cookie",
                    "issue": f"Session cookie '{cookie['name']}' missing HttpOnly flag — "
                             f"accessible to JavaScript (XSS risk)",
                })
            if not cookie["samesite"] or cookie["samesite"] == "none":
                cookie["issues"].append({
                    "severity": "MEDIUM",
                    "header": "Set-Cookie",
                    "issue": f"Session cookie '{cookie['name']}' has "
                             f"SameSite={cookie['samesite'] or 'not set'} — CSRF risk",
                })

        cookies.append(cookie)

    return cookies


def map_redirect_chain(hostname: str, max_hops: int = 10) -> List[Dict[str, Any]]:
    """
    Map the full HTTP/HTTPS redirect chain from port 80 and 443.
    Returns list of redirect hops with status codes and locations.
    """
    chain = []

    for scheme, default_port, use_ssl in [("http", 80, False), ("https", 443, True)]:
        current_host = hostname
        current_path = "/"
        current_port = default_port

        for hop in range(max_hops):
            try:
                if use_ssl:
                    ctx = ssl.create_default_context()
                    ctx.check_hostname = False
                    ctx.verify_mode = ssl.CERT_NONE
                    conn = http.client.HTTPSConnection(
                        current_host, current_port, timeout=5, context=ctx
                    )
                else:
                    conn = http.client.HTTPConnection(
                        current_host, current_port, timeout=5
                    )

                conn.request("HEAD", current_path,
                             headers={"User-Agent": USER_AGENT})
                resp = conn.getresponse()
                resp.read()
                conn.close()

                entry = {
                    "hop": hop + 1,
                    "url": f"{scheme}://{current_host}{current_path}",
                    "status": resp.status,
                    "location": resp.getheader("Location", ""),
                    "server": resp.getheader("Server", ""),
                }
                chain.append(entry)

                if resp.status not in (301, 302, 303, 307, 308):
                    break

                location = resp.getheader("Location", "")
                if not location:
                    break

                # Parse next hop
                if location.startswith("https://"):
                    use_ssl = True
                    scheme = "https"
                    rest = location[8:]
                elif location.startswith("http://"):
                    use_ssl = False
                    scheme = "http"
                    rest = location[7:]
                elif location.startswith("/"):
                    current_path = location
                    continue
                else:
                    break

                if "/" in rest:
                    current_host = rest.split("/")[0]
                    current_path = "/" + "/".join(rest.split("/")[1:])
                else:
                    current_host = rest
                    current_path = "/"

                if ":" in current_host:
                    current_port = int(current_host.split(":")[1])
                    current_host = current_host.split(":")[0]
                else:
                    current_port = 443 if use_ssl else 80

            except Exception:
                break

        if chain:
            break  # Got chain from HTTP, skip HTTPS start

    return chain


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


def extract_vendors_from_csp(csp_header: str) -> List[Dict[str, str]]:
    """
    Parse Content-Security-Policy header to extract third-party vendor domains.
    Checks script-src, connect-src, img-src, font-src, style-src directives.
    Returns list of {domain, directive, role} dicts.
    """
    if not csp_header:
        return []

    vendors = []
    seen = set()
    directives_to_check = [
        "script-src", "connect-src", "img-src", "font-src",
        "style-src", "media-src", "frame-src",
    ]

    # Parse CSP into directive -> values
    parts = csp_header.split(';')
    for part in parts:
        part = part.strip()
        if not part:
            continue
        tokens = part.split()
        if not tokens:
            continue
        directive = tokens[0].lower()
        if directive not in directives_to_check:
            continue

        for token in tokens[1:]:
            token = token.strip("'\"")
            # Skip CSP keywords and data: URIs
            if token.startswith(("'", "data:", "blob:", "https:", "http:", "*")):
                if token.startswith(("https://", "http://")):
                    try:
                        from urllib.parse import urlparse
                        parsed = urlparse(token)
                        token = parsed.hostname or ""
                    except Exception:
                        continue
                else:
                    continue

            # Must look like a domain (has a dot, no spaces)
            if '.' not in token or ' ' in token or '/' in token:
                continue
            # Skip self and wildcards that are just *
            if token == '*' or token.startswith('*.'):
                token = token.lstrip('*.')

            if token and token not in seen:
                seen.add(token)
                # Simple role classification
                role = "Third-party Service"
                t = token.lower()
                if any(kw in t for kw in ["cdn", "cloudflare", "akamai", "cloudfront", "fastly"]):
                    role = "CDN/Infrastructure"
                elif any(kw in t for kw in ["analytics", "google-analytics", "gtm", "segment"]):
                    role = "Analytics"
                elif any(kw in t for kw in ["font", "typekit", "googleapis.com/css"]):
                    role = "Fonts/Styling"
                elif any(kw in t for kw in ["sentry", "bugsnag", "datadog", "newrelic"]):
                    role = "Monitoring"
                elif any(kw in t for kw in ["stripe", "razorpay", "paypal", "billdesk"]):
                    role = "Payment Processing"

                vendors.append({
                    "domain": token,
                    "directive": directive,
                    "role": role,
                })

    return vendors


def extract_vendors_from_html(hostname: str, port: int = 443) -> List[Dict[str, str]]:
    """
    Fetch the homepage HTML and extract third-party vendor domains from
    <script src>, <link href>, <img src>, and inline JS resource URLs.
    Returns list of {domain, tag, role} dicts.
    """
    import re
    from urllib.parse import urlparse

    vendors = []
    seen = set()

    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        conn = http.client.HTTPSConnection(hostname, port, timeout=TIMEOUT, context=ctx)
        conn.request("GET", "/", headers={"User-Agent": USER_AGENT})
        resp = conn.getresponse()
        body = resp.read(50000).decode("utf-8", errors="ignore")
        conn.close()
    except Exception:
        return []

    # Extract URLs from src= and href= attributes
    url_pattern = re.compile(r'(?:src|href)\s*=\s*["\']?(https?://[^"\'>\s]+)', re.IGNORECASE)
    matches = url_pattern.findall(body)

    # Also check for //cdn.example.com style URLs
    protocol_relative = re.compile(r'(?:src|href)\s*=\s*["\']?//([^"\'>\s/]+)', re.IGNORECASE)
    matches.extend(["https://" + m for m in protocol_relative.findall(body)])

    for url in matches:
        try:
            parsed = urlparse(url)
            domain = parsed.hostname
            if not domain or '.' not in domain:
                continue
            # Skip self-referencing
            if domain.endswith(hostname) or hostname.endswith(domain):
                continue
            # Skip common non-vendor domains
            if domain in seen:
                continue
            seen.add(domain)

            # Classify vendor role
            role = "Third-party Service"
            d = domain.lower()
            if any(kw in d for kw in ["cdn", "cloudflare", "akamai", "cloudfront", "fastly", "jsdelivr", "unpkg", "cdnjs"]):
                role = "CDN/Infrastructure"
            elif any(kw in d for kw in ["google-analytics", "googletagmanager", "gtm", "analytics", "segment", "hotjar", "mixpanel"]):
                role = "Analytics/Tracking"
            elif any(kw in d for kw in ["fonts.googleapis", "typekit", "fontawesome", "fonts.gstatic"]):
                role = "Fonts/Styling"
            elif any(kw in d for kw in ["sentry", "bugsnag", "datadog", "newrelic", "dynatrace"]):
                role = "Monitoring/APM"
            elif any(kw in d for kw in ["stripe", "razorpay", "paypal", "billdesk", "paytm", "phonepe", "cashfree"]):
                role = "Payment Processing"
            elif any(kw in d for kw in ["recaptcha", "hcaptcha", "gstatic"]):
                role = "Security/CAPTCHA"
            elif any(kw in d for kw in ["jquery", "bootstrap", "react", "angular", "vue"]):
                role = "Frontend Framework"
            elif any(kw in d for kw in ["facebook", "twitter", "linkedin", "instagram", "youtube"]):
                role = "Social Media"
            elif any(kw in d for kw in ["amazonaws", "azure", "cloud.google", "digitalocean"]):
                role = "Cloud Infrastructure"
            elif any(kw in d for kw in ["intercom", "zendesk", "freshdesk", "drift", "crisp", "tawk"]):
                role = "Customer Support"
            elif any(kw in d for kw in ["doubleclick", "adsense", "adroll", "advertising"]):
                role = "Advertising"

            vendors.append({
                "domain": domain,
                "tag": "html_resource",
                "role": role,
            })
        except Exception:
            continue

    return vendors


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
        result["note"] = "DNSSEC not observed in this scan — DNS responses may be unauthenticated"
        result["issues"].append("DNSSEC not observed — DNS responses may be vulnerable to spoofing/cache poisoning")

    return result
