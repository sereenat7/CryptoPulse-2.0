# scanner/vpn_scanner.py
# VPN and SSL-VPN endpoint discovery + IKE fingerprinting
# Real scanning against public VPN endpoints — no simulation
#
# Discovery methods:
#   1. Shodan query for IKE/SSL-VPN services
#   2. CT log subdomain pattern matching (vpn.*, remotevpn.*, etc.)
#   3. Port probing for IKE (UDP 500/4500) and SSL-VPN (TCP 443/4443/10443/8443)
#
# Citations:
#   NIST SP 800-131A Rev 2 — DH Group 2 below 112-bit threshold
#   IETF draft-ietf-ipsecme-ikev2-pqc — PQC IKE extension (in progress)

import ssl
import socket
import struct
import asyncio
import logging
import httpx
from typing import Dict, List, Any, Optional, Set
from datetime import datetime, timezone

logger = logging.getLogger("cryptopulse.vpn")

# VPN hostname patterns banks typically use — comprehensive list
VPN_HOSTNAME_PATTERNS = [
    # Standard VPN prefixes
    "vpn", "vpn1", "vpn2", "remotevpn", "sslvpn", "globalprotect", "anyconnect",
    "remote", "remoteaccess", "ra", "access", "gateway", "gw",
    # Product-specific prefixes
    "citrix", "netscaler", "pulse", "f5", "ivanti",
    # Additional common patterns
    "ras", "ssl", "tunnel", "connect", "gp",
    "ra-vpn", "ravpn", "ssl-vpn", "partner-vpn",
    "ipsec", "ikev2",
    # Corporate / partner access
    "extranet", "partner-access", "vendor-access", "b2b",
    "cag", "cag1", "cag2",       # Citrix Access Gateway
    "agee", "ag",                 # Citrix Access Gateway EE
    "zscaler", "ztna",            # ZTNA proxies
    # Banking / financial network gateways
    "swift-gw", "swiftnet", "alliance-gateway",
    "npci-connect", "settlement-gw", "rtgs-gw", "neft-gw",
    "sfms", "sfms-gw",            # SFMS (Structured Financial Messaging System)
    # Fortinet / Palo Alto / Check Point
    "fortigate", "fortivpn", "forti",
    "panorama", "prisma",
    "checkpoint", "cpvpn",
    # OTP / 2FA entry points often co-located with VPNs
    "otp", "2fa", "mfa",
]

# PNB-specific VPN hostnames to probe directly
PNB_SPECIFIC_HOSTNAMES = [
    "vpn.pnb.co.in", "remote.pnb.co.in", "sslvpn.pnb.co.in",
    "globalprotect.pnb.co.in", "anyconnect.pnb.co.in",
    "gateway.pnb.co.in", "ra.pnb.co.in", "access.pnb.co.in",
    "citrix.pnb.co.in", "netscaler.pnb.co.in", "pulse.pnb.co.in",
    "f5.pnb.co.in", "ras.pnb.co.in", "tunnel.pnb.co.in",
    "connect.pnb.co.in", "gw.pnb.co.in",
]

PNB_BANK_IN_SPECIFIC_HOSTNAMES = [
    "vpn.pnb.bank.in", "remote.pnb.bank.in", "sslvpn.pnb.bank.in",
    "globalprotect.pnb.bank.in", "anyconnect.pnb.bank.in",
    "gateway.pnb.bank.in", "ra.pnb.bank.in", "access.pnb.bank.in",
    "citrix.pnb.bank.in", "netscaler.pnb.bank.in", "pulse.pnb.bank.in",
    "f5.pnb.bank.in", "ras.pnb.bank.in", "tunnel.pnb.bank.in",
    "connect.pnb.bank.in", "gw.pnb.bank.in", "extranet.pnb.bank.in",
    "b2b.pnb.bank.in", "partner.pnb.bank.in", "ztna.pnb.bank.in",
]

# SSL-VPN ports to check — comprehensive for banking VPN products
SSL_VPN_PORTS = [
    443,    # Standard HTTPS / SSL-VPN
    4443,   # Cisco AnyConnect alternate
    8443,   # Palo Alto GlobalProtect / generic alt-HTTPS
    10443,  # Fortinet SSL-VPN
    1194,   # OpenVPN (TCP)
    8888,   # Citrix Gateway
    9443,   # Citrix Gateway alternate
    444,    # Pulse Secure / Ivanti Connect Secure
    10000,  # Fortinet admin / SSL-VPN
    4433,   # Alternate HTTPS
    8080,   # HTTP proxy / alternate
    8090,   # Alternate web
    943,    # OpenVPN Access Server admin
    1723,   # PPTP (legacy, high-risk)
    1701,   # L2TP
    8843,   # Meraki VPN
]

# IKE ports
IKE_PORTS = [500, 4500]

# ── VPN product fingerprinting patterns ──
# Maps URL path fragments and HTTP response signatures to VPN products.
# Each entry: (product_name, [(method, path, response_pattern), ...])
VPN_FINGERPRINT_PATHS = [
    {
        "product": "Cisco AnyConnect",
        "paths": ["/+CSCOE+/logon.html", "/+CSCOT+/oem-customization"],
        "response_markers": ["+CSCOE+", "+CSCOT+", "webvpn", "AnyConnect"],
    },
    {
        "product": "Palo Alto GlobalProtect",
        "paths": ["/global-protect/login.esp", "/ssl-vpn/hipreport.esp"],
        "response_markers": ["GlobalProtect", "global-protect", "ssl-vpn", "PanOS"],
    },
    {
        "product": "Fortinet FortiGate",
        "paths": ["/remote/login", "/remote/info"],
        "response_markers": ["FortiGate", "fortinet", "/remote/login", "fortitoken"],
    },
    {
        "product": "Pulse Secure / Ivanti",
        "paths": ["/dana-na/auth/url_default/welcome.cgi", "/dana/"],
        "response_markers": ["dana-na", "dana/", "Pulse Secure", "Ivanti"],
    },
    {
        "product": "Citrix NetScaler Gateway",
        "paths": ["/vpn/index.html", "/cgi/login"],
        "response_markers": ["Citrix", "NetScaler", "nsc_", "NSC_"],
    },
    {
        "product": "F5 BIG-IP APM",
        "paths": ["/my.policy", "/tmui/login.jsp"],
        "response_markers": ["F5", "BIG-IP", "my.policy", "tmui"],
    },
    {
        "product": "Check Point VPN",
        "paths": ["/sslvpn/Login/Login", "/cgi-bin/home.tcl"],
        "response_markers": ["Check Point", "checkpoint", "CPHAP", "SmartConsole"],
    },
    {
        "product": "SonicWall SMA",
        "paths": ["/cgi-bin/welcome", "/cgi-bin/portal"],
        "response_markers": ["SonicWall", "sonicwall", "SMA", "NetExtender"],
    },
]

# DH groups and their quantum-risk classification
DH_GROUP_QUANTUM_RISK = {
    1:  {"bits": 768,  "type": "MODP",  "quantum_vulnerable": True,  "classical_risk": "CRITICAL", "note": "DH-768 — classically broken NOW"},
    2:  {"bits": 1024, "type": "MODP",  "quantum_vulnerable": True,  "classical_risk": "CRITICAL", "note": "DH-1024 — classically weak, quantum trivial"},
    5:  {"bits": 1536, "type": "MODP",  "quantum_vulnerable": True,  "classical_risk": "WEAK",     "note": "DH-1536 — below NIST minimum"},
    14: {"bits": 2048, "type": "MODP",  "quantum_vulnerable": True,  "classical_risk": "SAFE",     "note": "DH-2048 — classically OK, quantum-vulnerable via Shor's"},
    15: {"bits": 3072, "type": "MODP",  "quantum_vulnerable": True,  "classical_risk": "SAFE",     "note": "DH-3072 — classically strong, still quantum-vulnerable"},
    16: {"bits": 4096, "type": "MODP",  "quantum_vulnerable": True,  "classical_risk": "SAFE",     "note": "DH-4096 — classically strong, still quantum-vulnerable"},
    19: {"bits": 256,  "type": "ECP",   "quantum_vulnerable": True,  "classical_risk": "SAFE",     "note": "ECP-256 — Shor's breaks all ECC"},
    20: {"bits": 384,  "type": "ECP",   "quantum_vulnerable": True,  "classical_risk": "SAFE",     "note": "ECP-384 — current best practice, quantum-vulnerable"},
    21: {"bits": 521,  "type": "ECP",   "quantum_vulnerable": True,  "classical_risk": "SAFE",     "note": "ECP-521 — strongest ECC, still quantum-vulnerable"},
    31: {"bits": 256,  "type": "Curve", "quantum_vulnerable": True,  "classical_risk": "SAFE",     "note": "Curve25519 — modern, quantum-vulnerable"},
}


async def discover_vpn_endpoints(domain: str, subdomains: Set[str],
                                  shodan_api_key: str = "") -> List[Dict]:
    """
    Discover VPN endpoints for a domain through multiple methods.
    Returns list of discovered VPN endpoints with metadata.
    """
    vpn_endpoints = []
    seen_hosts = set()

    # Method 1: Pattern-match subdomains from CT logs
    for subdomain in subdomains:
        subdomain_lower = subdomain.lower()
        for pattern in VPN_HOSTNAME_PATTERNS:
            if pattern in subdomain_lower:
                if subdomain not in seen_hosts:
                    seen_hosts.add(subdomain)
                    vpn_endpoints.append({
                        "hostname": subdomain,
                        "discovery_method": "ct_log_pattern",
                        "pattern_matched": pattern,
                        "type": "ssl-vpn" if any(x in subdomain_lower for x in ["ssl", "anyconnect", "globalprotect"]) else "ipsec",
                    })
                break

    # Method 2: Generate common VPN hostnames to check (async DNS via executor)
    base_domain = domain.split(".")
    if len(base_domain) >= 2:
        loop = asyncio.get_event_loop()
        # Probe all patterns (not just first 10) for thorough discovery
        for pattern in VPN_HOSTNAME_PATTERNS:
            candidate = f"{pattern}.{domain}"
            if candidate not in seen_hosts:
                try:
                    await loop.run_in_executor(None, socket.gethostbyname, candidate)
                    seen_hosts.add(candidate)
                    vpn_endpoints.append({
                        "hostname": candidate,
                        "discovery_method": "dns_bruteforce",
                        "pattern_matched": pattern,
                        "type": "unknown",
                    })
                except socket.gaierror:
                    pass

    # Method 2b: Probe PNB-specific hostnames if scanning a PNB domain
    if "pnb" in domain.lower():
        all_pnb = PNB_SPECIFIC_HOSTNAMES + PNB_BANK_IN_SPECIFIC_HOSTNAMES
        loop = asyncio.get_event_loop()
        for candidate in all_pnb:
            if candidate not in seen_hosts:
                try:
                    await loop.run_in_executor(None, socket.gethostbyname, candidate)
                    seen_hosts.add(candidate)
                    vpn_endpoints.append({
                        "hostname": candidate,
                        "discovery_method": "pnb_specific",
                        "pattern_matched": candidate.split(".")[0],
                        "type": "unknown",
                    })
                except socket.gaierror:
                    pass

    # Method 3: Shodan search for VPN products
    if shodan_api_key:
        shodan_vpns = await _shodan_vpn_search(domain, shodan_api_key)
        for svpn in shodan_vpns:
            host = svpn.get("hostname", svpn.get("ip", ""))
            if host and host not in seen_hosts:
                seen_hosts.add(host)
                vpn_endpoints.append({
                    "hostname": host,
                    "ip": svpn.get("ip"),
                    "port": svpn.get("port"),
                    "discovery_method": "shodan",
                    "product": svpn.get("product", ""),
                    "type": svpn.get("type", "unknown"),
                    "shodan_data": svpn,
                })

    logger.info(f"[VPN] Discovered {len(vpn_endpoints)} VPN endpoints for {domain}")
    return vpn_endpoints


async def _shodan_vpn_search(domain: str, api_key: str) -> List[Dict]:
    """Query Shodan for VPN products associated with a domain."""
    results = []
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            # Search for IKE services
            queries = [
                f'ssl.cert.subject.cn:"{domain}" port:4443,10443,8443',
                f'org:"{domain.split(".")[0]}" port:500',
            ]
            for query in queries:
                try:
                    resp = await client.get(
                        f"https://api.shodan.io/shodan/host/search",
                        params={"key": api_key, "query": query, "minify": True},
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        for match in data.get("matches", [])[:10]:
                            product = match.get("product", "")
                            vpn_type = "ssl-vpn"
                            if match.get("port") in (500, 4500):
                                vpn_type = "ipsec"
                            results.append({
                                "ip": match.get("ip_str"),
                                "port": match.get("port"),
                                "hostname": match.get("hostnames", [""])[0] if match.get("hostnames") else "",
                                "product": product,
                                "type": vpn_type,
                                "org": match.get("org", ""),
                            })
                except Exception as e:
                    logger.warning(f"[VPN] Shodan query failed: {e}")
    except Exception as e:
        logger.warning(f"[VPN] Shodan VPN search error: {e}")
    return results


async def scan_vpn_endpoint(endpoint: Dict) -> Dict:
    """
    Scan a VPN endpoint for cryptographic configuration.
    Uses SSL-VPN TLS probing and IKE fingerprinting.
    """
    hostname = endpoint.get("hostname", "")
    result = {
        "hostname": hostname,
        "type": endpoint.get("type", "unknown"),
        "discovery_method": endpoint.get("discovery_method", ""),
        "scan_time": datetime.now(timezone.utc).isoformat(),
        "error": None,
    }

    vpn_type = endpoint.get("type", "unknown")

    if vpn_type == "ssl-vpn" or vpn_type == "unknown":
        # Probe SSL-VPN ports
        ssl_result = await _probe_ssl_vpn(hostname)
        if ssl_result:
            result.update(ssl_result)
            result["type"] = "ssl-vpn"
            return result

    if vpn_type == "ipsec" or vpn_type == "unknown":
        # Try IKE fingerprinting
        ike_result = await _probe_ike(hostname)
        if ike_result and not ike_result.get("error"):
            result.update(ike_result)
            result["type"] = "ipsec"
            return result

    # Fallback: try standard TLS on common SSL-VPN ports
    for port in SSL_VPN_PORTS:
        try:
            tls_result = await _tls_probe(hostname, port)
            if tls_result and not tls_result.get("error"):
                result.update(tls_result)
                result["type"] = "ssl-vpn"
                result["port"] = port
                return result
        except Exception:
            continue

    result["error"] = "No VPN service detected on standard ports"
    return result


async def _probe_ssl_vpn(hostname: str) -> Optional[Dict]:
    """Probe SSL-VPN gateways (Cisco AnyConnect, Palo Alto GlobalProtect, etc.)."""
    for port in SSL_VPN_PORTS:
        try:
            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(None, _ssl_vpn_check, hostname, port)
            if result:
                return result
        except Exception:
            continue
    return None


def _ssl_vpn_check(hostname: str, port: int) -> Optional[Dict]:
    """Check a single SSL-VPN port."""
    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        with socket.create_connection((hostname, port), timeout=8) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                tls_version = ssock.version()
                cipher = ssock.cipher()
                cert_der = ssock.getpeercert(binary_form=True)

                result = {
                    "tls_version": tls_version,
                    "cipher_suite": cipher[0] if cipher else "",
                    "cipher_bits": cipher[2] if cipher else 0,
                    "port": port,
                }

                # Extract certificate info first (uses the initial connection)
                if cert_der:
                    from cryptography import x509
                    cert_obj = x509.load_der_x509_certificate(cert_der)
                    pub_key = cert_obj.public_key()
                    from cryptography.hazmat.primitives.asymmetric import rsa, ec
                    if isinstance(pub_key, rsa.RSAPublicKey):
                        result["key_algorithm"] = "RSA"
                        result["key_size"] = pub_key.key_size
                    elif isinstance(pub_key, ec.EllipticCurvePublicKey):
                        result["key_algorithm"] = "ECDSA"
                        result["key_size"] = pub_key.key_size

                    valid_days = (cert_obj.not_valid_after_utc - cert_obj.not_valid_before_utc).days
                    result["cert_validity_days"] = valid_days
                    result["cert_subject"] = cert_obj.subject.rfc4514_string()

        # Product fingerprinting — use fresh connections per probe
        # (can't reuse socket after Connection: close or server-side close)
        product_identified = False

        # Phase 1: Probe known VPN-specific URL paths with fresh connections
        for fp in VPN_FINGERPRINT_PATHS:
            if product_identified:
                break
            for path in fp["paths"]:
                try:
                    probe_ctx = ssl.create_default_context()
                    probe_ctx.check_hostname = False
                    probe_ctx.verify_mode = ssl.CERT_NONE
                    with socket.create_connection((hostname, port), timeout=5) as psock:
                        with probe_ctx.wrap_socket(psock, server_hostname=hostname) as pssock:
                            req = (f"GET {path} HTTP/1.1\r\n"
                                   f"Host: {hostname}\r\n"
                                   f"User-Agent: CryptoPulse-Scanner/2.0\r\n"
                                   f"Connection: close\r\n\r\n").encode()
                            pssock.send(req)
                            response = pssock.recv(8192).decode("utf-8", errors="ignore")
                            for marker in fp["response_markers"]:
                                if marker in response:
                                    result["product"] = fp["product"]
                                    result["fingerprint_path"] = path
                                    result["fingerprint_marker"] = marker
                                    product_identified = True
                                    break
                except Exception:
                    continue
                if product_identified:
                    break

        # Phase 2: Fallback — generic GET / with broad signature matching
        if not product_identified:
            try:
                probe_ctx = ssl.create_default_context()
                probe_ctx.check_hostname = False
                probe_ctx.verify_mode = ssl.CERT_NONE
                with socket.create_connection((hostname, port), timeout=5) as psock:
                    with probe_ctx.wrap_socket(psock, server_hostname=hostname) as pssock:
                        pssock.send(b"GET / HTTP/1.1\r\nHost: " + hostname.encode() +
                                    b"\r\nUser-Agent: CryptoPulse-Scanner/2.0\r\nConnection: close\r\n\r\n")
                        response = pssock.recv(8192).decode("utf-8", errors="ignore")
                        # Check fingerprints
                        for fp in VPN_FINGERPRINT_PATHS:
                            for marker in fp["response_markers"]:
                                if marker in response:
                                    result["product"] = fp["product"]
                                    result["fingerprint_marker"] = marker
                                    product_identified = True
                                    break
                            if product_identified:
                                break
                        # Phase 3: Check Server/X-Powered-By headers for product hints
                        if not product_identified:
                            resp_lower = response.lower()
                            header_fingerprints = [
                                ("Cisco AnyConnect", ["anyconnect", "webvpn", "cisco"]),
                                ("Palo Alto GlobalProtect", ["globalprotect", "panos", "palo alto"]),
                                ("Fortinet FortiGate", ["fortigate", "fortinet", "fortitoken", "forticlient"]),
                                ("Citrix NetScaler Gateway", ["citrix", "netscaler", "nsc_"]),
                                ("F5 BIG-IP APM", ["big-ip", "f5-", "bigip"]),
                                ("Pulse Secure / Ivanti", ["pulse secure", "ivanti", "dana-na"]),
                                ("Check Point VPN", ["check point", "checkpoint", "cphap"]),
                                ("SonicWall SMA", ["sonicwall", "netextender"]),
                                ("Sophos XG", ["sophos", "cyberoam"]),
                                ("WatchGuard", ["watchguard", "firebox"]),
                                ("Juniper SRX", ["juniper", "junos", "srx"]),
                                ("Barracuda", ["barracuda", "cloudgen"]),
                                ("Array Networks", ["array networks", "arrayos"]),
                            ]
                            for prod_name, markers in header_fingerprints:
                                for m in markers:
                                    if m in resp_lower:
                                        result["product"] = prod_name
                                        result["fingerprint_marker"] = m
                                        product_identified = True
                                        break
                                if product_identified:
                                    break
            except Exception:
                pass

        if not product_identified:
            result["product"] = "Unknown SSL-VPN"

        return result
    except (socket.timeout, ConnectionRefusedError, OSError, ssl.SSLError):
        return None
    except Exception as e:
        logger.debug(f"[VPN] SSL-VPN check failed on {hostname}:{port}: {e}")
        return None


async def _probe_ike(hostname: str) -> Optional[Dict]:
    """
    Send IKEv2 SA_INIT to probe VPN IKE configuration.
    This is the public negotiation phase — no auth required.
    """
    loop = asyncio.get_event_loop()
    try:
        result = await loop.run_in_executor(None, _ike_probe_sync, hostname)
        return result
    except Exception as e:
        logger.debug(f"[VPN] IKE probe failed for {hostname}: {e}")
        return None


def _ike_probe_sync(hostname: str) -> Optional[Dict]:
    """
    Synchronous IKE probe — sends a minimal IKEv2 SA_INIT.
    """
    try:
        ip = socket.gethostbyname(hostname)
    except socket.gaierror:
        return {"error": f"Cannot resolve {hostname}"}

    # Build minimal IKEv2 SA_INIT
    # This is a standards-compliant IKEv2 initial exchange
    spi_i = b'\x01\x02\x03\x04\x05\x06\x07\x08'
    spi_r = b'\x00' * 8

    # SA Payload with common proposals
    # Proposal: AES-256-CBC, SHA-256, DH Group 14
    sa_payload = _build_ikev2_sa_payload()

    # IKEv2 Header
    next_payload = 33  # SA
    version = 0x20     # IKEv2
    exchange_type = 34 # IKE_SA_INIT
    flags = 0x08       # Initiator
    message_id = 0
    
    header = struct.pack("!8s8sBBBBII",
        spi_i, spi_r,
        next_payload, version, exchange_type, flags,
        message_id, 28 + len(sa_payload)  # header(28) + payload
    )

    packet = header + sa_payload

    result = {
        "ike_version": None,
        "dh_group": None,
        "encryption": None,
        "authentication": None,
        "pfs": False,
    }

    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(5)
        sock.sendto(packet, (ip, 500))

        try:
            response, addr = sock.recvfrom(4096)
            if len(response) >= 28:
                # Parse IKEv2 response header
                resp_version = response[17]
                if (resp_version >> 4) == 2:
                    result["ike_version"] = "IKEv2"
                elif (resp_version >> 4) == 1:
                    result["ike_version"] = "IKEv1"

                # Parse SA payload to extract offered proposals
                result["responded"] = True
                result["response_size"] = len(response)

                # Basic DH group extraction from response
                # Look for known DH group identifiers in the response
                dh_groups = _extract_dh_groups(response)
                if dh_groups:
                    result["dh_group"] = max(dh_groups)  # Best offered
                    result["dh_groups_offered"] = sorted(dh_groups)

                    # Infer other properties from DH group
                    if result["dh_group"] >= 19:
                        result["pfs"] = True
                        result["authentication"] = "ECDSA"
                    elif result["dh_group"] >= 14:
                        result["pfs"] = True
                        result["authentication"] = "RSA"

                # Try to detect encryption from response
                enc_info = _detect_encryption(response)
                if enc_info:
                    result["encryption"] = enc_info

                logger.info(f"[VPN] IKE response from {hostname}: {len(response)} bytes, "
                            f"version={result.get('ike_version')}, groups={result.get('dh_groups_offered', [])}")

        except socket.timeout:
            # No IKEv2 response — try IKEv1
            result["ike_version"] = None
            result["responded"] = False

        sock.close()
    except Exception as e:
        result["error"] = str(e)

    return result


def _build_ikev2_sa_payload() -> bytes:
    """Build a minimal IKEv2 SA payload with common proposals."""
    # Simplified SA payload — enough to trigger a response
    # Transform: ENCR_AES_CBC(256), PRF_HMAC_SHA2_256, INTEG_HMAC_SHA2_256, DH_GROUP_14
    proposals = bytearray()

    # Transform attributes for AES-256-CBC
    # Type 1 (ENCR): AES-CBC (12), Key Length 256
    transform_encr = struct.pack("!BBHBBH HH", 3, 0, 12, 1, 0, 12, 0x800E, 256)
    # Type 2 (PRF): HMAC-SHA-256 (5)
    transform_prf = struct.pack("!BBHBBH", 3, 0, 8, 2, 0, 5)
    # Type 3 (INTEG): HMAC-SHA-256-128 (12)
    transform_integ = struct.pack("!BBHBBH", 3, 0, 8, 3, 0, 12)
    # Type 4 (DH): Group 14 (2048-bit MODP)
    transform_dh = struct.pack("!BBHBBH", 0, 0, 8, 4, 0, 14)

    transforms = transform_encr + transform_prf + transform_integ + transform_dh
    num_transforms = 4

    # Proposal header
    proposal_header = struct.pack("!BBHBBBBI",
        0,  # Last proposal
        0,  # Reserved
        8 + len(transforms),  # Length
        1,  # Proposal number
        1,  # Protocol (IKE)
        8,  # SPI size
        num_transforms,
        0x0102030405060708  # SPI
    )

    # SA payload header
    sa_header = struct.pack("!BBH",
        0,  # Next payload (none)
        0,  # Critical bit
        4 + len(proposal_header) + len(transforms)  # Length
    )

    return sa_header + proposal_header[:-4] + struct.pack("!Q", 0x0102030405060708) + transforms


def _extract_dh_groups(response: bytes) -> List[int]:
    """Extract DH group numbers from an IKE response."""
    groups = []
    # Look for transform type 4 (DH) in the response
    # DH group IDs we care about: 1,2,5,14,15,16,19,20,21,31
    known_groups = {1, 2, 5, 14, 15, 16, 19, 20, 21, 31}

    i = 28  # Skip IKE header
    while i < len(response) - 4:
        # Look for transform type byte == 4 (DH group)
        if i + 7 < len(response):
            transform_type = response[i + 4] if i + 4 < len(response) else 0
            if transform_type == 4:
                # DH group ID is the next 2 bytes
                if i + 7 < len(response):
                    group_id = struct.unpack("!H", response[i+6:i+8])[0]
                    if group_id in known_groups:
                        groups.append(group_id)
        i += 1

    return list(set(groups))


def _detect_encryption(response: bytes) -> Optional[str]:
    """Try to detect encryption algorithm from IKE response."""
    # Look for common encryption transform IDs
    enc_map = {
        3: "3DES-CBC",
        12: "AES-CBC",
        13: "AES-CTR",
        18: "AES-GCM-128",
        19: "AES-GCM-192",
        20: "AES-GCM-256",
    }

    i = 28
    while i < len(response) - 6:
        if i + 5 < len(response):
            transform_type = response[i + 4] if i + 4 < len(response) else 0
            if transform_type == 1:  # ENCR
                if i + 7 < len(response):
                    enc_id = struct.unpack("!H", response[i+6:i+8])[0]
                    if enc_id in enc_map:
                        return enc_map[enc_id]
        i += 1
    return None


async def _tls_probe(hostname: str, port: int) -> Optional[Dict]:
    """Simple TLS probe on a specific port."""
    loop = asyncio.get_event_loop()
    try:
        result = await loop.run_in_executor(None, _tls_probe_sync, hostname, port)
        return result
    except Exception:
        return None


def _tls_probe_sync(hostname: str, port: int) -> Optional[Dict]:
    """Synchronous TLS probe."""
    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        with socket.create_connection((hostname, port), timeout=8) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                return {
                    "tls_version": ssock.version(),
                    "cipher_suite": ssock.cipher()[0] if ssock.cipher() else "",
                    "port": port,
                }
    except Exception:
        return None


async def scan_vpn_endpoints_batch(endpoints: List[Dict], max_concurrent: int = 3) -> List[Dict]:
    """Scan multiple VPN endpoints with rate limiting."""
    results = []
    semaphore = asyncio.Semaphore(max_concurrent)

    async def scan_with_limit(endpoint):
        async with semaphore:
            result = await scan_vpn_endpoint(endpoint)
            await asyncio.sleep(0.5)
            return result

    tasks = [scan_with_limit(ep) for ep in endpoints]
    batch_results = await asyncio.gather(*tasks, return_exceptions=True)

    for r in batch_results:
        if isinstance(r, dict):
            results.append(r)
        elif isinstance(r, Exception):
            logger.error(f"[VPN] Batch scan exception: {r}")

    logger.info(f"[VPN] Scanned {len(results)} VPN endpoints")

    # Detailed per-endpoint IKE/DH logging
    for r in results:
        if r.get("error"):
            logger.info(f"[VPN] {r.get('hostname', '?')} — ERROR: {r['error']}")
        elif r.get("ike_version"):
            logger.info(f"[VPN] {r.get('hostname', '?')} — {r.get('ike_version', '?')} | "
                        f"DH: {r.get('dh_group', '?')} | Enc: {r.get('encryption', '?')} | "
                        f"PFS: {r.get('pfs', False)} | Groups: {r.get('dh_groups_offered', [])}")
        elif r.get("tls_version"):
            logger.info(f"[VPN] {r.get('hostname', '?')} — SSL-VPN {r.get('product', '?')} | "
                        f"TLS: {r.get('tls_version', '?')} | Cipher: {r.get('cipher_suite', '?')} | "
                        f"Key: {r.get('key_algorithm', '?')}-{r.get('key_size', '?')}")
        else:
            logger.info(f"[VPN] {r.get('hostname', '?')} — No IKE/TLS data")

    # Enrich each result with VPN-specific crypto assessment
    for r in results:
        if not r.get("error"):
            r["crypto_assessment"] = assess_vpn_crypto(r)

    return results


# ============================================================================
# VPN CRYPTO ASSESSMENT — Quantum-readiness analysis per endpoint
# ============================================================================

def assess_vpn_crypto(vpn_result: Dict) -> Dict[str, Any]:
    """
    Perform a detailed cryptographic assessment of a VPN endpoint.
    Evaluates quantum vulnerability, IKE config, PFS, auth method,
    and produces a VPN-specific QMS sub-score.

    Citations:
      NIST SP 800-131A Rev 2 — minimum key strengths
      IETF draft-ietf-ipsecme-ikev2-pqc — PQC IKE extension
      NIST IR 8547 — quantum migration timeline
    """
    assessment: Dict[str, Any] = {
        "quantum_vulnerable": True,  # All current VPNs are quantum-vulnerable
        "risk_factors": [],
        "recommendations": [],
        "vpn_qms_subscore": 0,
    }

    risk_factors = assessment["risk_factors"]
    recommendations = assessment["recommendations"]
    subscore = 100  # Start at 100, deduct for weaknesses

    # ── 1. IKE Version Assessment ──
    ike_version = vpn_result.get("ike_version", "")
    if ike_version == "IKEv1":
        risk_factors.append({
            "factor": "ike_version",
            "severity": "HIGH",
            "detail": "IKEv1 — aggressive mode allows offline brute-force of PSK; "
                      "no support for AEAD ciphers in Phase 1",
        })
        recommendations.append("Migrate from IKEv1 to IKEv2 immediately. "
                               "IKEv1 aggressive mode exposes hash of PSK.")
        subscore -= 30
    elif ike_version == "IKEv2+IKEv1":
        risk_factors.append({
            "factor": "ike_version",
            "severity": "MEDIUM",
            "detail": "IKEv1 fallback enabled — downgrade attacks possible",
        })
        recommendations.append("Disable IKEv1 fallback. IKEv2-only is recommended.")
        subscore -= 15
    elif not ike_version and vpn_result.get("type") == "ipsec":
        risk_factors.append({
            "factor": "ike_version",
            "severity": "UNKNOWN",
            "detail": "IKE version could not be determined",
        })
        subscore -= 10

    # ── 2. DH Group / Key Exchange Assessment ──
    dh_group = vpn_result.get("dh_group", 0)
    dh_info = DH_GROUP_QUANTUM_RISK.get(dh_group)

    if dh_info:
        assessment["dh_group_info"] = dh_info
        # All DH/ECC groups are quantum-vulnerable
        risk_factors.append({
            "factor": "key_exchange_quantum",
            "severity": "HIGH",
            "detail": f"DH Group {dh_group} ({dh_info['type']}-{dh_info['bits']}) — "
                      f"quantum-vulnerable via Shor's algorithm. {dh_info['note']}",
        })
        recommendations.append(
            f"DH Group {dh_group} is quantum-vulnerable. Plan migration to PQC key exchange "
            f"(IETF draft-ietf-ipsecme-ikev2-pqc) when standards finalize."
        )

        # Classical risk penalty
        if dh_info["classical_risk"] == "CRITICAL":
            risk_factors.append({
                "factor": "key_exchange_classical",
                "severity": "CRITICAL",
                "detail": f"DH Group {dh_group} ({dh_info['bits']}-bit) is classically broken or weak NOW",
            })
            recommendations.append(
                f"URGENT: Upgrade from DH Group {dh_group} to at minimum Group 14 (2048-bit). "
                f"Prefer Group 19/20 (ECP-256/384)."
            )
            subscore -= 40
        elif dh_info["classical_risk"] == "WEAK":
            subscore -= 20
        elif dh_group == 14:
            # 2048-bit MODP: classically OK but quantum-vulnerable, minimum acceptable
            subscore -= 10
        # ECP groups get less penalty (better classical strength)
        elif dh_info["type"] == "ECP" or dh_info["type"] == "Curve":
            subscore -= 5  # Only quantum penalty, good classical posture
    elif dh_group > 0:
        subscore -= 15  # Unknown group

    # ── 3. PFS (Perfect Forward Secrecy) Assessment ──
    pfs = vpn_result.get("pfs", False)
    if not pfs:
        risk_factors.append({
            "factor": "no_pfs",
            "severity": "HIGH",
            "detail": "No Perfect Forward Secrecy — compromise of long-term key "
                      "allows decryption of all past sessions (HNDL attack vector OPEN)",
        })
        recommendations.append("Enable PFS on all VPN tunnels. Without PFS, "
                               "harvested VPN traffic is decryptable when keys are compromised.")
        subscore -= 20

    # ── 4. Authentication Method Assessment ──
    auth = (vpn_result.get("authentication") or "").upper()
    if "PSK" in auth or "PRE-SHARED" in auth:
        risk_factors.append({
            "factor": "auth_psk",
            "severity": "MEDIUM",
            "detail": "Pre-shared key (PSK) authentication — weaker than certificate-based auth; "
                      "offline brute-force possible if IKEv1 aggressive mode is used",
        })
        recommendations.append("Migrate from PSK to certificate-based authentication (X.509). "
                               "PSK is harder to rotate and audit at scale.")
        subscore -= 15
    elif not auth or auth == "UNKNOWN":
        subscore -= 5  # Unknown auth, mild penalty

    # ── 5. Encryption Assessment ──
    encryption = (vpn_result.get("encryption") or "").upper()
    if "3DES" in encryption:
        risk_factors.append({
            "factor": "encryption_3des",
            "severity": "CRITICAL",
            "detail": "3DES encryption — 64-bit block size, Sweet32 vulnerability (CVE-2016-2183)",
        })
        recommendations.append("Replace 3DES with AES-256-GCM immediately.")
        subscore -= 25
    elif "AES-128" in encryption or "AES_128" in encryption:
        subscore -= 5  # AES-128 is acceptable but AES-256 preferred
    elif not encryption or encryption == "UNKNOWN":
        subscore -= 5

    # ── 6. SSL-VPN TLS Assessment ──
    tls_version = vpn_result.get("tls_version", "")
    if tls_version == "TLSv1" or tls_version == "TLSv1.0":
        risk_factors.append({
            "factor": "tls_deprecated",
            "severity": "CRITICAL",
            "detail": "TLS 1.0 on VPN gateway — deprecated by RFC 8996, known vulnerabilities",
        })
        subscore -= 30
    elif tls_version == "TLSv1.1":
        risk_factors.append({
            "factor": "tls_deprecated",
            "severity": "HIGH",
            "detail": "TLS 1.1 on VPN gateway — deprecated by RFC 8996",
        })
        subscore -= 20
    elif tls_version == "TLSv1.2":
        # TLS 1.2 is OK but 1.3 preferred for PQC readiness
        risk_factors.append({
            "factor": "tls_no_pqc_path",
            "severity": "LOW",
            "detail": "TLS 1.2 — no native hybrid PQC handshake support; TLS 1.3 required for PQC",
        })
        subscore -= 5

    # ── 7. Cipher suite PFS check for SSL-VPN ──
    cipher_suite = vpn_result.get("cipher_suite", "")
    if cipher_suite:
        if "RSA" in cipher_suite and "ECDHE" not in cipher_suite and "DHE" not in cipher_suite:
            risk_factors.append({
                "factor": "ssl_vpn_no_pfs",
                "severity": "HIGH",
                "detail": f"SSL-VPN cipher {cipher_suite} uses static RSA key exchange — no forward secrecy",
            })
            subscore -= 15

    # Clamp score
    subscore = max(0, min(100, subscore))
    assessment["vpn_qms_subscore"] = subscore

    # Overall quantum readiness
    assessment["quantum_readiness"] = (
        "NONE" if subscore < 30 else
        "MINIMAL" if subscore < 50 else
        "PARTIAL" if subscore < 70 else
        "MODERATE"
        # No VPN can be "READY" — PQC IKE does not exist yet
    )

    return assessment


# ============================================================================
# CBOM & ECOSYSTEM INTEGRATION HELPERS
# ============================================================================

def vpn_results_to_cbom_components(vpn_results: List[Dict], scan_id: str) -> tuple:
    """
    Convert VPN scan results into CycloneDX 1.5 CBOM components and vulnerabilities.
    Returns (components, vulnerabilities) to be merged into the main CBOM.
    """
    components = []
    vulnerabilities = []

    for i, vr in enumerate(vpn_results):
        if vr.get("error"):
            continue

        hostname = vr.get("hostname", f"vpn-endpoint-{i}")
        bom_prefix = f"crypto-vpn-{i}"

        # VPN Protocol component
        vpn_type = vr.get("type", "unknown")
        product = vr.get("product", "Unknown")
        components.append({
            "type": "cryptographic-asset",
            "bom-ref": f"{bom_prefix}-proto",
            "name": f"VPN Endpoint — {hostname}",
            "version": vr.get("ike_version") or vr.get("tls_version") or "Unknown",
            "description": f"{vpn_type.upper()} endpoint ({product}) on {hostname}",
            "cryptoProperties": {
                "assetType": "protocol",
                "algorithmProperties": {
                    "primitive": "kex",
                    "parameterSetIdentifier": vr.get("encryption") or vr.get("cipher_suite") or "Unknown",
                    "executionEnvironment": "vpn-gateway",
                },
                "protocolProperties": {
                    "version": vr.get("ike_version") or vr.get("tls_version") or "Unknown",
                    "cipherSuites": [{"name": vr.get("cipher_suite", vr.get("encryption", ""))}],
                },
            },
        })

        # VPN Key Exchange component
        dh_group = vr.get("dh_group", 0)
        if dh_group:
            dh_info = DH_GROUP_QUANTUM_RISK.get(dh_group, {})
            components.append({
                "type": "cryptographic-asset",
                "bom-ref": f"{bom_prefix}-kex",
                "name": f"VPN Key Exchange — {hostname}",
                "version": f"DH-Group-{dh_group}",
                "description": f"IKE DH Group {dh_group} ({dh_info.get('type', '?')}-{dh_info.get('bits', '?')} bit)",
                "cryptoProperties": {
                    "assetType": "related-crypto-material",
                    "algorithmProperties": {
                        "primitive": "kex",
                        "parameterSetIdentifier": f"DH-Group-{dh_group}",
                    },
                },
            })

            # Quantum vulnerability for DH group
            vulnerabilities.append({
                "id": f"NIST-IR8547-VPN-DH{dh_group}-{hostname}",
                "source": {"name": "NIST IR 8547"},
                "description": (
                    f"VPN endpoint {hostname} uses DH Group {dh_group} "
                    f"({dh_info.get('type', 'MODP')}-{dh_info.get('bits', '?')} bit). "
                    f"All finite-field and elliptic-curve DH are vulnerable to Shor's algorithm on CRQC. "
                    f"{dh_info.get('note', '')}"
                ),
                "affects": [{"ref": f"{bom_prefix}-kex"}],
                "ratings": [{
                    "severity": "critical" if dh_info.get("classical_risk") == "CRITICAL" else "high",
                    "method": "other",
                    "source": {"name": "NIST IR 8547"},
                }],
                "recommendation": (
                    "No PQC IKE standard exists yet. Monitor IETF draft-ietf-ipsecme-ikev2-pqc. "
                    "In the interim, use strongest available DH group (ECP-384 / Group 20) "
                    "and enable PFS to limit exposure window."
                ),
            })

        # SSL-VPN cipher vulnerability
        cipher_suite = vr.get("cipher_suite", "")
        if cipher_suite and "RSA" in cipher_suite and "ECDHE" not in cipher_suite:
            vulnerabilities.append({
                "id": f"HNDL-VPN-NO-PFS-{hostname}",
                "source": {"name": "CryptoPulse Scanner"},
                "description": (
                    f"VPN endpoint {hostname} uses {cipher_suite} without forward secrecy. "
                    f"Harvested VPN traffic is fully decryptable by CRQC. HNDL vector: OPEN."
                ),
                "affects": [{"ref": f"{bom_prefix}-proto"}],
                "ratings": [{"severity": "critical", "method": "other"}],
                "recommendation": "Enable ECDHE key exchange on VPN gateway. "
                                  "Disable static RSA key exchange.",
            })

        # No PFS vulnerability
        if not vr.get("pfs", False):
            vulnerabilities.append({
                "id": f"VPN-NO-PFS-{hostname}",
                "source": {"name": "NIST SP 800-131A Rev 2"},
                "description": (
                    f"VPN endpoint {hostname} does not use Perfect Forward Secrecy. "
                    f"Long-term key compromise decrypts all past sessions."
                ),
                "affects": [{"ref": f"{bom_prefix}-proto"}],
                "ratings": [{"severity": "high", "method": "other"}],
                "recommendation": "Configure PFS (DH group renegotiation per session) on all VPN tunnels.",
            })

    logger.info(f"[VPN-CBOM] Generated {len(components)} VPN components, {len(vulnerabilities)} vulnerabilities")
    return components, vulnerabilities


def vpn_results_to_ecosystem_nodes(vpn_results: List[Dict]) -> List[Dict]:
    """
    Convert VPN scan results into ecosystem graph nodes.
    Each VPN endpoint becomes a node with crypto metadata.
    """
    nodes = []
    for vr in vpn_results:
        if vr.get("error"):
            continue

        hostname = vr.get("hostname", "")
        assessment = vr.get("crypto_assessment", {})
        subscore = assessment.get("vpn_qms_subscore", 0)

        nodes.append({
            "id": f"vpn:{hostname}",
            "label": hostname,
            "type": "vpn_endpoint",
            "subtype": vr.get("type", "unknown"),
            "product": vr.get("product", "Unknown"),
            "qms": subscore,
            "quantum_readiness": assessment.get("quantum_readiness", "NONE"),
            "risk_count": len(assessment.get("risk_factors", [])),
            "ike_version": vr.get("ike_version", ""),
            "dh_group": vr.get("dh_group", 0),
            "tls_version": vr.get("tls_version", ""),
            "pfs": vr.get("pfs", False),
        })

    return nodes


def calculate_vpn_penalty(vpn_results: List[Dict]) -> Dict[str, Any]:
    """
    Calculate a penalty to apply to the overall Bank QMS based on VPN weaknesses.
    Weak VPN crypto should drag down the bank's overall quantum readiness score.

    Returns dict with 'penalty' (int, 0-15) and 'detail' (str).
    """
    if not vpn_results:
        return {"penalty": 0, "detail": "No VPN endpoints discovered"}

    successful = [vr for vr in vpn_results if not vr.get("error")]
    if not successful:
        return {"penalty": 0, "detail": "No VPN endpoints responded"}

    # Average VPN QMS subscore
    subscores = []
    for vr in successful:
        assessment = vr.get("crypto_assessment", {})
        subscores.append(assessment.get("vpn_qms_subscore", 50))

    avg_subscore = sum(subscores) / len(subscores)

    # Critical findings count
    critical_count = 0
    for vr in successful:
        assessment = vr.get("crypto_assessment", {})
        for rf in assessment.get("risk_factors", []):
            if rf.get("severity") in ("CRITICAL", "HIGH"):
                critical_count += 1

    # Penalty formula:
    #   Base: (100 - avg_subscore) * 0.10 → up to 10 points
    #   Critical findings: +1 per critical/high finding, capped at 5
    base_penalty = round((100 - avg_subscore) * 0.10)
    critical_penalty = min(critical_count, 5)
    total_penalty = min(base_penalty + critical_penalty, 15)  # Cap at 15

    return {
        "penalty": total_penalty,
        "detail": (
            f"{len(successful)} VPN endpoints, avg subscore {avg_subscore:.0f}/100, "
            f"{critical_count} critical/high findings"
        ),
        "avg_vpn_subscore": round(avg_subscore),
        "critical_finding_count": critical_count,
        "vpn_endpoint_count": len(successful),
    }
