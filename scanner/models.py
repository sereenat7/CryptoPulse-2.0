"""Typed result models for CryptoPulse scanner pipeline."""

from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional
from enum import Enum
from datetime import datetime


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


class TLSProbeResult(BaseModel):
    """Result of probing a single TLS version."""
    version: str  # e.g. "TLS 1.0", "TLS 1.3"
    accepted: bool = False
    rejected: bool = False
    failure_reason: Optional[str] = None
    negotiated_cipher: Optional[str] = None
    negotiated_protocol: Optional[str] = None


class CipherProbeResult(BaseModel):
    """Result of probing cipher suite support."""
    cipher_name: str
    accepted: bool = False
    category: str = ""  # "weak_rsa", "cbc", "aes_gcm", "chacha20", etc.
    key_exchange: Optional[str] = None
    key_size: Optional[int] = None


class ALPNResult(BaseModel):
    """ALPN negotiation result."""
    supported_protocols: List[str] = Field(default_factory=list)  # e.g. ["h2", "http/1.1"]
    h2_supported: bool = False
    http11_only: bool = False
    missing_alpn: bool = False
    downgrade_risk: bool = False


class SNIResult(BaseModel):
    """SNI behavior test result."""
    with_sni: Optional[Dict[str, Any]] = None  # cert info when proper SNI sent
    without_sni: Optional[Dict[str, Any]] = None  # cert info when no SNI sent
    wrong_sni: Optional[Dict[str, Any]] = None  # cert info when wrong SNI sent
    default_cert_leak: bool = False
    sni_required: bool = False
    inconsistent: bool = False


class ConsistencyResult(BaseModel):
    """Result of multiple handshake consistency checks."""
    attempts: int = 0
    consistent: bool = True
    consistency_score: float = 1.0  # 0.0-1.0
    version_variance: bool = False
    cipher_variance: bool = False
    cert_fingerprint_variance: bool = False
    details: List[Dict[str, Any]] = Field(default_factory=list)


class CertificateInfo(BaseModel):
    """Detailed certificate information."""
    subject: str = ""
    issuer: str = ""
    serial_number: str = ""
    not_before: Optional[str] = None
    not_after: Optional[str] = None
    days_until_expiry: Optional[int] = None
    signature_algorithm: str = ""
    public_key_type: str = ""
    public_key_size: Optional[int] = None
    key_usage: List[str] = Field(default_factory=list)
    extended_key_usage: List[str] = Field(default_factory=list)
    sans: List[str] = Field(default_factory=list)
    basic_constraints_ca: Optional[bool] = None
    aia_urls: List[str] = Field(default_factory=list)
    ocsp_urls: List[str] = Field(default_factory=list)
    crl_urls: List[str] = Field(default_factory=list)
    sct_count: int = 0
    fingerprint_sha256: str = ""
    is_expired: bool = False
    is_self_signed: bool = False


class CertChainResult(BaseModel):
    """Full certificate chain analysis."""
    chain_length: int = 0
    leaf: Optional[CertificateInfo] = None
    intermediates: List[CertificateInfo] = Field(default_factory=list)
    root: Optional[CertificateInfo] = None
    chain_valid: bool = True
    chain_order_valid: bool = True
    issues: List[Dict[str, str]] = Field(default_factory=list)
    # Problems detected
    has_sha1: bool = False
    has_md5: bool = False
    has_weak_key: bool = False
    has_legacy_curve: bool = False
    hostname_match: bool = True
    missing_intermediate: bool = False
    ca_as_leaf: bool = False
    overly_long_validity: bool = False


class CookieInfo(BaseModel):
    """Cookie security analysis."""
    name: str = ""
    raw: str = ""
    secure: bool = False
    httponly: bool = False
    samesite: Optional[str] = None
    likely_session: bool = False
    issues: List[Dict[str, str]] = Field(default_factory=list)


class HTTPHeadersResult(BaseModel):
    """HTTP security headers scan result."""
    hostname: str
    scan_time: Optional[str] = None
    status_code: Optional[int] = None
    headers_found: List[Dict[str, Any]] = Field(default_factory=list)
    headers_missing: List[Dict[str, Any]] = Field(default_factory=list)
    score: int = 0
    grade: str = "F"
    issues: List[Dict[str, str]] = Field(default_factory=list)
    server_banner: Optional[str] = None
    redirect_chain: List[Dict[str, Any]] = Field(default_factory=list)
    cookies: List[Dict[str, Any]] = Field(default_factory=list)
    waf_cdn: Optional[Dict[str, str]] = None
    cors_wildcard: bool = False
    error: Optional[str] = None


class DNSRecord(BaseModel):
    """DNS record."""
    name: str
    type: str  # A, AAAA, MX, NS, CNAME, TXT, CAA
    value: str
    ttl: Optional[int] = None


class DNSResult(BaseModel):
    """DNS security check result."""
    domain: str
    dnssec_enabled: bool = False
    caa_records: List[str] = Field(default_factory=list)
    caa_issue_restricted: bool = False
    records: List[DNSRecord] = Field(default_factory=list)
    issues: List[Dict[str, str]] = Field(default_factory=list)
    error: Optional[str] = None


class RiskFinding(BaseModel):
    """Individual risk finding."""
    category: RiskCategory
    severity: Severity
    title: str
    description: str
    hostname: Optional[str] = None
    remediation: Optional[str] = None
    source_module: str = ""
    evidence: Optional[Dict[str, Any]] = None


class HostScanResult(BaseModel):
    """Complete scan result for a single host/endpoint."""
    hostname: str
    port: int = 443
    ip: Optional[str] = None
    endpoint_type: str = ""  # web, api, legacy, internal, vpn

    # TLS probing results
    tls_probes: List[TLSProbeResult] = Field(default_factory=list)
    cipher_probes: List[CipherProbeResult] = Field(default_factory=list)
    alpn: Optional[ALPNResult] = None
    sni: Optional[SNIResult] = None
    consistency: Optional[ConsistencyResult] = None
    server_cipher_preference: Optional[Dict[str, Any]] = None

    # Certificate
    cert_chain: Optional[CertChainResult] = None

    # HTTP
    http: Optional[HTTPHeadersResult] = None

    # DNS
    dns: Optional[DNSResult] = None

    # WAF/CDN
    waf_cdn: Optional[Dict[str, str]] = None

    # Risk findings for this host
    findings: List[RiskFinding] = Field(default_factory=list)

    # Raw TLS result (from existing scanner)
    raw_tls: Optional[Dict[str, Any]] = None

    scan_time: Optional[str] = None
    error: Optional[str] = None


class EndpointCluster(BaseModel):
    """Group of endpoints sharing the same cert fingerprint + IP."""
    cluster_id: str = ""
    cert_fingerprint: str = ""
    ip: str = ""
    hostnames: List[str] = Field(default_factory=list)
    representative_host: Optional[str] = None
    note: str = ""


class CoverageLimitations(BaseModel):
    """Honest coverage gap statements."""
    total_discovered: int = 0
    total_scanned: int = 0
    not_scanned_count: int = 0
    limitations: List[str] = Field(default_factory=list)
    confidence_level: str = "partial"  # full, high, partial, low


class ScanSummary(BaseModel):
    """Overall scan summary with all results."""
    domain: str
    scan_id: str = ""
    scan_date: Optional[str] = None
    mode: str = "standard"  # quick, standard, deep

    # Stage timing
    stage_timings: Dict[str, float] = Field(default_factory=dict)
    total_duration_seconds: float = 0

    # Discovery
    subdomains_discovered: int = 0
    endpoints_discovered: int = 0
    endpoints_scanned: int = 0

    # Results
    hosts: List[HostScanResult] = Field(default_factory=list)
    clusters: List[EndpointCluster] = Field(default_factory=list)

    # Scores
    current_security_score: int = 0
    quantum_readiness_score: int = 0
    operational_score: int = 0
    overall_qms: int = 0

    # Aggregate findings
    all_findings: List[RiskFinding] = Field(default_factory=list)
    critical_count: int = 0
    high_count: int = 0
    medium_count: int = 0
    low_count: int = 0

    # Coverage
    coverage: Optional[CoverageLimitations] = None

    # Vendors
    vendors: List[Dict[str, Any]] = Field(default_factory=list)

    # Evidence
    raw_evidence: Dict[str, Any] = Field(default_factory=dict)
