"""
Certificate chain analyzer — deep X.509 inspection.
Uses professional "observed/not observed" language throughout.
"""

import ssl
import socket
import hashlib
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from OpenSSL import crypto as ossl_crypto

logger = logging.getLogger("cryptopulse.cert")

# Weak signature algorithms
WEAK_SIG_ALGORITHMS = {
    "md2WithRSAEncryption", "md5WithRSAEncryption",
    "sha1WithRSAEncryption", "dsaWithSHA1",
    "ecdsa-with-SHA1",
}

# Legacy/untrusted EC curves
LEGACY_CURVES = {"prime192v1", "secp192r1", "prime192v2", "prime192v3", "secp160r1", "secp160r2"}

# Minimum key sizes
MIN_RSA_KEY_SIZE = 2048
MIN_EC_KEY_SIZE = 256


def analyze_cert_chain(hostname: str, port: int = 443,
                        resolved_ip: str = None) -> Dict[str, Any]:
    """
    Full certificate chain extraction and analysis.

    Extracts: leaf, intermediates, root (if presented).
    Checks: validity, algorithms, key strength, extensions, chain ordering.
    Uses professional language: "observed" / "not observed" / "unable to verify".
    """
    result = {
        "hostname": hostname,
        "port": port,
        "chain_length": 0,
        "leaf": None,
        "intermediates": [],
        "root": None,
        "chain_valid": True,
        "chain_order_valid": True,
        "hostname_match": True,
        "issues": [],
        "error": None,
    }

    try:
        # Get the full cert chain via pyOpenSSL
        chain = _get_cert_chain(hostname, port, resolved_ip)
        if not chain:
            result["error"] = "Unable to retrieve certificate chain"
            return result

        result["chain_length"] = len(chain)

        # Analyze each cert in the chain
        certs_analyzed = []
        for i, cert in enumerate(chain):
            cert_info = _analyze_single_cert(cert, i, len(chain))
            certs_analyzed.append(cert_info)

        # Classify: leaf, intermediate, root
        if certs_analyzed:
            result["leaf"] = certs_analyzed[0]
            if len(certs_analyzed) > 2:
                result["intermediates"] = certs_analyzed[1:-1]
                result["root"] = certs_analyzed[-1]
            elif len(certs_analyzed) == 2:
                # Could be intermediate or root
                last = certs_analyzed[-1]
                if last.get("is_self_signed"):
                    result["root"] = last
                else:
                    result["intermediates"] = [last]

        # ── Validation checks ──
        _check_chain_issues(result, hostname, certs_analyzed)

    except Exception as e:
        result["error"] = f"Certificate analysis failed: {str(e)[:200]}"
        logger.error(f"[CERT] Analysis failed for {hostname}: {e}")

    return result


def _get_cert_chain(hostname: str, port: int, resolved_ip: str = None) -> List:
    """Get the full certificate chain from the server using pyOpenSSL."""
    try:
        ctx = ossl_crypto.SSL.Context(ossl_crypto.SSL.TLS_CLIENT_METHOD)
        ctx.set_verify(ossl_crypto.SSL.VERIFY_NONE, lambda *a: True)

        connect_host = resolved_ip or hostname
        sock = socket.create_connection((connect_host, port), timeout=10)
        conn = ossl_crypto.SSL.Connection(ctx, sock)
        conn.set_tlsext_host_name(hostname.encode())
        conn.set_connect_state()
        conn.do_handshake()

        chain = conn.get_peer_cert_chain()
        conn.shutdown()
        sock.close()

        return chain or []
    except ImportError:
        # pyOpenSSL not available, fall back to ssl module
        return _get_cert_chain_stdlib(hostname, port, resolved_ip)
    except Exception as e:
        logger.debug(f"[CERT] pyOpenSSL chain extraction failed for {hostname}: {e}")
        return _get_cert_chain_stdlib(hostname, port, resolved_ip)


def _get_cert_chain_stdlib(hostname: str, port: int, resolved_ip: str = None) -> List:
    """Fallback: get cert chain using stdlib ssl module (leaf only typically)."""
    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        connect_host = resolved_ip or hostname
        with socket.create_connection((connect_host, port), timeout=10) as sock:
            with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                der_cert = ssock.getpeercert(True)
                if der_cert:
                    cert = ossl_crypto.load_certificate(ossl_crypto.FILETYPE_ASN1, der_cert)
                    return [cert]
        return []
    except ImportError:
        # Even the OpenSSL import failed, use pure ssl
        try:
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
            connect_host = resolved_ip or hostname
            with socket.create_connection((connect_host, port), timeout=10) as sock:
                with ctx.wrap_socket(sock, server_hostname=hostname) as ssock:
                    cert_dict = ssock.getpeercert()
                    der_cert = ssock.getpeercert(True)
                    if cert_dict or der_cert:
                        return [_dict_to_cert_info(cert_dict, der_cert)]
            return []
        except Exception as e:
            logger.debug(f"[CERT] stdlib chain extraction failed for {hostname}: {e}")
            return []


def _dict_to_cert_info(cert_dict: dict, der_cert: bytes = None) -> dict:
    """Convert stdlib cert dict to a pseudo-cert object for analysis."""
    # This is a fallback that returns a dict instead of pyOpenSSL object
    info = {"_is_dict": True, "_raw": cert_dict, "_der": der_cert}
    return info


def _analyze_single_cert(cert, index: int, chain_length: int) -> Dict[str, Any]:
    """Analyze a single certificate from the chain."""
    # Handle dict fallback from stdlib
    if isinstance(cert, dict) and cert.get("_is_dict"):
        return _analyze_cert_from_dict(cert.get("_raw", {}), cert.get("_der"), index)

    try:
        subject = _x509_name_to_str(cert.get_subject())
        issuer = _x509_name_to_str(cert.get_issuer())

        info = {
            "index": index,
            "label": "leaf" if index == 0 else ("root" if index == chain_length - 1 and subject == issuer else "intermediate"),
            "subject": subject,
            "issuer": issuer,
            "serial_number": format(cert.get_serial_number(), 'X'),
            "not_before": _parse_asn1_time(cert.get_notBefore()),
            "not_after": _parse_asn1_time(cert.get_notAfter()),
            "days_until_expiry": None,
            "signature_algorithm": cert.get_signature_algorithm().decode('utf-8', errors='ignore'),
            "public_key_type": "",
            "public_key_size": None,
            "key_usage": [],
            "extended_key_usage": [],
            "sans": [],
            "basic_constraints_ca": None,
            "aia_urls": [],
            "ocsp_urls": [],
            "crl_urls": [],
            "sct_count": 0,
            "fingerprint_sha256": hashlib.sha256(
                ossl_crypto.dump_certificate(ossl_crypto.FILETYPE_ASN1, cert)
            ).hexdigest(),
            "is_expired": cert.has_expired(),
            "is_self_signed": subject == issuer,
        }

        # Days until expiry
        not_after = info["not_after"]
        if not_after:
            try:
                expiry = datetime.strptime(not_after, "%Y-%m-%d %H:%M:%S")
                info["days_until_expiry"] = (expiry - datetime.utcnow()).days
            except (ValueError, TypeError):
                pass

        # Public key info
        pub_key = cert.get_pubkey()
        if pub_key:
            info["public_key_size"] = pub_key.bits()
            key_type = pub_key.type()
            if key_type == ossl_crypto.TYPE_RSA:
                info["public_key_type"] = "RSA"
            elif key_type == ossl_crypto.TYPE_DSA:
                info["public_key_type"] = "DSA"
            else:
                info["public_key_type"] = "EC"

        # Extensions
        for i in range(cert.get_extension_count()):
            try:
                ext = cert.get_extension(i)
                ext_name = ext.get_short_name().decode('utf-8', errors='ignore')
                ext_value = str(ext)

                if ext_name == "subjectAltName":
                    info["sans"] = [s.strip().replace("DNS:", "")
                                   for s in ext_value.split(",") if "DNS:" in s]
                elif ext_name == "keyUsage":
                    info["key_usage"] = [k.strip() for k in ext_value.split(",")]
                elif ext_name == "extendedKeyUsage":
                    info["extended_key_usage"] = [k.strip() for k in ext_value.split(",")]
                elif ext_name == "basicConstraints":
                    info["basic_constraints_ca"] = "CA:TRUE" in ext_value.upper()
                elif ext_name == "authorityInfoAccess":
                    for line in ext_value.split("\n"):
                        if "OCSP" in line and "URI:" in line:
                            info["ocsp_urls"].append(line.split("URI:")[1].strip())
                        elif "CA Issuers" in line and "URI:" in line:
                            info["aia_urls"].append(line.split("URI:")[1].strip())
                elif ext_name == "crlDistributionPoints":
                    for line in ext_value.split("\n"):
                        if "URI:" in line:
                            info["crl_urls"].append(line.split("URI:")[1].strip())
                elif "sct" in ext_name.lower() or "ct_precert" in ext_name.lower():
                    # Count SCT entries
                    info["sct_count"] = ext_value.count("SCT") or ext_value.count("Timestamp") or 1
            except Exception:
                pass

        return info
    except Exception as e:
        return {
            "index": index,
            "label": "unknown",
            "error": str(e)[:200],
            "fingerprint_sha256": "",
        }


def _analyze_cert_from_dict(cert_dict: dict, der_cert: bytes, index: int) -> Dict[str, Any]:
    """Analyze cert from stdlib cert dict (fallback when pyOpenSSL unavailable)."""
    info = {
        "index": index,
        "label": "leaf" if index == 0 else "unknown",
        "subject": str(cert_dict.get("subject", "")),
        "issuer": str(cert_dict.get("issuer", "")),
        "serial_number": str(cert_dict.get("serialNumber", "")),
        "not_before": cert_dict.get("notBefore", ""),
        "not_after": cert_dict.get("notAfter", ""),
        "days_until_expiry": None,
        "signature_algorithm": "unknown (stdlib fallback)",
        "public_key_type": "",
        "public_key_size": None,
        "key_usage": [],
        "extended_key_usage": [],
        "sans": [],
        "basic_constraints_ca": None,
        "aia_urls": [],
        "ocsp_urls": [],
        "crl_urls": [],
        "sct_count": 0,
        "fingerprint_sha256": hashlib.sha256(der_cert).hexdigest() if der_cert else "",
        "is_expired": False,
        "is_self_signed": False,
    }

    # SANs from stdlib format
    san_entries = cert_dict.get("subjectAltName", ())
    for san_type, san_value in san_entries:
        if san_type == "DNS":
            info["sans"].append(san_value)

    # Expiry
    not_after = cert_dict.get("notAfter", "")
    if not_after:
        try:
            expiry = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z")
            info["days_until_expiry"] = (expiry - datetime.utcnow()).days
            info["is_expired"] = info["days_until_expiry"] < 0
        except (ValueError, TypeError):
            pass

    return info


def _check_chain_issues(result: Dict, hostname: str, certs: List[Dict]):
    """Check for certificate chain problems."""
    issues = result["issues"]
    leaf = result.get("leaf")

    if not leaf:
        issues.append({
            "severity": "HIGH",
            "cert": "chain",
            "issue": "No leaf certificate observed"
        })
        return

    # ── Expired or near-expiry ──
    if leaf.get("is_expired"):
        issues.append({
            "severity": "CRITICAL",
            "cert": "leaf",
            "issue": f"Leaf certificate is expired (expired {abs(leaf.get('days_until_expiry', 0))} days ago)"
        })
        result["chain_valid"] = False
    elif leaf.get("days_until_expiry") is not None and leaf["days_until_expiry"] < 30:
        issues.append({
            "severity": "HIGH",
            "cert": "leaf",
            "issue": f"Leaf certificate expiring in {leaf['days_until_expiry']} days"
        })

    # ── Weak signatures in any cert ──
    for cert_info in certs:
        sig_alg = cert_info.get("signature_algorithm", "")
        cert_label = cert_info.get("label", f"cert[{cert_info.get('index', '?')}]")

        if sig_alg in WEAK_SIG_ALGORITHMS or "sha1" in sig_alg.lower():
            result["has_sha1"] = True if "sha1" in sig_alg.lower() else result.get("has_sha1", False)
            result["has_md5"] = True if "md5" in sig_alg.lower() else result.get("has_md5", False)
            issues.append({
                "severity": "HIGH" if "md5" in sig_alg.lower() else "MEDIUM",
                "cert": cert_label,
                "issue": f"Weak signature algorithm observed: {sig_alg}"
            })

    # ── Weak RSA keys ──
    for cert_info in certs:
        key_type = cert_info.get("public_key_type", "")
        key_size = cert_info.get("public_key_size")
        cert_label = cert_info.get("label", f"cert[{cert_info.get('index', '?')}]")

        if key_type == "RSA" and key_size and key_size < MIN_RSA_KEY_SIZE:
            issues.append({
                "severity": "HIGH",
                "cert": cert_label,
                "issue": f"Weak RSA key observed: {key_size}-bit (minimum recommended: {MIN_RSA_KEY_SIZE}-bit)"
            })
            result["has_weak_key"] = True
        elif key_type == "EC" and key_size and key_size < MIN_EC_KEY_SIZE:
            issues.append({
                "severity": "MEDIUM",
                "cert": cert_label,
                "issue": f"Small EC key observed: {key_size}-bit"
            })

    # ── Hostname match ──
    if leaf.get("sans"):
        hostname_lower = hostname.lower()
        matched = any(
            _hostname_matches_san(hostname_lower, san.lower())
            for san in leaf["sans"]
        )
        if not matched:
            result["hostname_match"] = False
            issues.append({
                "severity": "HIGH",
                "cert": "leaf",
                "issue": f"Hostname '{hostname}' does not match any SAN in certificate"
            })
    elif not leaf.get("error"):
        issues.append({
            "severity": "MEDIUM",
            "cert": "leaf",
            "issue": "No SANs observed in leaf certificate"
        })

    # ── Chain ordering ──
    for i in range(len(certs) - 1):
        current_issuer = certs[i].get("issuer", "")
        next_subject = certs[i + 1].get("subject", "")
        if current_issuer and next_subject and current_issuer != next_subject:
            result["chain_order_valid"] = False
            issues.append({
                "severity": "MEDIUM",
                "cert": "chain",
                "issue": f"Improper chain ordering: cert[{i}] issuer does not match cert[{i+1}] subject"
            })
            break

    # ── Missing intermediate ──
    if result["chain_length"] == 1 and not leaf.get("is_self_signed"):
        result["missing_intermediate"] = True
        issues.append({
            "severity": "MEDIUM",
            "cert": "chain",
            "issue": "Only leaf certificate observed — intermediate certificate(s) may be missing from server configuration"
        })

    # ── CA cert as leaf ──
    if leaf.get("basic_constraints_ca") is True:
        result["ca_as_leaf"] = True
        issues.append({
            "severity": "HIGH",
            "cert": "leaf",
            "issue": "CA certificate observed as leaf — possible misconfiguration"
        })

    # ── Overly long validity ──
    not_before = leaf.get("not_before", "")
    not_after = leaf.get("not_after", "")
    if not_before and not_after:
        try:
            start = datetime.strptime(not_before, "%Y-%m-%d %H:%M:%S")
            end = datetime.strptime(not_after, "%Y-%m-%d %H:%M:%S")
            validity_days = (end - start).days
            if validity_days > 398:  # Industry standard max is 398 days
                result["overly_long_validity"] = True
                issues.append({
                    "severity": "LOW",
                    "cert": "leaf",
                    "issue": f"Certificate validity period is {validity_days} days (industry max: 398 days)"
                })
        except (ValueError, TypeError):
            pass

    # ── Revocation endpoints ──
    if not leaf.get("ocsp_urls") and not leaf.get("crl_urls"):
        issues.append({
            "severity": "MEDIUM",
            "cert": "leaf",
            "issue": "No revocation endpoints (OCSP or CRL) observed — unable to verify revocation status"
        })

    # ── SCTs ──
    if leaf.get("sct_count", 0) == 0:
        issues.append({
            "severity": "LOW",
            "cert": "leaf",
            "issue": "No SCTs observed — certificate may not appear in CT logs"
        })


def _hostname_matches_san(hostname: str, san: str) -> bool:
    """Check if hostname matches a SAN entry (supports wildcard)."""
    if san.startswith("*."):
        # Wildcard: *.example.com matches foo.example.com but not foo.bar.example.com
        wildcard_base = san[2:]
        if hostname == wildcard_base:
            return True
        if hostname.endswith("." + wildcard_base) and hostname.count(".") == san.count("."):
            return True
        return False
    return hostname == san


def _x509_name_to_str(name) -> str:
    """Convert X509Name to readable string."""
    try:
        components = name.get_components()
        return ", ".join(f"{k.decode()}={v.decode()}" for k, v in components)
    except Exception:
        return str(name)


def _parse_asn1_time(asn1_time) -> Optional[str]:
    """Parse ASN.1 time bytes to readable string."""
    if not asn1_time:
        return None
    try:
        time_str = asn1_time.decode('utf-8')
        # Format: YYYYMMDDHHmmSSZ
        dt = datetime.strptime(time_str, "%Y%m%d%H%M%SZ")
        return dt.strftime("%Y-%m-%d %H:%M:%S")
    except (ValueError, AttributeError):
        return str(asn1_time)
