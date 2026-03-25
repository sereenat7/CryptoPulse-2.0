"""
Multi-dimensional risk scorer for CryptoPulse.
Separates current security risk from quantum readiness.
Uses professional "observed" / "not observed" language.
"""

import logging
from typing import Any, Dict, List, Optional, Tuple
from enum import Enum

logger = logging.getLogger("cryptopulse.risk")


class Severity(str, Enum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"
    INFO = "INFO"


class RiskCategory(str, Enum):
    CURRENT_SECURITY = "current_security"
    QUANTUM_READINESS = "quantum_readiness"
    OPERATIONAL_WEAKNESS = "operational_weakness"
    COVERAGE_CONFIDENCE = "coverage_confidence"


class RiskFinding:
    """Individual risk finding with structured metadata."""
    def __init__(self, category: RiskCategory, severity: Severity,
                 title: str, description: str, hostname: str = "",
                 remediation: str = "", source_module: str = "",
                 evidence: dict = None):
        self.category = category
        self.severity = severity
        self.title = title
        self.description = description
        self.hostname = hostname
        self.remediation = remediation
        self.source_module = source_module
        self.evidence = evidence or {}

    def to_dict(self) -> dict:
        return {
            "category": self.category.value,
            "severity": self.severity.value,
            "title": self.title,
            "description": self.description,
            "hostname": self.hostname,
            "remediation": self.remediation,
            "source_module": self.source_module,
            "evidence": self.evidence,
        }


def score_current_security(hosts: List[Dict], max_score: int = 100) -> Tuple[int, List[RiskFinding]]:
    """
    Score current security posture from TLS/cert/HTTP scan results.
    Deducts points for observed weaknesses. Uses "not observed" language
    instead of absolute claims.
    """
    findings = []
    deductions = 0
    hosts_checked = 0

    for host in hosts:
        hostname = host.get("hostname", "unknown")
        tls = host.get("raw_tls") or host.get("tls") or {}
        http_result = host.get("http") or {}
        cert_result = host.get("cert_chain") or {}
        consistency = host.get("consistency") or {}

        if tls.get("error") and not http_result:
            continue
        hosts_checked += 1

        # ── TLS version issues ──
        tls_version = tls.get("tls_version", tls.get("version", ""))
        if "1.0" in str(tls_version) or "1.1" in str(tls_version):
            findings.append(RiskFinding(
                category=RiskCategory.CURRENT_SECURITY,
                severity=Severity.HIGH,
                title=f"Deprecated TLS version observed: {tls_version}",
                description=f"{hostname} accepted TLS {tls_version} — deprecated per RFC 8996",
                hostname=hostname,
                remediation="Disable TLS 1.0 and 1.1; enforce TLS 1.2+ minimum",
                source_module="risk_scorer",
            ))
            deductions += 10

        # ── Weak cipher suites ──
        cipher = tls.get("cipher_suite", tls.get("cipher", ""))
        cipher_lower = cipher.lower() if cipher else ""

        if "rc4" in cipher_lower:
            findings.append(RiskFinding(
                category=RiskCategory.CURRENT_SECURITY,
                severity=Severity.CRITICAL,
                title="RC4 cipher observed",
                description=f"{hostname} negotiated RC4 cipher — cryptographically broken",
                hostname=hostname,
                remediation="Disable all RC4 cipher suites",
                source_module="risk_scorer",
            ))
            deductions += 20

        if "cbc" in cipher_lower and "1.2" not in str(tls_version):
            findings.append(RiskFinding(
                category=RiskCategory.CURRENT_SECURITY,
                severity=Severity.MEDIUM,
                title="CBC cipher observed with older TLS",
                description=f"{hostname} uses CBC mode cipher with {tls_version} — vulnerable to padding oracle attacks",
                hostname=hostname,
                remediation="Prefer GCM or ChaCha20-Poly1305 cipher suites",
                source_module="risk_scorer",
            ))
            deductions += 5

        if "des" in cipher_lower or "3des" in cipher_lower or "triple" in cipher_lower:
            findings.append(RiskFinding(
                category=RiskCategory.CURRENT_SECURITY,
                severity=Severity.HIGH,
                title="3DES/DES cipher observed",
                description=f"{hostname} supports DES-based cipher — weak 64-bit block size vulnerable to Sweet32",
                hostname=hostname,
                remediation="Disable all DES and 3DES cipher suites",
                source_module="risk_scorer",
            ))
            deductions += 15

        if "export" in cipher_lower or "null" in cipher_lower:
            findings.append(RiskFinding(
                category=RiskCategory.CURRENT_SECURITY,
                severity=Severity.CRITICAL,
                title="Export/NULL cipher observed",
                description=f"{hostname} supports export-grade or NULL cipher — effectively no encryption",
                hostname=hostname,
                remediation="Remove all export and NULL cipher suites immediately",
                source_module="risk_scorer",
            ))
            deductions += 25

        # ── Certificate issues ──
        key_size = tls.get("key_size") or cert_result.get("leaf", {}).get("public_key_size")
        key_algo = tls.get("key_algorithm", tls.get("key_type", ""))

        if key_algo and "RSA" in str(key_algo).upper() and key_size and key_size < 2048:
            findings.append(RiskFinding(
                category=RiskCategory.CURRENT_SECURITY,
                severity=Severity.HIGH,
                title=f"Weak RSA key observed: {key_size}-bit",
                description=f"{hostname} uses {key_size}-bit RSA key — below 2048-bit minimum",
                hostname=hostname,
                remediation="Reissue certificate with RSA 2048-bit or higher, or switch to ECDSA P-256+",
                source_module="risk_scorer",
            ))
            deductions += 15

        # Expired cert
        if cert_result.get("leaf", {}).get("is_expired"):
            findings.append(RiskFinding(
                category=RiskCategory.CURRENT_SECURITY,
                severity=Severity.CRITICAL,
                title="Expired certificate observed",
                description=f"{hostname} presents an expired certificate",
                hostname=hostname,
                remediation="Renew certificate immediately",
                source_module="risk_scorer",
            ))
            deductions += 20

        # ── HTTP security ──
        http_score = http_result.get("score", 100)
        if isinstance(http_result, dict):
            # HSTS
            hsts_found = any(
                h.get("header") == "Strict-Transport-Security"
                for h in http_result.get("headers_found", [])
            )
            if not hsts_found and http_result.get("status_code"):
                findings.append(RiskFinding(
                    category=RiskCategory.CURRENT_SECURITY,
                    severity=Severity.HIGH,
                    title="HSTS header not observed",
                    description=f"{hostname} did not return HSTS in this scan — SSL stripping risk",
                    hostname=hostname,
                    remediation="Add Strict-Transport-Security header with max-age >= 31536000",
                    source_module="risk_scorer",
                ))
                deductions += 5

            # Cookie security issues
            cookies = http_result.get("cookies", [])
            for cookie in cookies:
                if isinstance(cookie, dict) and cookie.get("likely_session"):
                    if not cookie.get("secure"):
                        findings.append(RiskFinding(
                            category=RiskCategory.CURRENT_SECURITY,
                            severity=Severity.HIGH,
                            title=f"Session cookie missing Secure flag",
                            description=f"{hostname}: cookie '{cookie.get('name', '?')}' missing Secure flag — transmitted over unencrypted connections",
                            hostname=hostname,
                            remediation="Add Secure flag to all session cookies",
                            source_module="risk_scorer",
                        ))
                        deductions += 3
                    if not cookie.get("httponly"):
                        findings.append(RiskFinding(
                            category=RiskCategory.CURRENT_SECURITY,
                            severity=Severity.HIGH,
                            title=f"Session cookie missing HttpOnly flag",
                            description=f"{hostname}: cookie '{cookie.get('name', '?')}' accessible to JavaScript (XSS risk)",
                            hostname=hostname,
                            remediation="Add HttpOnly flag to all session cookies",
                            source_module="risk_scorer",
                        ))
                        deductions += 3

        # ── Consistency issues (load balancer variance) ──
        consistency_score = consistency.get("consistency_score", 1.0) if isinstance(consistency, dict) else 1.0
        if consistency_score < 0.8:
            findings.append(RiskFinding(
                category=RiskCategory.CURRENT_SECURITY,
                severity=Severity.MEDIUM,
                title="Inconsistent TLS configuration observed",
                description=(
                    f"{hostname} showed variance across multiple handshake "
                    f"attempts (consistency: {consistency_score:.0%}) — "
                    f"possible load balancer misconfiguration"
                ),
                hostname=hostname,
                source_module="risk_scorer",
            ))
            deductions += 5

    score = max(0, max_score - deductions)
    if hosts_checked == 0:
        score = 0
        findings.append(RiskFinding(
            category=RiskCategory.CURRENT_SECURITY,
            severity=Severity.INFO,
            title="No hosts available for security assessment",
            description="Unable to assess current security — no successful TLS connections",
            source_module="risk_scorer",
        ))

    return score, findings


def score_quantum_readiness(hosts: List[Dict], max_score: int = 100) -> Tuple[int, List[RiskFinding]]:
    """
    Score quantum migration readiness.
    Evaluates crypto algorithms against post-quantum requirements.
    """
    findings = []
    deductions = 0
    hosts_checked = 0

    for host in hosts:
        hostname = host.get("hostname", "unknown")
        tls = host.get("raw_tls") or host.get("tls") or {}

        if tls.get("error"):
            continue
        hosts_checked += 1

        key_algo = str(tls.get("key_algorithm", tls.get("key_type", ""))).upper()
        key_size = tls.get("key_size", 0)
        cipher = tls.get("cipher_suite", tls.get("cipher", ""))

        # RSA key exchange — quantum vulnerable via Shor's algorithm
        if "RSA" in key_algo:
            severity = Severity.HIGH if key_size and key_size < 3072 else Severity.MEDIUM
            findings.append(RiskFinding(
                category=RiskCategory.QUANTUM_READINESS,
                severity=severity,
                title=f"RSA {key_size}-bit key — quantum vulnerable",
                description=(
                    f"{hostname} uses RSA-{key_size} — factorable by Shor's algorithm "
                    f"on a cryptographically relevant quantum computer (CRQC)"
                ),
                hostname=hostname,
                remediation="Plan migration to ML-KEM (FIPS 203) for key encapsulation",
                source_module="risk_scorer",
            ))
            deductions += 8 if severity == Severity.HIGH else 5

        # ECDSA/ECDH — quantum vulnerable
        if "EC" in key_algo or "ECDSA" in key_algo:
            findings.append(RiskFinding(
                category=RiskCategory.QUANTUM_READINESS,
                severity=Severity.MEDIUM,
                title=f"ECDSA/ECDH key — quantum vulnerable",
                description=(
                    f"{hostname} uses {key_algo} — vulnerable to Shor's algorithm. "
                    f"Stronger classical security but equally quantum-vulnerable as RSA."
                ),
                hostname=hostname,
                remediation="Plan migration to ML-DSA (FIPS 204) for signatures",
                source_module="risk_scorer",
            ))
            deductions += 5

        # Check key exchange from cipher suite
        if cipher:
            cipher_upper = cipher.upper()
            if "DHE" in cipher_upper or "ECDHE" in cipher_upper:
                # Forward secrecy is good classically but DH/ECDH still quantum-vulnerable
                deductions += 2
            elif "RSA" in cipher_upper and "DHE" not in cipher_upper:
                # Static RSA key exchange — no forward secrecy AND quantum vulnerable
                findings.append(RiskFinding(
                    category=RiskCategory.QUANTUM_READINESS,
                    severity=Severity.HIGH,
                    title="Static RSA key exchange — no forward secrecy",
                    description=(
                        f"{hostname} uses static RSA key exchange — recorded traffic "
                        f"can be decrypted if private key is later compromised or quantum-broken"
                    ),
                    hostname=hostname,
                    remediation="Enable ECDHE or DHE key exchange for forward secrecy",
                    source_module="risk_scorer",
                ))
                deductions += 10

        # HNDL window check
        hndl = host.get("hndl_status", "UNKNOWN")
        if hndl == "OPEN":
            findings.append(RiskFinding(
                category=RiskCategory.QUANTUM_READINESS,
                severity=Severity.HIGH,
                title="HNDL window is OPEN",
                description=f"{hostname}: data encrypted today can be stored and decrypted when quantum computers mature",
                hostname=hostname,
                remediation="Prioritize PQC migration for data with long confidentiality requirements",
                source_module="risk_scorer",
            ))
            deductions += 10

    score = max(0, max_score - deductions)
    if hosts_checked == 0:
        score = 0

    return score, findings


def score_operational(hosts: List[Dict], max_score: int = 100) -> Tuple[int, List[RiskFinding]]:
    """
    Score operational security posture.
    Checks for operational weaknesses: cert management, DNS, HTTP hardening.
    """
    findings = []
    deductions = 0

    for host in hosts:
        hostname = host.get("hostname", "unknown")
        http_result = host.get("http") or {}
        cert_result = host.get("cert_chain") or {}
        dns_result = host.get("dns") or {}

        # Near-expiry certificates
        leaf = cert_result.get("leaf", {})
        days = leaf.get("days_until_expiry")
        if days is not None and 0 < days < 30:
            findings.append(RiskFinding(
                category=RiskCategory.OPERATIONAL_WEAKNESS,
                severity=Severity.HIGH,
                title=f"Certificate expiring in {days} days",
                description=f"{hostname} certificate expires in {days} days — outage risk",
                hostname=hostname,
                remediation="Renew certificate and implement automated renewal (ACME/certbot)",
                source_module="risk_scorer",
            ))
            deductions += 10
        elif days is not None and 0 < days < 60:
            deductions += 3

        # Missing security headers
        if isinstance(http_result, dict):
            missing = http_result.get("headers_missing", [])
            critical_headers = {"Strict-Transport-Security", "Content-Security-Policy",
                              "X-Content-Type-Options", "X-Frame-Options"}
            missing_critical = [
                h.get("header") for h in missing
                if h.get("header") in critical_headers
            ]
            if len(missing_critical) > 1:
                deductions += 3 * len(missing_critical)

        # Inconsistent edge config (load balancer variance)
        consistency = host.get("consistency") or {}
        consistency_score = consistency.get("consistency_score", 1.0) if isinstance(consistency, dict) else 1.0
        if consistency_score < 0.8:
            findings.append(RiskFinding(
                category=RiskCategory.OPERATIONAL_WEAKNESS,
                severity=Severity.MEDIUM,
                title="Inconsistent TLS configuration observed",
                description=(
                    f"{hostname} showed variance across multiple handshake "
                    f"attempts (consistency: {consistency_score:.0%}) — "
                    f"possible load balancer misconfiguration"
                ),
                hostname=hostname,
                source_module="risk_scorer",
            ))
            deductions += 5

        # DNSSEC
        if isinstance(dns_result, dict) and not dns_result.get("dnssec_enabled") and dns_result.get("domain"):
            deductions += 3

    return max(0, max_score - deductions), findings


def score_coverage_confidence(total_discovered: int, total_scanned: int,
                               scan_failures: int = 0) -> Tuple[int, List[RiskFinding]]:
    """
    Score how much of the attack surface was actually covered.
    Honest about limitations.
    """
    findings = []

    if total_discovered == 0:
        return 0, [RiskFinding(
            category=RiskCategory.COVERAGE_CONFIDENCE,
            severity=Severity.INFO,
            title="No endpoints discovered",
            description="No endpoints were discovered during this scan",
            source_module="risk_scorer",
        )]

    coverage_ratio = total_scanned / total_discovered if total_discovered > 0 else 0
    score = round(coverage_ratio * 100)

    not_scanned = total_discovered - total_scanned
    if not_scanned > 0:
        findings.append(RiskFinding(
            category=RiskCategory.COVERAGE_CONFIDENCE,
            severity=Severity.LOW if not_scanned < 3 else Severity.MEDIUM,
            title=f"{not_scanned} endpoint(s) not scanned",
            description=(
                f"Discovered {total_discovered} endpoints but only scanned {total_scanned}. "
                f"Results are based on scanned endpoints only."
            ),
            source_module="risk_scorer",
        ))

    if scan_failures > 0:
        findings.append(RiskFinding(
            category=RiskCategory.COVERAGE_CONFIDENCE,
            severity=Severity.LOW,
            title=f"{scan_failures} scan failure(s)",
            description=f"{scan_failures} endpoint(s) could not be scanned — connection refused, timeout, or DNS failure",
            source_module="risk_scorer",
        ))
        score = max(0, score - scan_failures * 5)

    return min(100, score), findings


def compute_overall_risk(hosts: List[Dict],
                          total_discovered: int = 0,
                          total_scanned: int = 0,
                          scan_failures: int = 0) -> Dict[str, Any]:
    """
    Compute all risk dimensions and produce an overall assessment.
    Returns scores, findings, and aggregated metrics.
    """
    current_score, current_findings = score_current_security(hosts)
    quantum_score, quantum_findings = score_quantum_readiness(hosts)
    operational_score, operational_findings = score_operational(hosts)
    coverage_score, coverage_findings = score_coverage_confidence(
        total_discovered, total_scanned, scan_failures
    )

    all_findings = current_findings + quantum_findings + operational_findings + coverage_findings

    # Weighted overall
    overall = round(
        current_score * 0.35 +
        quantum_score * 0.30 +
        operational_score * 0.20 +
        coverage_score * 0.15
    )

    # Count by severity
    severity_counts = {s.value: 0 for s in Severity}
    for f in all_findings:
        severity_counts[f.severity.value] = severity_counts.get(f.severity.value, 0) + 1

    return {
        "overall_score": overall,
        "current_security": {
            "score": current_score,
            "findings": [f.to_dict() for f in current_findings],
        },
        "quantum_readiness": {
            "score": quantum_score,
            "findings": [f.to_dict() for f in quantum_findings],
        },
        "operational": {
            "score": operational_score,
            "findings": [f.to_dict() for f in operational_findings],
        },
        "coverage_confidence": {
            "score": coverage_score,
            "findings": [f.to_dict() for f in coverage_findings],
        },
        "severity_counts": severity_counts,
        "total_findings": len(all_findings),
        "all_findings": [f.to_dict() for f in all_findings],
    }
