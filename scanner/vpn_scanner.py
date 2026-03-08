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

# VPN hostname patterns banks typically use
VPN_HOSTNAME_PATTERNS = [
    "vpn", "remotevpn", "anyconnect", "gateway", "ssl-vpn",
    "sslvpn", "partner-vpn", "remote", "globalprotect", "gp",
    "ra-vpn", "ravpn", "ipsec", "tunnel", "connect",
    "swift-gw", "swiftnet", "alliance-gateway",
    "npci-connect", "settlement-gw",
]

# SSL-VPN ports to check
SSL_VPN_PORTS = [443, 4443, 10443, 8443, 1194]

# IKE ports
IKE_PORTS = [500, 4500]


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
        for pattern in VPN_HOSTNAME_PATTERNS[:10]:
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

                # Try to identify VPN product from HTTP response
                try:
                    ssock.send(b"GET / HTTP/1.1\r\nHost: " + hostname.encode() + b"\r\n\r\n")
                    response = ssock.recv(4096).decode("utf-8", errors="ignore")
                    if "GlobalProtect" in response:
                        result["product"] = "Palo Alto GlobalProtect"
                    elif "AnyConnect" in response or "webvpn" in response:
                        result["product"] = "Cisco AnyConnect"
                    elif "FortiGate" in response or "fortinet" in response.lower():
                        result["product"] = "Fortinet FortiGate"
                    elif "Citrix" in response or "NetScaler" in response:
                        result["product"] = "Citrix Gateway"
                    elif "F5" in response or "BIG-IP" in response:
                        result["product"] = "F5 BIG-IP APM"
                    else:
                        result["product"] = "Unknown SSL-VPN"
                except Exception:
                    result["product"] = "SSL-VPN (banner unavailable)"

                # Extract certificate info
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

    return results
