# scanner/cbom_generator.py
# CycloneDX 1.5 CBOM (Cryptographic Bill of Materials) generation
# From REAL TLS scan data — no simulation
# Aligned to India's Feb 2026 NQM mandate

import uuid
import hashlib
import logging
from datetime import datetime, timezone
from typing import Dict, List, Any

logger = logging.getLogger("cryptopulse.cbom")


def generate_cbom(
    scan_id: str,
    domain: str,
    bank_qms_data: Dict,
    ecosystem_qms_data: Dict,
    tls_results: List[Dict],
    vendor_data: Dict,
    confidentiality_horizon: Dict
) -> Dict[str, Any]:
    """
    Generate a CycloneDX 1.5 compliant CBOM from real scan data.
    Every component comes from an actual TLS handshake, not a template.
    """
    
    # Build cryptographic asset components from real scan data
    components = []
    vulnerabilities = []
    
    for i, tls_result in enumerate(tls_results):
        if tls_result.get("error"):
            continue
            
        hostname = tls_result["hostname"]
        
        # TLS Protocol component
        tls_version = tls_result.get("tls_version", "Unknown")
        components.append({
            "type": "cryptographic-asset",
            "bom-ref": f"crypto-tls-{i}",
            "name": f"TLS Configuration — {hostname}",
            "version": tls_version,
            "description": f"TLS protocol configuration for {hostname}",
            "cryptoProperties": {
                "assetType": "protocol",
                "algorithmProperties": {
                    "primitive": "ae",
                    "parameterSetIdentifier": tls_result.get("cipher_suite", "Unknown"),
                    "executionEnvironment": "server"
                },
                "protocolProperties": {
                    "version": tls_version,
                    "cipherSuites": [{"name": tls_result.get("cipher_suite", "")}]
                }
            }
        })
        
        # Certificate component
        cert = tls_result.get("certificate", {})
        key_info = tls_result.get("key_info", {})
        if cert:
            components.append({
                "type": "cryptographic-asset",
                "bom-ref": f"crypto-cert-{i}",
                "name": f"Certificate — {hostname}",
                "version": f"{key_info.get('algorithm', 'Unknown')}-{key_info.get('size', '?')}",
                "description": f"X.509 certificate for {hostname}",
                "cryptoProperties": {
                    "assetType": "certificate",
                    "algorithmProperties": {
                        "primitive": "pke",
                        "parameterSetIdentifier": f"{key_info.get('algorithm', '')}-{key_info.get('size', '')}",
                    },
                    "certificateProperties": {
                        "subjectName": cert.get("subject", ""),
                        "issuerName": cert.get("issuer", ""),
                        "notValidBefore": cert.get("not_valid_before", ""),
                        "notValidAfter": cert.get("not_valid_after", ""),
                        "signatureAlgorithmRef": cert.get("signature_algorithm_name", ""),
                    }
                }
            })
        
        # Key Exchange component
        cipher = tls_result.get("cipher_suite", "")
        if cipher:
            kex_type = "Unknown"
            if "ECDHE" in cipher:
                kex_type = "ECDHE"
            elif "DHE" in cipher:
                kex_type = "DHE"
            elif "RSA" in cipher:
                kex_type = "RSA"
                
            components.append({
                "type": "cryptographic-asset",
                "bom-ref": f"crypto-kex-{i}",
                "name": f"Key Exchange — {hostname}",
                "version": kex_type,
                "cryptoProperties": {
                    "assetType": "related-crypto-material",
                    "algorithmProperties": {
                        "primitive": "kex",
                        "parameterSetIdentifier": kex_type,
                    }
                }
            })
        
        # ── Quantum vulnerability mapping (NIST IR 8547) ──

        # RSA-2048 certificates — quantum-vulnerable via Shor's algorithm
        algo = key_info.get("algorithm", "")
        key_size = key_info.get("size", 0)
        if algo == "RSA" and key_size <= 2048:
            vulnerabilities.append({
                "id": f"NIST-IR8547-RSA2048-{hostname}",
                "source": {"name": "NIST IR 8547", "url": "https://csrc.nist.gov/pubs/ir/8547/final"},
                "description": f"RSA-{key_size} on {hostname}. NIST IR 8547: deprecated after 2030, "
                             f"disallowed after 2035. Vulnerable to Shor's algorithm on CRQC.",
                "affects": [{"ref": f"crypto-cert-{i}"}],
                "ratings": [{"severity": "high", "method": "other", "source": {"name": "NIST IR 8547"}}],
                "recommendation": "Migrate to ML-KEM (FIPS 203) for key exchange, ML-DSA (FIPS 204) for signatures."
            })
        elif algo == "RSA" and key_size <= 4096:
            vulnerabilities.append({
                "id": f"NIST-IR8547-RSA{key_size}-{hostname}",
                "source": {"name": "NIST IR 8547"},
                "description": f"RSA-{key_size} on {hostname}. Quantum-vulnerable via Shor's algorithm. "
                             f"Longer key only increases classical security, not quantum resistance.",
                "affects": [{"ref": f"crypto-cert-{i}"}],
                "ratings": [{"severity": "medium", "method": "other"}],
                "recommendation": "Plan migration to PQC algorithms (ML-KEM/ML-DSA)."
            })

        # ECDSA certificates — quantum-vulnerable via Shor's
        if algo == "ECDSA":
            vulnerabilities.append({
                "id": f"NIST-IR8547-ECDSA-{hostname}",
                "source": {"name": "NIST IR 8547"},
                "description": f"ECDSA P-{key_size} on {hostname}. Shor's algorithm breaks all ECC. "
                             f"No key size increase can mitigate quantum risk.",
                "affects": [{"ref": f"crypto-cert-{i}"}],
                "ratings": [{"severity": "high", "method": "other"}],
                "recommendation": "Migrate to ML-DSA (FIPS 204) or SLH-DSA (FIPS 205)."
            })

        # TLS 1.2 — migration complexity (no native hybrid PQC support)
        if tls_version == "TLSv1.2":
            vulnerabilities.append({
                "id": f"NIST-SP80052-TLS12-{hostname}",
                "source": {"name": "NIST SP 800-52 Rev 2"},
                "description": f"TLS 1.2 on {hostname}. Only TLS 1.3 supports native hybrid PQC handshake. "
                             f"Migration to TLS 1.3 required before PQC deployment.",
                "affects": [{"ref": f"crypto-tls-{i}"}],
                "ratings": [{"severity": "medium", "method": "other"}],
                "recommendation": "Upgrade to TLS 1.3 (RFC 8446). Required for hybrid PQC per NIST guidelines."
            })

        # No forward secrecy — HNDL attack vector OPEN
        cipher = tls_result.get("cipher_suite", "") or ""
        if "RSA" in cipher and "ECDHE" not in cipher and "DHE" not in cipher:
            vulnerabilities.append({
                "id": f"HNDL-NO-PFS-{hostname}",
                "source": {"name": "Mastercard PQC White Paper 2025"},
                "description": f"No forward secrecy on {hostname}. RSA key exchange without ECDHE means "
                             f"harvested TLS recordings are fully decryptable by CRQC. HNDL attack vector: OPEN.",
                "affects": [{"ref": f"crypto-kex-{i}"}],
                "ratings": [{"severity": "critical", "method": "other"}],
                "recommendation": "Enable ECDHE key exchange for all TLS sessions. "
                                "Disable static RSA key exchange immediately."
            })

        # Deprecated features (existing check)
        deprecated = tls_result.get("deprecated_features", [])
        for dep in deprecated:
            vulnerabilities.append({
                "id": f"CP-{hashlib.sha256(f'{scan_id}:{hostname}:{dep}'.encode()).hexdigest()[:16]}",
                "source": {"name": "CryptoPulse Scanner", "url": "https://cryptopulse.in"},
                "description": f"Deprecated cryptographic feature on {hostname}: {dep}",
                "affects": [{"ref": f"crypto-tls-{i}"}],
                "ratings": [{
                    "severity": "high" if "SHA-1" in dep or "RC4" in dep or "3DES" in dep else "medium",
                    "method": "other",
                    "source": {"name": "CryptoPulse QMS"}
                }],
                "recommendation": _get_recommendation(dep)
            })
    
    # Add HNDL vulnerability if applicable
    if confidentiality_horizon.get("hndl_status") == "OPEN":
        vulnerabilities.append({
            "id": f"HNDL-{scan_id}",
            "source": {"name": "CryptoPulse Scanner"},
            "description": "Harvest Now, Decrypt Later (HNDL) vulnerability — "
                         "Current encryption does not protect against future quantum decryption. "
                         "Data being transmitted today can be stored and decrypted when CRQCs arrive.",
            "ratings": [{"severity": "high", "method": "other"}],
            "recommendation": "Begin migration to hybrid PQC algorithms (ML-KEM for key exchange, "
                            "ML-DSA for signatures) as specified in NIST FIPS 203/204. "
                            "Target completion: before CRQC estimated arrival (2030-2035).",
            "references": [
                {"id": "NIST IR 8547", "source": {"name": "NIST", "url": "https://csrc.nist.gov/pubs/ir/8547/final"}},
                {"id": "Federal Reserve HNDL Paper 2025-093", "source": {"name": "Federal Reserve Board"}}
            ]
        })
    
    # Vendor components
    for vendor_domain, vendor_info in vendor_data.items():
        components.append({
            "type": "cryptographic-asset",
            "bom-ref": f"vendor-{vendor_domain.replace('.', '-')}",
            "name": f"Third-party: {vendor_domain}",
            "version": "current",
            "description": f"Vendor dependency: {vendor_info.get('role', 'Unknown')}. "
                         f"Discovered via: {vendor_info.get('discovered_via', 'CNAME chain')}",
            "cryptoProperties": {
                "assetType": "related-crypto-material",
            }
        })
    
    # Assemble full CBOM
    cbom = {
        "bomFormat": "CycloneDX",
        "specVersion": "1.5",
        "serialNumber": f"urn:uuid:{str(uuid.uuid4())}",
        "version": 1,
        "metadata": {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "tools": [{
                "vendor": "CryptoPulse",
                "name": "CryptoPulse Scanner",
                "version": "2.0",
                "hashes": []
            }],
            "component": {
                "type": "application",
                "name": domain,
                "version": "current",
                "description": f"Cryptographic inventory for {domain}"
            },
            "properties": [
                {"name": "cryptopulse:scanId", "value": scan_id},
                {"name": "cryptopulse:scanDate", "value": datetime.now(timezone.utc).isoformat()},
                {"name": "cryptopulse:bankQms", "value": str(bank_qms_data.get("score", 0))},
                {"name": "cryptopulse:ecosystemQms", "value": str(ecosystem_qms_data.get("score", 0))},
                {"name": "cryptopulse:hndlStatus", "value": confidentiality_horizon.get("hndl_status", "UNKNOWN")},
            ]
        },
        "components": components,
        "vulnerabilities": vulnerabilities,
        "compositions": [{
            "aggregate": "incomplete",
            "assemblies": [c["bom-ref"] for c in components if "bom-ref" in c]
        }],
        # CryptoPulse-specific extensions
        "extensions": {
            "cryptopulse": {
                "qms": {
                    "bank": bank_qms_data.get("score", 0),
                    "ecosystem": ecosystem_qms_data.get("score", 0),
                    "bankTier": bank_qms_data.get("tier", "unknown"),
                    "ecosystemTier": ecosystem_qms_data.get("tier", "unknown"),
                },
                "confidentialityHorizon": confidentiality_horizon,
                "vendorCount": len(vendor_data),
                "endpointCount": len([r for r in tls_results if not r.get("error")]),
                "regulatoryMapping": {
                    "nist_ir_8547": "APPLICABLE" if bank_qms_data.get("score", 0) < 80 else "COMPLIANT",
                    "india_nqm_feb_2026": "ACTION_REQUIRED" if bank_qms_data.get("score", 0) < 60 else "ON_TRACK",
                    "rbi_master_directions_2024": "PARTIAL_COMPLIANCE" if ecosystem_qms_data.get("score", 0) < 50 else "COMPLIANT",
                    "nist_sp_800_57": "AT_RISK" if bank_qms_data.get("score", 0) < 70 else "COMPLIANT"
                }
            }
        }
    }
    
    logger.info(f"[CBOM] Generated CycloneDX 1.5 CBOM: {len(components)} components, {len(vulnerabilities)} vulnerabilities")
    return cbom


def _get_recommendation(deprecated_feature: str) -> str:
    """Get specific remediation recommendation for a deprecated feature."""
    recommendations = {
        "TLS 1.0": "Upgrade to TLS 1.3. TLS 1.0 was deprecated by RFC 8996 in March 2021.",
        "TLS 1.1": "Upgrade to TLS 1.3. TLS 1.1 was deprecated by RFC 8996 in March 2021.",
        "3DES": "Remove 3DES cipher suites. Vulnerable to Sweet32 attack (CVE-2016-2183).",
        "RC4": "Remove RC4 cipher suites immediately. Prohibited by RFC 7465.",
        "SHA-1": "Replace SHA-1 signatures with SHA-256 or SHA-384. Collision attacks are practical.",
        "MD5": "Remove MD5 from cipher suites. Collision attacks are trivial.",
        "NULL": "Remove NULL cipher suites. Traffic is unencrypted.",
        "EXPORT": "Remove EXPORT cipher suites. Intentionally weakened, trivially breakable.",
        "RSA key": "Upgrade to RSA-2048 minimum, RSA-3072 or ECDSA P-384 recommended.",
    }
    
    for key, rec in recommendations.items():
        if key in deprecated_feature:
            return rec
    
    return f"Remediate deprecated feature: {deprecated_feature}. Consult NIST SP 800-52 Rev. 2."
