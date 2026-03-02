# scanner/qms_engine.py
# Quantum Migration Score — Deterministic calculation from REAL TLS data
# No LLM. No randomness. Pure math from scan findings.
#
# QMS Weights (from prompt2.txt):
#   TLS version:                    25%
#   Key exchange algorithm:         25%
#   Public key algorithm:           20%
#   Certificate rotation frequency: 15%
#   Cipher hygiene:                 15%

import logging
from typing import Dict, List, Any, Optional
from datetime import datetime, timezone

logger = logging.getLogger("cryptopulse.qms")


# ============================================================================
# QMS CALCULATION — From real TLS data
# ============================================================================

def calculate_endpoint_qms(tls_result: Dict) -> Dict[str, Any]:
    """
    Calculate QMS for a single endpoint from its REAL TLS scan data.
    Returns detailed breakdown with score per factor.
    """
    if tls_result.get("error"):
        return {
            "score": 0,
            "tier": "unknown",
            "factors": {},
            "error": tls_result["error"]
        }

    factors = {}

    # ─── Factor 1: TLS Version (25 points) ───
    tls_version = tls_result.get("tls_version", "")
    if tls_version == "TLSv1.3":
        factors["tls_version"] = {"score": 25, "max": 25, "value": tls_version, "note": "Best available"}
    elif tls_version == "TLSv1.2":
        factors["tls_version"] = {"score": 15, "max": 25, "value": tls_version, "note": "Acceptable but not quantum-agile"}
    elif tls_version == "TLSv1.1":
        factors["tls_version"] = {"score": 5, "max": 25, "value": tls_version, "note": "Deprecated (RFC 8996)"}
    elif tls_version in ("TLSv1", "TLSv1.0"):
        factors["tls_version"] = {"score": 2, "max": 25, "value": tls_version, "note": "Deprecated, critical risk"}
    else:
        factors["tls_version"] = {"score": 0, "max": 25, "value": tls_version or "Unknown", "note": "Unknown version"}

    # ─── Factor 2: Key Exchange (25 points) ───
    cipher = tls_result.get("cipher_suite", "") or ""
    cipher_upper = cipher.upper()
    tls_ver = tls_result.get("tls_version", "")

    # TLS 1.3 always uses ephemeral key exchange (ECDHE or DHE)
    if tls_ver == "TLSv1.3":
        factors["key_exchange"] = {"score": 25, "max": 25, "value": "TLS 1.3 (ephemeral)", "note": "TLS 1.3 mandates forward secrecy via ephemeral key exchange"}
    elif "X25519" in cipher_upper or "X448" in cipher_upper:
        factors["key_exchange"] = {"score": 25, "max": 25, "value": "X25519/X448", "note": "Modern ECDH, crypto-agile"}
    elif "ECDHE" in cipher_upper:
        factors["key_exchange"] = {"score": 20, "max": 25, "value": "ECDHE", "note": "Forward secrecy, good"}
    elif "DHE" in cipher_upper:
        factors["key_exchange"] = {"score": 12, "max": 25, "value": "DHE", "note": "Forward secrecy but slow migration path"}
    elif "ECDH" in cipher_upper:
        factors["key_exchange"] = {"score": 15, "max": 25, "value": "ECDH", "note": "No forward secrecy"}
    elif "RSA" in cipher_upper and "ECDHE" not in cipher_upper:
        factors["key_exchange"] = {"score": 5, "max": 25, "value": "RSA (static)", "note": "No forward secrecy, all past traffic decryptable"}
    else:
        factors["key_exchange"] = {"score": 8, "max": 25, "value": cipher or "Unknown", "note": "Unclassified key exchange"}

    # ─── Factor 3: Public Key Algorithm (20 points) ───
    key_info = tls_result.get("key_info", {})
    algo = key_info.get("algorithm", "")
    key_size = key_info.get("size", 0)

    if algo == "ECDSA":
        if key_size >= 384:
            factors["public_key"] = {"score": 20, "max": 20, "value": f"ECDSA P-{key_size}", "note": "Strong, migration-ready"}
        elif key_size >= 256:
            factors["public_key"] = {"score": 15, "max": 20, "value": f"ECDSA P-{key_size}", "note": "Good, easier to migrate"}
        else:
            factors["public_key"] = {"score": 10, "max": 20, "value": f"ECDSA {key_size}", "note": "Short key"}
    elif algo == "RSA":
        if key_size >= 4096:
            factors["public_key"] = {"score": 18, "max": 20, "value": f"RSA-{key_size}", "note": "Strong RSA, but migration needed"}
        elif key_size >= 3072:
            factors["public_key"] = {"score": 14, "max": 20, "value": f"RSA-{key_size}", "note": "112-bit security, migration needed"}
        elif key_size >= 2048:
            factors["public_key"] = {"score": 10, "max": 20, "value": f"RSA-{key_size}", "note": "Minimum acceptable, quantum-vulnerable"}
        else:
            factors["public_key"] = {"score": 3, "max": 20, "value": f"RSA-{key_size}", "note": "Below minimum, classically weak"}
    elif algo in ("Ed25519", "Ed448"):
        factors["public_key"] = {"score": 20, "max": 20, "value": algo, "note": "Modern signing, easy migration"}
    else:
        factors["public_key"] = {"score": 5, "max": 20, "value": algo or "Unknown", "note": "Unknown algorithm"}

    # ─── Factor 4: Certificate Rotation (15 points) ───
    cert = tls_result.get("certificate", {})
    validity_days = cert.get("validity_days", 365)

    if validity_days <= 90:
        factors["cert_rotation"] = {"score": 15, "max": 15, "value": f"{validity_days} days", "note": "Frequent rotation, agile"}
    elif validity_days <= 180:
        factors["cert_rotation"] = {"score": 12, "max": 15, "value": f"{validity_days} days", "note": "Moderate rotation"}
    elif validity_days <= 365:
        factors["cert_rotation"] = {"score": 8, "max": 15, "value": f"{validity_days} days", "note": "Annual rotation"}
    elif validity_days <= 730:
        factors["cert_rotation"] = {"score": 4, "max": 15, "value": f"{validity_days} days", "note": "Infrequent rotation, low agility"}
    else:
        factors["cert_rotation"] = {"score": 2, "max": 15, "value": f"{validity_days} days", "note": "Very long validity, rigid"}

    # ─── Factor 5: Cipher Hygiene (15 points) ───
    deprecated = tls_result.get("deprecated_features", [])
    deprecated_count = len(deprecated)

    if deprecated_count == 0:
        factors["cipher_hygiene"] = {"score": 15, "max": 15, "value": "Clean", "note": "No deprecated features detected"}
    elif deprecated_count == 1:
        factors["cipher_hygiene"] = {"score": 10, "max": 15, "value": f"{deprecated_count} issue", "note": ", ".join(deprecated)}
    elif deprecated_count <= 3:
        factors["cipher_hygiene"] = {"score": 5, "max": 15, "value": f"{deprecated_count} issues", "note": ", ".join(deprecated)}
    else:
        factors["cipher_hygiene"] = {"score": 2, "max": 15, "value": f"{deprecated_count} issues", "note": ", ".join(deprecated[:3]) + "..."}

    # ─── Total ───
    total = sum(f["score"] for f in factors.values())
    total = min(total, 100)

    return {
        "score": total,
        "tier": get_tier(total),
        "factors": factors
    }


def get_tier(qms: int) -> str:
    """Get migration tier from QMS score."""
    if qms >= 80:
        return "migration-ready"
    elif qms >= 60:
        return "moderate"
    elif qms >= 40:
        return "challenging"
    elif qms >= 20:
        return "at-risk"
    return "critical"


def get_tier_label(tier: str) -> str:
    """Human-readable tier label."""
    labels = {
        "migration-ready": "Migration-Ready",
        "moderate": "Migration-Possible",
        "challenging": "Migration-Challenging",
        "at-risk": "Migration-At-Risk",
        "critical": "Critical"
    }
    return labels.get(tier, "Unknown")


# ============================================================================
# AGGREGATE QMS — Bank-level and Ecosystem-level
# ============================================================================

def calculate_bank_qms(tls_results: List[Dict]) -> Dict[str, Any]:
    """
    Calculate aggregate Bank QMS from all endpoint scans.
    Weighted: API endpoints count 2x, legacy endpoints count 1.5x.
    """
    if not tls_results:
        return {"score": 0, "tier": "critical", "endpoint_count": 0, "breakdown": {}}

    weighted_scores = []
    category_scores = {"api": [], "web": [], "legacy": [], "internal": []}
    successful_scans = []

    for r in tls_results:
        if r.get("error"):
            continue
        endpoint_qms = calculate_endpoint_qms(r)
        category = r.get("category", "web")
        score = endpoint_qms["score"]

        # Weight by category — APIs and legacy matter more
        weight = 1.0
        if category == "api":
            weight = 2.0
        elif category == "legacy":
            weight = 1.5
        elif category == "internal":
            weight = 1.2

        weighted_scores.append(score * weight)
        category_scores[category].append(score)
        successful_scans.append({
            "hostname": r["hostname"],
            "score": score,
            "tier": endpoint_qms["tier"],
            "category": category,
            "factors": endpoint_qms["factors"]
        })

    if not weighted_scores:
        return {"score": 0, "tier": "critical", "endpoint_count": 0, "breakdown": {}}

    total_weight = sum(
        2.0 if s["category"] == "api" else 1.5 if s["category"] == "legacy" else 1.2 if s["category"] == "internal" else 1.0
        for s in successful_scans
    )
    bank_qms = int(sum(weighted_scores) / total_weight) if total_weight > 0 else 0
    bank_qms = min(bank_qms, 100)

    # Category averages
    breakdown = {}
    for cat, scores in category_scores.items():
        if scores:
            breakdown[cat] = {
                "average_qms": int(sum(scores) / len(scores)),
                "count": len(scores),
                "tier": get_tier(int(sum(scores) / len(scores)))
            }

    return {
        "score": bank_qms,
        "tier": get_tier(bank_qms),
        "tier_label": get_tier_label(get_tier(bank_qms)),
        "endpoint_count": len(successful_scans),
        "error_count": len(tls_results) - len(successful_scans),
        "breakdown": breakdown,
        "endpoints": successful_scans
    }


def calculate_ecosystem_qms(vendor_tls_results: Dict[str, List[Dict]]) -> Dict[str, Any]:
    """
    Calculate Ecosystem QMS from vendor TLS scan results.
    Ecosystem QMS = weighted average of all vendor QMS scores.
    Critical vendors (OTP, payment) weighted higher.
    """
    if not vendor_tls_results:
        return {"score": 0, "tier": "critical", "vendor_count": 0, "vendors": []}

    vendor_scores = []
    for vendor_domain, tls_results in vendor_tls_results.items():
        vendor_qms_data = calculate_bank_qms(tls_results)
        role = tls_results[0].get("vendor_role", "Third-party Service") if tls_results else "Unknown"

        # treat missing scores as 0 so the vendor is penalized
        vendor_qms = vendor_qms_data.get("score")
        if vendor_qms is None:
            vendor_qms = 0

        # Weight critical infrastructure vendors higher
        weight = 1.0
        role_lower = role.lower()
        if "auth" in role_lower or "otp" in role_lower:
            weight = 2.5
        elif "payment" in role_lower:
            weight = 2.0
        elif "identity" in role_lower or "kyc" in role_lower:
            weight = 1.8
        elif "cdn" in role_lower or "infra" in role_lower:
            weight = 1.3

        vendor_scores.append({
            "domain": vendor_domain,
            "qms": vendor_qms,
            "tier": vendor_qms_data.get("tier"),
            "tier_label": get_tier_label(vendor_qms_data.get("tier")),
            "role": role,
            "weight": weight,
            "endpoint_count": vendor_qms_data.get("endpoint_count"),
            "weighted_contribution": vendor_qms * weight
        })

    total_weight = sum(v["weight"] for v in vendor_scores)
    ecosystem_qms = int(sum(v["weighted_contribution"] for v in vendor_scores) / total_weight) if total_weight > 0 else 0
    ecosystem_qms = min(ecosystem_qms, 100)

    # Sort vendors by QMS (worst first)
    vendor_scores.sort(key=lambda v: v["qms"])

    return {
        "score": ecosystem_qms,
        "tier": get_tier(ecosystem_qms),
        "tier_label": get_tier_label(get_tier(ecosystem_qms)),
        "vendor_count": len(vendor_scores),
        "vendors": vendor_scores,
        "critical_vendors": [v for v in vendor_scores if v["qms"] < 30]
    }


# ============================================================================
# CONFIDENTIALITY HORIZON — When data becomes vulnerable
# ============================================================================

def calculate_confidentiality_horizon(ecosystem_qms: int) -> Dict[str, Any]:
    """
    Calculate when different data types become vulnerable.
    Based on QMS and current quantum computing timeline estimates.
    
    Conservative estimates from NIST / Federal Reserve research:
    - Cryptographically Relevant Quantum Computer (CRQC): 2030-2035
    - RSA-2048 break: ~2032 (realistic estimate)
    - Higher QMS = more resilience = later vulnerability date
    """
    # Base year for CRQC arrival
    crqc_base = 2032

    # QMS affects the margin: higher QMS = better prepared = later impact
    offset_years = max(0, (ecosystem_qms - 20) / 15)  # 0-4 year offset

    horizon = {}

    # Loan signatures — long retention (20 years), high impact
    if ecosystem_qms >= 75:
        horizon["loanSignatures"] = {"status": "SAFE", "year": None, "risk": "low"}
    else:
        year = int(crqc_base - 3 + offset_years)  # RSA sigs break early
        horizon["loanSignatures"] = {"status": "AT_RISK", "year": year, "risk": "critical" if year <= 2030 else "high"}

    # KYC documents — medium retention
    if ecosystem_qms >= 70:
        horizon["kycDocuments"] = {"status": "SAFE", "year": None, "risk": "low"}
    else:
        year = int(crqc_base - 1 + offset_years)
        horizon["kycDocuments"] = {"status": "AT_RISK", "year": year, "risk": "high"}

    # UPI transactions — ephemeral but high volume
    if ecosystem_qms >= 65:
        horizon["upiTransactions"] = {"status": "SAFE", "year": None, "risk": "low"}
    else:
        year = int(crqc_base + offset_years)
        horizon["upiTransactions"] = {"status": "AT_RISK", "year": year, "risk": "medium"}

    # Session keys — ephemeral, forward secrecy protects them
    horizon["sessionKeys"] = {"status": "SAFE", "year": None, "risk": "low"}

    # HNDL status
    has_critical = any(h["status"] == "AT_RISK" for h in horizon.values())
    hndl_status = "OPEN" if has_critical else "MONITORED"

    return {
        "horizon": horizon,
        "hndl_status": hndl_status,
        "crqc_estimate": f"{crqc_base}-{crqc_base + 3}",
        "assessment_date": datetime.now(timezone.utc).isoformat()
    }


# ============================================================================
# THREAT ACTOR ATTRIBUTION — Lightweight mapping
# ============================================================================

THREAT_ACTORS = {
    "salt_typhoon": {
        "name": "Salt Typhoon (APT)",
        "origin": "China",
        "targets": ["telecom", "authentication", "otp", "sms", "gateway"],
        "description": "Infiltrated 80+ nations via telecom infrastructure in 2024. Targets authentication and communication channels.",
        "reference": "CISA Advisory AA24-038A"
    },
    "volt_typhoon": {
        "name": "Volt Typhoon (APT)",
        "origin": "China",
        "targets": ["infrastructure", "payment", "financial", "banking"],
        "description": "Pre-positioned in critical infrastructure. Targets financial and payment systems.",
        "reference": "CISA Advisory AA23-144A"
    }
}


def get_threat_attribution(vendor_role: str, finding_type: str = "") -> List[Dict]:
    """
    Return relevant threat actor profiles for a finding.
    Based on vendor role and finding characteristics.
    """
    attributions = []
    combined = f"{vendor_role} {finding_type}".lower()

    for actor_id, actor in THREAT_ACTORS.items():
        if any(target in combined for target in actor["targets"]):
            attributions.append({
                "actor": actor["name"],
                "origin": actor["origin"],
                "relevance": "HIGH" if any(t in combined for t in actor["targets"][:2]) else "MEDIUM",
                "description": actor["description"],
                "reference": actor["reference"]
            })

    return attributions
