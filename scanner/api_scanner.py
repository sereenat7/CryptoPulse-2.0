# scanner/api_scanner.py
# API endpoint discovery + JWT/OAuth/mTLS cryptographic assessment
# Real scanning — no simulation
#
# Discovery methods:
#   1. OAuth/.well-known/openid-configuration (RFC 8414)
#   2. JWT algorithm detection from public responses
#   3. Common API documentation paths (OpenAPI/Swagger)
#   4. RBI Account Aggregator framework endpoints
#
# Citations:
#   NIST IR 8547 — RS256 (RSA-2048) quantum-vulnerable
#   IETF RFC 8414 — OAuth 2.0 Authorization Server Metadata
#   RBI Account Aggregator Framework — FIP API requirements

import ssl
import socket
import base64
import json
import asyncio
import logging
import httpx
from typing import Dict, List, Any, Optional, Set
from datetime import datetime, timezone

logger = logging.getLogger("cryptopulse.api")

# Common API discovery paths — expanded for broader coverage
API_DISCOVERY_PATHS = [
    # OAuth / OpenID
    "/.well-known/openid-configuration",
    "/.well-known/oauth-authorization-server",
    "/.well-known/jwks.json",
    "/.well-known/security.txt",
    # Swagger / OpenAPI
    "/api-docs",
    "/swagger.json",
    "/swagger.yaml",
    "/swagger-ui.html",
    "/openapi.json",
    "/openapi.yaml",
    "/v1/api-docs",
    "/v2/api-docs",
    "/v3/api-docs",
    "/api/v1/swagger",
    "/api/v2/swagger",
    # Health / status (reveals framework + crypto stack)
    "/health",
    "/actuator/health",
    "/actuator/info",
    "/status",
    "/ping",
    # GraphQL
    "/graphql",
    "/api/graphql",
    # gRPC reflection
    "/grpc.reflection.v1alpha.ServerReflection/ServerReflectionInfo",
    # Versioned API roots
    "/api/v1",
    "/api/v2",
    "/api/v3",
    "/api/v4",
    # WebSocket endpoints
    "/ws",
    "/socket.io",
    "/sockjs",
    # Banking business lines
    "/retail/api",
    "/corporate/api",
    "/treasury/api",
    "/trade/api",
    # Mobile app APIs
    "/mobile/api",
    "/app/api",
    "/m-api",
    "/mbank/api",
]

# RBI Account Aggregator FIP endpoints (India-specific) — expanded
AA_FRAMEWORK_PATHS = [
    "/FIP/Accounts/discover",
    "/FIP/Accounts/link",
    "/FIP/Consent",
    "/FIP/FI/fetch",
    "/FIP/heartbeat",
    "/AA/Accounts/discover",
    "/AA/Consent",
    "/v1/FIP/Accounts/discover",
    "/v2/FIP/Accounts/discover",
    # UPI / NPCI patterns
    "/upi/v1/status",
    "/api/upi/validate",
    # SWIFT / Alliance Gateway
    "/swift/v1/fin",
    "/swiftnet/v1/connect",
    # India payments expanded
    "/upi/v2/status",
    "/bbps/api/v1/status",
    "/imps/api/transfer",
    "/neft/api/v1/transfer",
    "/rtgs/api/v1/transfer",
    # KYC / Identity
    "/api/kyc/verify",
    "/api/aadhaar/verify",
    "/api/pan/verify",
    "/api/ckyc/search",
]

# JWT signing algorithm risk mapping
JWT_RISK_MAP = {
    "RS256": {"risk": "CRITICAL", "quantum": True, "note": "RSA-2048 + SHA-256 — forgeable with CRQC"},
    "RS384": {"risk": "CRITICAL", "quantum": True, "note": "RSA — same key vulnerability"},
    "RS512": {"risk": "CRITICAL", "quantum": True, "note": "RSA — same key vulnerability"},
    "PS256": {"risk": "CRITICAL", "quantum": True, "note": "RSA-PSS — quantum-vulnerable"},
    "PS384": {"risk": "HIGH", "quantum": True, "note": "RSA-PSS — quantum-vulnerable"},
    "PS512": {"risk": "HIGH", "quantum": True, "note": "RSA-PSS — quantum-vulnerable"},
    "ES256": {"risk": "HIGH", "quantum": True, "note": "ECDSA P-256 — Shor's applies"},
    "ES384": {"risk": "HIGH", "quantum": True, "note": "ECDSA P-384 — Shor's applies"},
    "ES512": {"risk": "HIGH", "quantum": True, "note": "ECDSA P-521 — Shor's applies"},
    "HS256": {"risk": "LOW", "quantum": False, "note": "HMAC — Grover's halves security (still 128-bit)"},
    "HS384": {"risk": "LOW", "quantum": False, "note": "HMAC — quantum-resistant"},
    "HS512": {"risk": "LOW", "quantum": False, "note": "HMAC — quantum-resistant"},
    "EdDSA": {"risk": "HIGH", "quantum": True, "note": "Ed25519 — Shor's applies"},
    "none": {"risk": "CRITICAL", "quantum": False, "note": "NO SIGNING — immediate vulnerability"},
}


async def discover_api_endpoints(domain: str, subdomains: Set[str],
                                  live_hosts: List[Dict] = None) -> List[Dict]:
    """
    Discover API endpoints for a domain through multiple methods.
    Now also checks live_hosts for API-pattern matches and probes
    common API subdomains beyond just the root domain.
    """
    api_endpoints = []
    seen = set()

    # Method 1: Pattern-match API subdomains from CT logs — expanded patterns
    api_patterns = [
        "api.", "api-", "rest.", "gateway.", "gw.", "service.", "services.",
        "developer.", "developers.", "dev-api.", "open.", "openapi.",
        "partner.", "partners.", "fip.", "aa.", "upi.", "mobile-api.",
        "oauth.", "auth.", "sso.", "iam.", "identity.",
        "payments.", "pay.", "banking-api.", "retail-api.", "corporate-api.",
        "microservice.", "ms.", "backend.", "v1.", "v2.", "v3.",
        "swift.", "npci.", "rtgs.", "neft.", "imps.",
    ]
    for subdomain in subdomains:
        for pattern in api_patterns:
            if subdomain.lower().startswith(pattern) and subdomain not in seen:
                seen.add(subdomain)
                api_endpoints.append({
                    "hostname": subdomain,
                    "discovery_method": "subdomain_pattern",
                    "pattern": pattern.rstrip("."),
                })
                break

    # Method 2: Check live_hosts that match API patterns (already DNS-verified)
    if live_hosts:
        for host_info in live_hosts:
            hostname = host_info.get("hostname", "")
            hostname_lower = hostname.lower()
            if hostname not in seen:
                for pattern in api_patterns:
                    if pattern in hostname_lower:
                        seen.add(hostname)
                        api_endpoints.append({
                            "hostname": hostname,
                            "discovery_method": "live_host_pattern",
                            "pattern": pattern.rstrip("."),
                            "ip": host_info.get("ip"),
                        })
                        break

    # Method 3: Probe standard API subdomains — expanded list
    standard_api_subs = [
        domain,
        f"api.{domain}",
        f"api2.{domain}",
        f"gateway.{domain}",
        f"gw.{domain}",
        f"service.{domain}",
        f"services.{domain}",
        f"developer.{domain}",
        f"open.{domain}",
        f"oauth.{domain}",
        f"auth.{domain}",
        f"sso.{domain}",
        f"upi.{domain}",
        f"payments.{domain}",
        f"mobile-api.{domain}",
        f"corporate.{domain}",
        f"retail.{domain}",
        f"v1.{domain}",
        f"v2.{domain}",
    ]
    for target in standard_api_subs:
        if target in seen:
            continue
        try:
            socket.gethostbyname(target)
        except socket.gaierror:
            continue

        seen.add(target)
        api_endpoints.append({
            "hostname": target,
            "discovery_method": "standard_check",
        })

    # Method 4: Parse robots.txt for hidden API paths
    robots_paths = await _parse_robots_txt(domain)
    for path in robots_paths:
        key = f"{domain}{path}"
        if key not in seen:
            seen.add(key)
            api_endpoints.append({
                "hostname": domain,
                "path": path,
                "discovery_method": "robots_txt",
            })

    logger.info(f"[API] Discovered {len(api_endpoints)} API endpoints for {domain}")
    return api_endpoints


async def scan_api_endpoint(endpoint: Dict) -> Dict:
    """
    Scan a single API endpoint for cryptographic configuration.
    Includes early exit on 503 (dead host) and WAF-aware probing.
    TLS data is extracted regardless of HTTP response codes.
    """
    hostname = endpoint.get("hostname", "")
    result = {
        "hostname": hostname,
        "scan_time": datetime.now(timezone.utc).isoformat(),
        "discovery_method": endpoint.get("discovery_method", ""),
        "tls_version": None,
        "tls_score": 0,
        "jwt_algorithm": None,
        "jwt_algorithms_detected": [],
        "oauth_signing_algs": [],
        "oauth_endpoint": None,
        "mtls_required": False,
        "mtls_algorithm": None,
        "api_docs_found": False,
        "aa_framework": False,
        "waf_protected": False,
        "error": None,
    }

    # Step 1: TLS probe — this gives us crypto data regardless of HTTP status
    tls_data = await _tls_check(hostname)
    if tls_data:
        result["tls_version"] = tls_data.get("tls_version")
        result["cipher_suite"] = tls_data.get("cipher_suite")
        result["key_algorithm"] = tls_data.get("key_algorithm")
        result["key_size"] = tls_data.get("key_size")
        tls_ver = tls_data.get("tls_version", "")
        if tls_ver == "TLSv1.3":
            result["tls_score"] = 90
        elif tls_ver == "TLSv1.2":
            result["tls_score"] = 50
        else:
            result["tls_score"] = 20
    else:
        result["error"] = f"TLS connection to {hostname} failed"
        return result

    # Step 2: Quick HTTP availability check — bail early on 503
    try:
        async with httpx.AsyncClient(
            timeout=5.0, verify=False, follow_redirects=False,
            headers={"User-Agent": "CryptoPulse-Security-Scanner/2.0 (research@cryptopulse.in)"}
        ) as client:
            probe = await client.get(f"https://{hostname}/")
            root_status = probe.status_code

            if root_status == 503:
                # Server down/maintenance — we have TLS data, skip HTTP probing
                logger.info(f"[API] {hostname} returning 503 — skipping path probing (TLS data captured)")
                result["error"] = "503 Service Unavailable — TLS data captured"
                return result

            if root_status == 403:
                # WAF blocking — note it, but still try .well-known paths
                result["waf_protected"] = True
                logger.info(f"[API] {hostname} WAF detected (403) — trying .well-known paths only")
    except (httpx.ConnectTimeout, httpx.ConnectError) as e:
        logger.debug(f"[API] {hostname} HTTP probe failed: {e}")
        # TLS worked but HTTP didn't — still return TLS data
        return result
    except Exception:
        pass

    # Step 3: OAuth/OpenID Configuration discovery
    # WAFs often whitelist .well-known paths — always try these
    oauth_data = await _discover_oauth_config(hostname)
    if oauth_data:
        result["oauth_signing_algs"] = oauth_data.get("signing_algs", [])
        result["oauth_endpoint"] = oauth_data.get("issuer", "")
        result["oauth_raw"] = oauth_data
        if result["oauth_signing_algs"]:
            result["jwt_algorithm"] = result["oauth_signing_algs"][0]

    # Step 4: JWT detection — skip if WAF is blocking everything
    if not result["jwt_algorithm"] and not result["waf_protected"]:
        jwt_data = await _detect_jwt_algorithm(hostname)
        if jwt_data:
            result["jwt_algorithm"] = jwt_data.get("algorithm")
            result["jwt_algorithms_detected"] = jwt_data.get("algorithms", [])
            result["jwt_source"] = jwt_data.get("source", "")

    # Step 5: API docs — skip if WAF-protected (will just get 403s)
    if not result["waf_protected"]:
        api_docs = await _check_api_docs(hostname)
        if api_docs:
            result["api_docs_found"] = True
            result["api_docs_url"] = api_docs.get("url", "")
            result["api_docs_type"] = api_docs.get("type", "")

    # Step 6: AA framework — AA framework paths are often whitelisted even behind WAFs
    aa_data = await _check_aa_framework(hostname)
    if aa_data:
        result["aa_framework"] = True
        result["aa_endpoints"] = aa_data.get("endpoints", [])
        if aa_data.get("jwt_algorithm"):
            result["jwt_algorithm"] = result["jwt_algorithm"] or aa_data["jwt_algorithm"]
            result["jwt_algorithms_detected"].append(aa_data["jwt_algorithm"])

    # Step 7: mTLS check — skip if WAF-protected (403 is likely WAF, not mTLS)
    if not result["waf_protected"]:
        mtls_data = await _check_mtls(hostname)
        if mtls_data:
            result["mtls_required"] = mtls_data.get("required", False)
            result["mtls_algorithm"] = mtls_data.get("algorithm", "")

    return result


async def _tls_check(hostname: str, port: int = 443) -> Optional[Dict]:
    """Quick TLS check for API endpoint."""
    loop = asyncio.get_event_loop()
    try:
        def _check():
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
            with socket.create_connection((hostname, port), timeout=5) as sock:
                with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                    result = {
                        "tls_version": ssock.version(),
                        "cipher_suite": ssock.cipher()[0] if ssock.cipher() else "",
                    }
                    cert_der = ssock.getpeercert(binary_form=True)
                    if cert_der:
                        from cryptography import x509
                        from cryptography.hazmat.primitives.asymmetric import rsa, ec
                        cert = x509.load_der_x509_certificate(cert_der)
                        pub = cert.public_key()
                        if isinstance(pub, rsa.RSAPublicKey):
                            result["key_algorithm"] = "RSA"
                            result["key_size"] = pub.key_size
                        elif isinstance(pub, ec.EllipticCurvePublicKey):
                            result["key_algorithm"] = "ECDSA"
                            result["key_size"] = pub.key_size
                    return result
        return await loop.run_in_executor(None, _check)
    except Exception as e:
        logger.debug(f"[API] TLS check failed for {hostname}: {e}")
        return None


async def _discover_oauth_config(hostname: str) -> Optional[Dict]:
    """
    Discover OAuth/OpenID configuration via RFC 8414 well-known endpoint.
    This endpoint is public, standardized, and reveals signing algorithm support.
    """
    urls = [
        f"https://{hostname}/.well-known/openid-configuration",
        f"https://{hostname}/.well-known/oauth-authorization-server",
    ]

    async with httpx.AsyncClient(
        timeout=5.0,
        verify=False,
        follow_redirects=True,
        headers={"User-Agent": "CryptoPulse-Security-Scanner/2.0 (research@cryptopulse.in)"}
    ) as client:
        for url in urls:
            try:
                resp = await client.get(url)
                if resp.status_code == 200:
                    try:
                        data = resp.json()
                        result = {}

                        # Extract signing algorithms
                        signing_algs = (
                            data.get("id_token_signing_alg_values_supported", []) or
                            data.get("token_endpoint_auth_signing_alg_values_supported", []) or
                            data.get("request_object_signing_alg_values_supported", [])
                        )
                        if signing_algs:
                            result["signing_algs"] = signing_algs

                        result["issuer"] = data.get("issuer", "")
                        result["jwks_uri"] = data.get("jwks_uri", "")
                        result["token_endpoint"] = data.get("token_endpoint", "")

                        # Check for userinfo signing
                        userinfo_algs = data.get("userinfo_signing_alg_values_supported", [])
                        if userinfo_algs:
                            result["userinfo_signing_algs"] = userinfo_algs

                        if result.get("signing_algs") or result.get("issuer"):
                            logger.info(f"[API] OAuth config found at {url}: algs={result.get('signing_algs')}")
                            return result

                    except (json.JSONDecodeError, ValueError):
                        continue
            except Exception as e:
                logger.debug(f"[API] OAuth discovery failed at {url}: {e}")
                continue
    return None


async def _detect_jwt_algorithm(hostname: str) -> Optional[Dict]:
    """
    Detect JWT signing algorithm by examining response headers, cookies,
    and body content across multiple HTTP methods and endpoints.
    """
    import re
    algorithms = []
    source = None

    jwt_pattern = re.compile(r'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+')

    # Endpoints likely to return JWTs or auth info
    test_paths = [
        "/api/v1/health",
        "/api/health",
        "/health",
        "/api/status",
        "/",
        "/login",
        "/api/login",
        "/auth/token",
        "/oauth/token",
        "/api/v1/auth",
        "/api/auth/login",
    ]

    # User agents — some servers return different auth for mobile vs browser
    user_agents = [
        "CryptoPulse-Security-Scanner/2.0",
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Mobile Safari/537.36",
    ]

    def _scan_response_for_jwt(resp, path_label):
        """Scan a response's headers, cookies, and body for JWT tokens."""
        found_algs = []
        found_source = None

        # Check all response headers for JWT tokens
        for header_name, header_value in resp.headers.items():
            jwt_alg = _extract_jwt_alg_from_value(header_value)
            if jwt_alg:
                found_algs.append(jwt_alg)
                found_source = f"header:{header_name} at {path_label}"

        # Check Set-Cookie headers for JWT tokens
        for cookie_val in resp.headers.get_list("set-cookie") if hasattr(resp.headers, 'get_list') else []:
            if "eyJ" in cookie_val:
                matches = jwt_pattern.findall(cookie_val)
                for m in matches[:2]:
                    alg = _extract_jwt_alg(m)
                    if alg:
                        found_algs.append(alg)
                        found_source = found_source or f"set-cookie at {path_label}"

        # Check WWW-Authenticate for Bearer realm + algorithm hints
        www_auth = resp.headers.get("www-authenticate", "")
        if "Bearer" in www_auth:
            found_source = found_source or f"www-authenticate-bearer at {path_label}"
            # Some servers include algorithm info in WWW-Authenticate
            if "algorithm=" in www_auth.lower():
                for part in www_auth.split(","):
                    if "algorithm=" in part.lower():
                        alg_val = part.split("=", 1)[1].strip().strip('"')
                        if alg_val.upper() in JWT_RISK_MAP:
                            found_algs.append(alg_val.upper())

        # Check response body for JWT patterns
        if resp.status_code in (200, 201, 301, 302, 401, 403):
            try:
                body = resp.text[:8000]
                matches = jwt_pattern.findall(body)
                for match in matches[:3]:
                    alg = _extract_jwt_alg(match)
                    if alg:
                        found_algs.append(alg)
                        found_source = found_source or f"body at {path_label}"

                # Check for JWKS inline (reveals supported algorithms)
                if '"keys"' in body and '"kty"' in body:
                    try:
                        data = json.loads(body)
                        for key in data.get("keys", []):
                            alg = key.get("alg")
                            if alg:
                                found_algs.append(alg)
                                found_source = found_source or f"jwks at {path_label}"
                    except (json.JSONDecodeError, ValueError):
                        pass
            except Exception:
                pass

        return found_algs, found_source

    async with httpx.AsyncClient(
        timeout=5.0,
        verify=False,
        follow_redirects=True,
        headers={"User-Agent": user_agents[0]}
    ) as client:
        # Phase 1: GET requests on standard paths
        for path in test_paths:
            try:
                resp = await client.get(f"https://{hostname}{path}")
                algs, src = _scan_response_for_jwt(resp, path)
                if algs:
                    algorithms.extend(algs)
                    source = source or src
                    break
            except Exception:
                continue

        # Phase 2: Try POST to auth endpoints (may trigger JWT in response)
        if not algorithms:
            auth_posts = [
                ("/api/login", {"username": "", "password": ""}),
                ("/auth/token", {"grant_type": "client_credentials"}),
                ("/oauth/token", {"grant_type": "client_credentials"}),
                ("/api/v1/auth/login", {"username": "", "password": ""}),
            ]
            for path, body in auth_posts:
                try:
                    resp = await client.post(
                        f"https://{hostname}{path}",
                        json=body,
                        headers={"Content-Type": "application/json", "User-Agent": user_agents[0]},
                    )
                    algs, src = _scan_response_for_jwt(resp, f"POST {path}")
                    if algs:
                        algorithms.extend(algs)
                        source = source or src
                        break
                except Exception:
                    continue

        # Phase 3: Try mobile user-agent on root (some servers return tokens for mobile)
        if not algorithms:
            try:
                resp = await client.get(
                    f"https://{hostname}/",
                    headers={"User-Agent": user_agents[1]},
                )
                algs, src = _scan_response_for_jwt(resp, "/ (mobile-ua)")
                if algs:
                    algorithms.extend(algs)
                    source = source or src
            except Exception:
                pass

        # Phase 4: Check JWKS URI directly
        if not algorithms:
            for jwks_path in ["/.well-known/jwks.json", "/jwks", "/api/jwks"]:
                try:
                    resp = await client.get(f"https://{hostname}{jwks_path}")
                    if resp.status_code == 200:
                        try:
                            data = resp.json()
                            for key in data.get("keys", []):
                                alg = key.get("alg")
                                if alg:
                                    algorithms.append(alg)
                                    source = source or f"jwks at {jwks_path}"
                        except (json.JSONDecodeError, ValueError):
                            pass
                except Exception:
                    continue

    if algorithms:
        unique_algs = list(set(algorithms))
        return {
            "algorithm": unique_algs[0],
            "algorithms": unique_algs,
            "source": source,
        }
    return None


def _extract_jwt_alg(jwt_token: str) -> Optional[str]:
    """Extract algorithm from a JWT token's header."""
    try:
        parts = jwt_token.split(".")
        if len(parts) >= 2:
            header_b64 = parts[0]
            # Add padding
            padding = 4 - len(header_b64) % 4
            if padding != 4:
                header_b64 += "=" * padding
            header_bytes = base64.urlsafe_b64decode(header_b64)
            header = json.loads(header_bytes)
            return header.get("alg")
    except Exception:
        pass
    return None


def _extract_jwt_alg_from_value(value: str) -> Optional[str]:
    """Try to extract JWT algorithm from an HTTP header value."""
    if not value or len(value) < 20:
        return None
    # Look for JWT pattern
    if value.startswith("eyJ") and "." in value:
        return _extract_jwt_alg(value)
    # Look for Bearer token
    if "Bearer " in value:
        token = value.split("Bearer ")[-1].strip()
        if token.startswith("eyJ"):
            return _extract_jwt_alg(token)
    return None


async def _check_api_docs(hostname: str) -> Optional[Dict]:
    """Check for public API documentation."""
    doc_paths = [
        ("/swagger.json", "swagger"),
        ("/openapi.json", "openapi"),
        ("/api-docs", "swagger-ui"),
        ("/v1/api-docs", "swagger-ui"),
    ]

    async with httpx.AsyncClient(
        timeout=5.0, verify=False, follow_redirects=True,
        headers={"User-Agent": "CryptoPulse-Security-Scanner/2.0"}
    ) as client:
        for path, doc_type in doc_paths:
            try:
                resp = await client.get(f"https://{hostname}{path}")
                if resp.status_code == 200:
                    content_type = resp.headers.get("content-type", "")
                    if "json" in content_type or "yaml" in content_type or "html" in content_type:
                        return {
                            "url": f"https://{hostname}{path}",
                            "type": doc_type,
                            "status": resp.status_code,
                        }
            except Exception:
                continue
    return None


async def _check_aa_framework(hostname: str) -> Optional[Dict]:
    """
    Check for RBI Account Aggregator framework endpoints.
    Every regulated Indian bank must expose FIP APIs.
    """
    found_endpoints = []
    jwt_alg = None

    async with httpx.AsyncClient(
        timeout=5.0, verify=False, follow_redirects=True,
        headers={"User-Agent": "CryptoPulse-Security-Scanner/2.0"}
    ) as client:
        for path in AA_FRAMEWORK_PATHS:
            try:
                resp = await client.get(f"https://{hostname}{path}")
                if resp.status_code in (200, 401, 403, 405):
                    found_endpoints.append({
                        "path": path,
                        "status": resp.status_code,
                    })

                    # Check for JWT in response
                    for hdr_name, hdr_val in resp.headers.items():
                        alg = _extract_jwt_alg_from_value(hdr_val)
                        if alg:
                            jwt_alg = alg
            except Exception:
                continue

    if found_endpoints:
        return {
            "endpoints": found_endpoints,
            "jwt_algorithm": jwt_alg,
        }
    return None


async def _check_mtls(hostname: str) -> Optional[Dict]:
    """
    Check if endpoint requires mutual TLS (mTLS).
    When connecting without a client cert, mTLS endpoints respond
    with a specific TLS error or HTTP 403.
    """
    loop = asyncio.get_event_loop()
    try:
        def _check():
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE

            with socket.create_connection((hostname, 443), timeout=5) as sock:
                with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                    # Send HTTP request
                    ssock.send(f"GET / HTTP/1.1\r\nHost: {hostname}\r\n\r\n".encode())
                    response = ssock.recv(2048).decode("utf-8", errors="ignore")

                    # mTLS indicators
                    if "400" in response and "certificate" in response.lower():
                        return {"required": True, "algorithm": "Unknown"}
                    if "403" in response and "ssl" in response.lower():
                        return {"required": True, "algorithm": "Unknown"}

                    return {"required": False}

        return await loop.run_in_executor(None, _check)
    except ssl.SSLError as e:
        if "CERTIFICATE_REQUIRED" in str(e) or "SSLV3_ALERT_CERTIFICATE" in str(e):
            return {"required": True, "algorithm": "Unknown"}
        return None
    except Exception:
        return None


async def _parse_robots_txt(hostname: str) -> List[str]:
    """
    Fetch robots.txt and extract Disallow paths that look like API endpoints.
    Many organisations inadvertently list internal API paths in robots.txt.
    """
    api_patterns = ["/api/", "/v1/", "/v2/", "/v3/", "/graphql", "/admin/",
                    "/internal/", "/gateway/", "/service/"]
    discovered: List[str] = []

    try:
        async with httpx.AsyncClient(
            timeout=5.0, verify=False,
            headers={"User-Agent": "CryptoPulse-Security-Scanner/2.0"}
        ) as client:
            resp = await client.get(f"https://{hostname}/robots.txt")
            if resp.status_code == 200:
                for line in resp.text.splitlines():
                    line = line.strip()
                    if line.lower().startswith("disallow:"):
                        path = line.split(":", 1)[1].strip()
                        if path and any(pat in path.lower() for pat in api_patterns):
                            discovered.append(path)
    except Exception as e:
        logger.debug(f"[API] robots.txt fetch failed for {hostname}: {e}")

    return discovered


async def scan_api_endpoints_batch(endpoints: List[Dict], max_concurrent: int = 3) -> List[Dict]:
    """Scan multiple API endpoints with rate limiting and host-level blacklisting."""
    results = []
    dead_hosts: Set[str] = set()
    dead_hosts_lock = asyncio.Lock()
    semaphore = asyncio.Semaphore(max_concurrent)

    async def scan_with_limit(endpoint):
        async with semaphore:
            hostname = endpoint.get("hostname", "")

            # Check if host is already marked dead — skip immediately
            if hostname in dead_hosts:
                logger.info(f"[API] Skipping {hostname} — host marked dead (503/unreachable)")
                return {
                    "hostname": hostname,
                    "scan_time": datetime.now(timezone.utc).isoformat(),
                    "discovery_method": endpoint.get("discovery_method", ""),
                    "tls_version": None,
                    "tls_score": 0,
                    "jwt_algorithm": None,
                    "jwt_algorithms_detected": [],
                    "oauth_signing_algs": [],
                    "oauth_endpoint": None,
                    "mtls_required": False,
                    "mtls_algorithm": None,
                    "api_docs_found": False,
                    "aa_framework": False,
                    "waf_protected": False,
                    "error": "Skipped — host marked dead (503/unreachable)",
                }

            result = await scan_api_endpoint(endpoint)

            # If result indicates 503 or TLS failure, mark host as dead
            error_msg = (result.get("error") or "").lower()
            if "503" in error_msg or ("tls connection" in error_msg and "failed" in error_msg):
                async with dead_hosts_lock:
                    dead_hosts.add(hostname)
                    logger.info(f"[API] Marked {hostname} as dead host: {result.get('error')}")

            await asyncio.sleep(0.5)
            return result

    tasks = [scan_with_limit(ep) for ep in endpoints]
    batch_results = await asyncio.gather(*tasks, return_exceptions=True)

    for r in batch_results:
        if isinstance(r, dict):
            results.append(r)
        elif isinstance(r, Exception):
            logger.error(f"[API] Batch scan exception: {r}")

    skipped_count = len([r for r in results if "Skipped" in (r.get("error") or "")])
    logger.info(f"[API] Scanned {len(results)} API endpoints ({skipped_count} skipped as dead hosts), "
                f"{len([r for r in results if r.get('jwt_algorithm')])} with JWT detected, "
                f"{len([r for r in results if r.get('oauth_signing_algs')])} with OAuth config")
    return results
