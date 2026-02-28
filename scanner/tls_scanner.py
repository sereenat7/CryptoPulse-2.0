# scanner/tls_scanner.py
# Real TLS handshake analysis — no simulation
# Uses Python ssl + socket for reliable scanning, sslyze for deep analysis

import ssl
import socket
import asyncio
import logging
from datetime import datetime, timezone
from typing import Dict, List, Optional, Any
from cryptography import x509
from cryptography.hazmat.primitives.asymmetric import rsa, ec, dsa, ed25519, ed448

logger = logging.getLogger("cryptopulse.tls")

# Respectful scanning config per prompt2.txt
SCAN_CONFIG = {
    'concurrent_connections': 3,
    'timeout_per_host': 10,
    'retry_on_timeout': 2,
    'user_agent': 'CryptoPulse-Security-Scanner/2.0 (research@cryptopulse.in)',
}


def _get_key_info(cert_obj) -> Dict[str, Any]:
    """Extract public key algorithm and size from a certificate."""
    pub_key = cert_obj.public_key()
    key_info = {"algorithm": "Unknown", "size": 0}

    if isinstance(pub_key, rsa.RSAPublicKey):
        key_info["algorithm"] = "RSA"
        key_info["size"] = pub_key.key_size
    elif isinstance(pub_key, ec.EllipticCurvePublicKey):
        key_info["algorithm"] = "ECDSA"
        key_info["size"] = pub_key.key_size
        key_info["curve"] = pub_key.curve.name
    elif isinstance(pub_key, dsa.DSAPublicKey):
        key_info["algorithm"] = "DSA"
        key_info["size"] = pub_key.key_size
    elif isinstance(pub_key, (ed25519.Ed25519PublicKey,)):
        key_info["algorithm"] = "Ed25519"
        key_info["size"] = 256
    elif isinstance(pub_key, (ed448.Ed448PublicKey,)):
        key_info["algorithm"] = "Ed448"
        key_info["size"] = 448
    else:
        key_info["algorithm"] = type(pub_key).__name__

    return key_info


def scan_single_host(hostname: str, port: int = 443) -> Optional[Dict]:
    """
    Perform a REAL TLS handshake against a host and extract:
    - TLS version negotiated
    - Cipher suite negotiated
    - Certificate chain details
    - Key algorithm and size
    - Certificate validity period
    - Signature algorithm
    """
    result = {
        "hostname": hostname,
        "port": port,
        "scan_time": datetime.now(timezone.utc).isoformat(),
        "tls_version": None,
        "cipher_suite": None,
        "cipher_bits": None,
        "certificate": None,
        "key_info": None,
        "error": None,
        "confidence": "HIGH"  # Live TLS handshake = high confidence
    }

    for attempt in range(SCAN_CONFIG['retry_on_timeout']):
        try:
            # Create SSL context — we want to see what the server offers
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE  # We're auditing, not connecting as a user

            with socket.create_connection(
                (hostname, port),
                timeout=SCAN_CONFIG['timeout_per_host']
            ) as sock:
                with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                    # TLS version
                    result["tls_version"] = ssock.version()

                    # Cipher suite
                    cipher = ssock.cipher()
                    if cipher:
                        result["cipher_suite"] = cipher[0]
                        result["cipher_protocol"] = cipher[1]
                        result["cipher_bits"] = cipher[2]

                    # Certificate data
                    cert_der = ssock.getpeercert(binary_form=True)
                    cert_pem_data = ssock.getpeercert()

                    if cert_der:
                        cert_obj = x509.load_der_x509_certificate(cert_der)

                        key_info = _get_key_info(cert_obj)

                        result["certificate"] = {
                            "subject": cert_obj.subject.rfc4514_string(),
                            "issuer": cert_obj.issuer.rfc4514_string(),
                            "serial_number": str(cert_obj.serial_number),
                            "not_valid_before": cert_obj.not_valid_before_utc.isoformat(),
                            "not_valid_after": cert_obj.not_valid_after_utc.isoformat(),
                            "signature_algorithm": cert_obj.signature_algorithm_oid.dotted_string,
                            "signature_algorithm_name": _oid_to_name(cert_obj.signature_algorithm_oid.dotted_string),
                            "version": cert_obj.version.name,
                        }

                        result["key_info"] = key_info

                        # Calculate certificate rotation window
                        valid_days = (cert_obj.not_valid_after_utc - cert_obj.not_valid_before_utc).days
                        days_until_expiry = (cert_obj.not_valid_after_utc - datetime.now(timezone.utc)).days
                        result["certificate"]["validity_days"] = valid_days
                        result["certificate"]["days_until_expiry"] = days_until_expiry
                        result["certificate"]["expired"] = days_until_expiry < 0

                        # Extract SANs (Subject Alternative Names)
                        try:
                            san_ext = cert_obj.extensions.get_extension_for_class(
                                x509.SubjectAlternativeName
                            )
                            sans = san_ext.value.get_values_for_type(x509.DNSName)
                            result["certificate"]["san_domains"] = sans[:20]  # Cap at 20
                        except x509.ExtensionNotFound:
                            result["certificate"]["san_domains"] = []

                    # Check for common deprecated features
                    result["deprecated_features"] = _check_deprecated(result)

            return result

        except ssl.SSLError as e:
            result["error"] = f"SSL error: {str(e)}"
            logger.warning(f"[TLS] SSL error on {hostname}: {e}")
        except socket.timeout:
            if attempt < SCAN_CONFIG['retry_on_timeout'] - 1:
                continue
            result["error"] = f"Connection timed out after {SCAN_CONFIG['timeout_per_host']}s"
            logger.warning(f"[TLS] Timeout on {hostname}")
        except ConnectionRefusedError:
            result["error"] = "Connection refused"
            logger.warning(f"[TLS] Connection refused on {hostname}")
        except OSError as e:
            result["error"] = f"Network error: {str(e)}"
            logger.warning(f"[TLS] Network error on {hostname}: {e}")
        except Exception as e:
            result["error"] = f"Unexpected error: {str(e)}"
            logger.error(f"[TLS] Error scanning {hostname}: {e}")

    return result


def _oid_to_name(oid: str) -> str:
    """Convert OID to human-readable signature algorithm name."""
    oid_map = {
        "1.2.840.113549.1.1.5": "SHA-1 with RSA",
        "1.2.840.113549.1.1.11": "SHA-256 with RSA",
        "1.2.840.113549.1.1.12": "SHA-384 with RSA",
        "1.2.840.113549.1.1.13": "SHA-512 with RSA",
        "1.2.840.113549.1.1.14": "SHA-224 with RSA",
        "1.2.840.10045.4.3.2": "ECDSA with SHA-256",
        "1.2.840.10045.4.3.3": "ECDSA with SHA-384",
        "1.2.840.10045.4.3.4": "ECDSA with SHA-512",
        "1.3.101.112": "Ed25519",
    }
    return oid_map.get(oid, f"OID:{oid}")


def _check_deprecated(result: Dict) -> List[str]:
    """Check for deprecated cryptographic features."""
    deprecated = []

    tls_ver = result.get("tls_version", "")
    if tls_ver in ("TLSv1", "TLSv1.0"):
        deprecated.append("TLS 1.0 (deprecated, RFC 8996)")
    elif tls_ver == "TLSv1.1":
        deprecated.append("TLS 1.1 (deprecated, RFC 8996)")

    cipher = result.get("cipher_suite", "") or ""
    if "3DES" in cipher or "DES-CBC3" in cipher:
        deprecated.append("3DES cipher (Sweet32 attack)")
    if "RC4" in cipher:
        deprecated.append("RC4 cipher (RFC 7465)")
    if "NULL" in cipher:
        deprecated.append("NULL cipher (no encryption)")
    if "EXPORT" in cipher:
        deprecated.append("EXPORT cipher (weak)")
    if "MD5" in cipher:
        deprecated.append("MD5 in cipher suite")

    key_info = result.get("key_info", {})
    if key_info:
        if key_info.get("algorithm") == "RSA" and key_info.get("size", 0) < 2048:
            deprecated.append(f"RSA key < 2048 bits ({key_info['size']})")

    sig_algo = result.get("certificate", {}).get("signature_algorithm_name", "")
    if "SHA-1" in sig_algo:
        deprecated.append("SHA-1 signature (collision attacks known)")

    return deprecated


async def scan_hosts_batch(hosts: List[Dict], max_concurrent: int = 3) -> List[Dict]:
    """
    Scan multiple hosts with rate limiting.
    Uses thread pool executor since TLS handshakes are blocking I/O.
    """
    results = []
    semaphore = asyncio.Semaphore(max_concurrent)
    loop = asyncio.get_event_loop()

    async def scan_with_limit(host_info):
        async with semaphore:
            hostname = host_info["hostname"]
            result = await loop.run_in_executor(
                None, scan_single_host, hostname, 443
            )
            # Small delay between scans — respectful scanning
            await asyncio.sleep(0.5)
            return result

    tasks = [scan_with_limit(h) for h in hosts]
    batch_results = await asyncio.gather(*tasks, return_exceptions=True)

    for r in batch_results:
        if isinstance(r, dict):
            results.append(r)
        elif isinstance(r, Exception):
            logger.error(f"[TLS] Batch scan exception: {r}")

    logger.info(f"[TLS] Scanned {len(results)} hosts, {len([r for r in results if not r.get('error')])} successful")
    return results


def categorize_endpoint(hostname: str, tls_result: Dict = None) -> str:
    """Categorize an endpoint: api, web, legacy, internal."""
    hostname_lower = hostname.lower()

    if any(x in hostname_lower for x in ['api.', '/api/', 'rest.', 'gateway.']):
        return "api"
    if any(x in hostname_lower for x in ['admin.', 'internal.', 'staging.', 'dev.', 'test.']):
        return "internal"
    if tls_result and tls_result.get("tls_version") in ("TLSv1", "TLSv1.0", "TLSv1.1"):
        return "legacy"
    if any(x in hostname_lower for x in ['legacy.', 'old.', 'v1.']):
        return "legacy"

    return "web"
