# scanner/ml_model.py
# Quantum Risk ML Model — XGBoost with 12 features
#
# Replaces/augments the deterministic QMS scoring with a trained ML model
# that predicts quantum vulnerability risk classification.
#
# Features are extracted from real scan data (TLS, HTTP, API, VPN, DNS).
# Model outputs both a 4-class label and a continuous risk probability.
#
# SHAP explainability is built-in for bank audit/compliance requirements.
#
# Citations:
#   NIST IR 8547 — PQC transition timelines
#   NIST FIPS 203/204/205 — ML-KEM, ML-DSA, SLH-DSA
#   IETF draft-ietf-tls-hybrid-design — Hybrid TLS key exchange

import os
import math
import logging
import numpy as np
from typing import Dict, List, Any, Optional, Tuple
from pathlib import Path

logger = logging.getLogger("cryptopulse.ml")

# Model file paths
MODELS_DIR = Path(__file__).parent.parent / "models"
MODEL_PATH = MODELS_DIR / "quantum_risk_model.joblib"
SCALER_PATH = MODELS_DIR / "feature_scaler.joblib"

# ============================================================================
# FEATURE DEFINITIONS — 12 features extracted from scan data
# ============================================================================

FEATURE_NAMES = [
    "tls_version_score",       # F1:  TLS protocol version (0.0-1.0)
    "key_size_normalized",     # F2:  Public key size, log-normalized
    "cipher_strength",         # F3:  Cipher suite strength score (0-1)
    "cert_validity_days",      # F4:  Days until cert expiry, normalized
    "san_count",               # F5:  Subject Alternative Names count
    "sig_algo_strength",       # F6:  Signature algorithm strength (0-1)
    "header_security_score",   # F7:  HTTP security headers composite (0-1)
    "misconfig_count",         # F8:  Exposed misconfigurations, normalized
    "jwt_algo_risk",           # F9:  JWT algorithm quantum risk (0-1)
    "ike_dh_strength",         # F10: IKE/DH group quantum resistance (0-1)
    "pqc_readiness",           # F11: PQC adoption signal (0-1)
    "dnssec_enabled",          # F12: DNSSEC validation (0 or 1)
]

# Risk classification labels (aligned to PQC labeling rubric)
RISK_LABELS = {
    0: "Critical",      # QMS 0-25:  Non-PQC Ready, immediate action required
    1: "High",          # QMS 25-50: Non-PQC Ready, migration planning needed
    2: "Medium",        # QMS 50-75: PQC Ready, partial protections in place
    3: "Low",           # QMS 75-100: Fully Quantum Safe, PQC deployed
}

# PQC label mapping (from risk classification)
PQC_LABELS = {
    0: "Non-PQC Ready",
    1: "Non-PQC Ready",
    2: "PQC Ready",
    3: "Fully Quantum Safe",
}

# ============================================================================
# TLS VERSION SCORING
# ============================================================================

TLS_VERSION_SCORES = {
    "TLSv1":   0.0,    # Deprecated, quantum-trivial
    "TLSv1.0": 0.0,
    "TLSv1.1": 0.15,   # Deprecated since RFC 8996
    "TLSv1.2": 0.55,   # Still common, lacks PQC key exchange by design
    "TLSv1.3": 0.85,   # Required for PQC/hybrid NamedGroups
    "SSLv3":   0.0,    # Ancient, broken
    "SSLv2":   0.0,    # Ancient, broken
}

# ============================================================================
# SIGNATURE ALGORITHM STRENGTH MAPPING
# ============================================================================

SIG_ALGO_STRENGTH = {
    # Quantum-vulnerable families (all classical PKC)
    "md2WithRSAEncryption":    0.0,
    "md5WithRSAEncryption":    0.05,
    "sha1WithRSAEncryption":   0.20,
    "sha224WithRSAEncryption": 0.30,
    "sha256WithRSAEncryption": 0.45,
    "sha384WithRSAEncryption": 0.50,
    "sha512WithRSAEncryption": 0.55,
    "ecdsa-with-SHA256":       0.50,
    "ecdsa-with-SHA384":       0.55,
    "ecdsa-with-SHA512":       0.60,
    "Ed25519":                 0.60,
    "Ed448":                   0.65,
    # PQC signature families (NIST FIPS 204/205/206)
    "ML-DSA-44":               0.90,
    "ML-DSA-65":               0.95,
    "ML-DSA-87":               1.00,
    "SLH-DSA-SHA2-128s":       0.90,
    "SLH-DSA-SHA2-128f":       0.90,
    "SLH-DSA-SHA2-192s":       0.95,
    "SLH-DSA-SHA2-256s":       1.00,
    "FN-DSA-512":              0.90,
    "FN-DSA-1024":             0.95,
}

# ============================================================================
# JWT ALGORITHM RISK MAPPING
# ============================================================================

JWT_ALGO_RISK = {
    # Higher = more quantum-vulnerable
    "none":   1.0,     # No signature at all — critical
    "HS256":  0.30,    # Symmetric — not quantum-vulnerable but weak practice
    "HS384":  0.25,
    "HS512":  0.20,
    "RS256":  0.80,    # RSA — Shor's algorithm breaks this
    "RS384":  0.80,
    "RS512":  0.80,
    "PS256":  0.75,    # RSA-PSS — same vulnerability
    "PS384":  0.75,
    "PS512":  0.75,
    "ES256":  0.70,    # ECDSA — Shor's breaks ECC
    "ES384":  0.70,
    "ES512":  0.70,
    "EdDSA":  0.65,    # Ed25519/Ed448 — still Shor-vulnerable
    # PQC JWT algorithms (future)
    "ML-DSA": 0.05,
    "SLH-DSA": 0.05,
}

# ============================================================================
# FEATURE EXTRACTION — From real scan data
# ============================================================================

def extract_features(scan_data: Dict[str, Any]) -> np.ndarray:
    """
    Extract 12 ML features from scan results.

    Args:
        scan_data: Complete scan results dict containing tls_results,
                   http_security, api_results, vpn_results, dns_results, qms.

    Returns:
        numpy array of shape (12,) with normalized feature values.
    """
    features = np.zeros(12, dtype=np.float64)

    # ── F1: TLS Version Score ──
    tls_results = scan_data.get("tls_results") or scan_data.get("endpoints") or []
    if isinstance(tls_results, list) and len(tls_results) > 0:
        tls_versions = []
        for ep in tls_results:
            ver = ep.get("tls_version") or ep.get("protocol_version", "")
            score = TLS_VERSION_SCORES.get(ver, 0.3)
            tls_versions.append(score)
        features[0] = np.mean(tls_versions) if tls_versions else 0.3
    else:
        features[0] = 0.3  # Unknown defaults to moderate risk

    # ── F2: Key Size Normalized ──
    # log2(key_size) / 16 — maps 256-bit to 0.5, 2048-bit to 0.69, 4096-bit to 0.75
    key_sizes = []
    for ep in (tls_results if isinstance(tls_results, list) else []):
        key_info = ep.get("key_info") or {}
        cert = ep.get("certificate") or {}
        size = key_info.get("size") or cert.get("key_size") or 0
        if size > 0:
            key_sizes.append(size)
    if key_sizes:
        avg_key = np.mean(key_sizes)
        features[1] = min(math.log2(max(avg_key, 1)) / 16.0, 1.0)
    else:
        features[1] = 0.5  # Default moderate

    # ── F3: Cipher Strength Score ──
    # From QMS engine Layer 4 or computed from cipher suite names
    qms_data = scan_data.get("qms") or scan_data.get("qms_score") or {}
    if isinstance(qms_data, dict):
        layers = qms_data.get("layers") or qms_data.get("layer_scores") or {}
        cipher_layer = layers.get("cipher_hygiene") or layers.get("layer_4") or {}
        if isinstance(cipher_layer, dict):
            features[2] = cipher_layer.get("score", 50) / 100.0
        elif isinstance(cipher_layer, (int, float)):
            features[2] = float(cipher_layer) / 100.0
        else:
            features[2] = _compute_cipher_strength(tls_results)
    else:
        features[2] = _compute_cipher_strength(tls_results)

    # ── F4: Certificate Validity Days (normalized / 730) ──
    validity_days = []
    for ep in (tls_results if isinstance(tls_results, list) else []):
        cert = ep.get("certificate") or {}
        days = cert.get("days_remaining") or cert.get("validity_days")
        if days is not None:
            validity_days.append(max(float(days), 0))
    if validity_days:
        features[3] = min(np.mean(validity_days) / 730.0, 1.0)
    else:
        features[3] = 0.5

    # ── F5: SAN Count (normalized / 100) ──
    san_counts = []
    for ep in (tls_results if isinstance(tls_results, list) else []):
        cert = ep.get("certificate") or {}
        sans = cert.get("san") or cert.get("subject_alternative_names") or []
        san_counts.append(len(sans) if isinstance(sans, list) else 0)
    if san_counts:
        features[4] = min(np.mean(san_counts) / 100.0, 1.0)
    else:
        features[4] = 0.01

    # ── F6: Signature Algorithm Strength ──
    sig_scores = []
    for ep in (tls_results if isinstance(tls_results, list) else []):
        cert = ep.get("certificate") or {}
        sig_algo = cert.get("signature_algorithm") or cert.get("sig_algorithm", "")
        score = SIG_ALGO_STRENGTH.get(sig_algo, None)
        if score is None:
            # Fuzzy match
            sig_lower = sig_algo.lower()
            if "sha256" in sig_lower and "rsa" in sig_lower:
                score = 0.45
            elif "sha384" in sig_lower:
                score = 0.55
            elif "ecdsa" in sig_lower:
                score = 0.50
            elif "ed25519" in sig_lower:
                score = 0.60
            elif "ml-dsa" in sig_lower or "dilithium" in sig_lower:
                score = 0.95
            else:
                score = 0.35  # Unknown = moderate risk

        sig_scores.append(score)
    features[5] = np.mean(sig_scores) if sig_scores else 0.35

    # ── F7: HTTP Security Header Score (0-1) ──
    http_sec = scan_data.get("http_security") or scan_data.get("header_results") or {}
    if isinstance(http_sec, dict):
        header_score = http_sec.get("score") or http_sec.get("header_score", 50)
        features[6] = float(header_score) / 100.0
    elif isinstance(http_sec, list) and len(http_sec) > 0:
        scores = [h.get("score", 50) for h in http_sec if isinstance(h, dict)]
        features[6] = np.mean(scores) / 100.0 if scores else 0.5
    else:
        features[6] = 0.5

    # ── F8: Misconfiguration Count (normalized / 10) ──
    if isinstance(http_sec, dict):
        misconfigs = http_sec.get("misconfigurations") or http_sec.get("exposed_paths") or []
        misconfig_count = len(misconfigs) if isinstance(misconfigs, list) else 0
        features[7] = min(misconfig_count / 10.0, 1.0)
    else:
        features[7] = 0.0

    # ── F9: JWT Algorithm Risk ──
    api_results = scan_data.get("api_results") or scan_data.get("api_security") or {}
    if isinstance(api_results, dict):
        jwt_alg = api_results.get("jwt_algorithm") or api_results.get("jwt_alg", "")
        jwt_algs = api_results.get("jwt_algorithms") or []

        if jwt_alg:
            features[8] = JWT_ALGO_RISK.get(jwt_alg, 0.5)
        elif jwt_algs and isinstance(jwt_algs, list):
            risks = [JWT_ALGO_RISK.get(a, 0.5) for a in jwt_algs]
            features[8] = max(risks)  # Worst-case risk
        else:
            features[8] = 0.0  # No JWT detected = no JWT risk
    elif isinstance(api_results, list):
        jwt_risks = []
        for api in api_results:
            if isinstance(api, dict):
                alg = api.get("jwt_algorithm", "")
                if alg:
                    jwt_risks.append(JWT_ALGO_RISK.get(alg, 0.5))
        features[8] = max(jwt_risks) if jwt_risks else 0.0
    else:
        features[8] = 0.0

    # ── F10: IKE/DH Group Strength ──
    # Maps DH group quantum risk to 0-1 (1 = most vulnerable)
    vpn_results = scan_data.get("vpn_results") or scan_data.get("vpn_endpoints") or {}
    if isinstance(vpn_results, dict):
        dh_group = vpn_results.get("dh_group")
        if dh_group:
            features[9] = _dh_group_to_risk(dh_group)
        else:
            features[9] = 0.0  # No VPN = no VPN risk
    elif isinstance(vpn_results, list):
        dh_risks = []
        for vpn in vpn_results:
            if isinstance(vpn, dict):
                dh = vpn.get("dh_group") or vpn.get("ike_dh_group")
                if dh:
                    dh_risks.append(_dh_group_to_risk(dh))
        features[9] = max(dh_risks) if dh_risks else 0.0
    else:
        features[9] = 0.0

    # ── F11: PQC Readiness Signal ──
    # From QMS Layer 6 or direct PQC detection
    if isinstance(qms_data, dict):
        layers = qms_data.get("layers") or qms_data.get("layer_scores") or {}
        pqc_layer = layers.get("pqc_adoption") or layers.get("layer_6") or {}
        if isinstance(pqc_layer, dict):
            features[10] = pqc_layer.get("score", 0) / 100.0
        elif isinstance(pqc_layer, (int, float)):
            features[10] = float(pqc_layer) / 100.0
        else:
            features[10] = _detect_pqc_signals(scan_data)
    else:
        features[10] = _detect_pqc_signals(scan_data)

    # ── F12: DNSSEC Enabled ──
    dns_results = scan_data.get("dns_results") or scan_data.get("dnssec") or {}
    if isinstance(dns_results, dict):
        dnssec = dns_results.get("dnssec_enabled") or dns_results.get("dnssec_valid", False)
        features[11] = 1.0 if dnssec else 0.0
    elif isinstance(http_sec, dict):
        # DNSSEC sometimes reported in HTTP security results
        dnssec = http_sec.get("dnssec_enabled") or http_sec.get("dnssec", False)
        features[11] = 1.0 if dnssec else 0.0
    else:
        features[11] = 0.0

    return features


# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

def _compute_cipher_strength(tls_results: Any) -> float:
    """Compute cipher strength from TLS scan results."""
    if not isinstance(tls_results, list):
        return 0.5

    STRONG_CIPHERS = {"AES_256_GCM", "CHACHA20_POLY1305", "AES_128_GCM"}
    WEAK_CIPHERS = {"RC4", "DES", "3DES", "NULL", "EXPORT", "MD5"}

    scores = []
    for ep in tls_results:
        cipher = ep.get("cipher_suite", "") or ""
        cipher_upper = cipher.upper()

        if any(w in cipher_upper for w in WEAK_CIPHERS):
            scores.append(0.1)
        elif any(s in cipher_upper for s in STRONG_CIPHERS):
            scores.append(0.9)
        else:
            scores.append(0.5)

    return np.mean(scores) if scores else 0.5


def _dh_group_to_risk(dh_group: Any) -> float:
    """Convert DH group number to quantum risk score (0-1, 1=most vulnerable)."""
    try:
        group_num = int(dh_group)
    except (TypeError, ValueError):
        return 0.5

    # Maps from DH_GROUP_QUANTUM_RISK in vpn_scanner.py
    risk_map = {
        1:  1.0,    # DH-768 — broken
        2:  0.95,   # DH-1024 — classically weak
        5:  0.85,   # DH-1536 — below NIST minimum
        14: 0.70,   # DH-2048 — classically OK, quantum-vulnerable
        15: 0.65,   # DH-3072 — classically strong, quantum-vulnerable
        16: 0.60,   # DH-4096 — same
        19: 0.60,   # ECP-256 — quantum-vulnerable
        20: 0.55,   # ECP-384 — quantum-vulnerable
        21: 0.50,   # ECP-521 — quantum-vulnerable
        31: 0.55,   # Curve25519 — quantum-vulnerable
    }

    return risk_map.get(group_num, 0.5)


def _detect_pqc_signals(scan_data: Dict) -> float:
    """Detect PQC adoption signals from scan data."""
    signals = 0.0

    # Check for PQC NamedGroups in TLS
    tls_results = scan_data.get("tls_results") or scan_data.get("endpoints") or []
    pqc_groups = {"X25519MLKEM768", "SecP256r1MLKEM768", "SecP384r1MLKEM1024",
                  "ML-KEM-512", "ML-KEM-768", "ML-KEM-1024",
                  "x25519_kyber768", "kyber768", "kyber1024"}

    for ep in (tls_results if isinstance(tls_results, list) else []):
        # Check key exchange / named group
        kex = ep.get("key_exchange") or ep.get("named_group") or ""
        if any(pqc in kex for pqc in pqc_groups):
            signals += 0.5

        # Check cipher suite for PQC indicators
        cipher = ep.get("cipher_suite", "")
        if "MLKEM" in cipher.upper() or "KYBER" in cipher.upper():
            signals += 0.3

        # Check certificate for PQC signatures
        cert = ep.get("certificate") or {}
        sig = cert.get("signature_algorithm", "")
        if any(pqc in sig.upper() for pqc in ["ML-DSA", "DILITHIUM", "SLH-DSA", "SPHINCS", "FN-DSA", "FALCON"]):
            signals += 0.2

    return min(signals, 1.0)


# ============================================================================
# ML MODEL — XGBoost Classifier + SHAP Explainability
# ============================================================================

class QuantumRiskMLModel:
    """
    XGBoost-based quantum vulnerability risk classifier.

    Predicts 4-class risk (Critical/High/Medium/Low) from 12 scan features.
    Provides SHAP feature importances for audit/compliance explainability.

    PQC Label Mapping:
        Critical/High → Non-PQC Ready
        Medium        → PQC Ready
        Low           → Fully Quantum Safe
    """

    def __init__(self):
        self.model = None
        self.scaler = None
        self.is_loaded = False
        self._shap_explainer = None

    def load(self, model_path: str = None, scaler_path: str = None) -> bool:
        """Load trained model and scaler from disk."""
        model_path = Path(model_path or MODEL_PATH)
        scaler_path = Path(scaler_path or SCALER_PATH)

        try:
            import joblib

            if not model_path.exists():
                logger.warning(f"Model file not found: {model_path}")
                return False
            if not scaler_path.exists():
                logger.warning(f"Scaler file not found: {scaler_path}")
                return False

            self.model = joblib.load(model_path)
            self.scaler = joblib.load(scaler_path)
            self.is_loaded = True
            logger.info(f"ML model loaded from {model_path}")
            return True

        except Exception as e:
            logger.error(f"Failed to load ML model: {e}")
            self.is_loaded = False
            return False

    def predict(self, scan_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Predict quantum risk from scan data.

        Returns:
            Dict with risk_class, risk_label, pqc_label, confidence,
            risk_probabilities, features, and feature_importances.
        """
        # Extract features
        features = extract_features(scan_data)
        feature_dict = {name: float(val) for name, val in zip(FEATURE_NAMES, features)}

        if not self.is_loaded:
            # Fallback to deterministic scoring if model not loaded
            return self._deterministic_fallback(features, feature_dict)

        try:
            # Scale features
            features_scaled = self.scaler.transform(features.reshape(1, -1))

            # Predict class
            prediction = int(self.model.predict(features_scaled)[0])

            # Get probabilities
            probabilities = self.model.predict_proba(features_scaled)[0]
            prob_dict = {RISK_LABELS[i]: float(p) for i, p in enumerate(probabilities)}

            # Confidence = max probability
            confidence = float(np.max(probabilities))

            # SHAP feature importances
            importances = self._get_feature_importances(features_scaled)

            return {
                "risk_class": prediction,
                "risk_label": RISK_LABELS[prediction],
                "pqc_label": PQC_LABELS[prediction],
                "confidence": round(confidence, 4),
                "risk_probabilities": {k: round(v, 4) for k, v in prob_dict.items()},
                "risk_score": round(self._compute_continuous_score(probabilities), 2),
                "features": feature_dict,
                "feature_importances": importances,
                "model_version": "xgboost-v1.0",
                "explanation": self._generate_explanation(prediction, importances, feature_dict),
            }

        except Exception as e:
            logger.error(f"ML prediction failed: {e}")
            return self._deterministic_fallback(features, feature_dict)

    def _compute_continuous_score(self, probabilities: np.ndarray) -> float:
        """
        Compute a continuous risk score (0-100) from class probabilities.
        0 = Critical risk, 100 = Fully Quantum Safe.
        """
        # Weighted sum: Critical=12.5, High=37.5, Medium=62.5, Low=87.5
        class_centers = np.array([12.5, 37.5, 62.5, 87.5])
        return float(np.dot(probabilities, class_centers))

    def _get_feature_importances(self, features_scaled: np.ndarray) -> Dict[str, float]:
        """Get SHAP-based feature importances for this prediction."""
        try:
            import shap

            if self._shap_explainer is None:
                self._shap_explainer = shap.TreeExplainer(self.model)

            shap_values = self._shap_explainer.shap_values(features_scaled)

            # For multi-class, average absolute SHAP across classes
            if isinstance(shap_values, list):
                avg_shap = np.mean([np.abs(sv) for sv in shap_values], axis=0)[0]
            else:
                avg_shap = np.abs(shap_values[0])

            # Normalize to sum to 1
            total = avg_shap.sum()
            if total > 0:
                avg_shap = avg_shap / total

            return {name: round(float(val), 4) for name, val in zip(FEATURE_NAMES, avg_shap)}

        except ImportError:
            logger.info("SHAP not available, using built-in feature importance")
            return self._builtin_importances()
        except Exception as e:
            logger.warning(f"SHAP computation failed: {e}")
            return self._builtin_importances()

    def _builtin_importances(self) -> Dict[str, float]:
        """Fallback to XGBoost built-in feature importances."""
        try:
            importances = self.model.feature_importances_
            total = importances.sum()
            if total > 0:
                importances = importances / total
            return {name: round(float(val), 4) for name, val in zip(FEATURE_NAMES, importances)}
        except Exception:
            return {name: round(1.0 / len(FEATURE_NAMES), 4) for name in FEATURE_NAMES}

    def _deterministic_fallback(self, features: np.ndarray, feature_dict: Dict) -> Dict[str, Any]:
        """
        Fallback scoring when ML model is not loaded.
        Uses weighted feature combination similar to QMS engine.
        """
        # Feature weights (aligned to QMS layer importance)
        weights = np.array([
            0.15,  # tls_version_score
            0.10,  # key_size_normalized
            0.12,  # cipher_strength
            0.08,  # cert_validity_days
            0.03,  # san_count
            0.12,  # sig_algo_strength
            0.10,  # header_security_score
            0.05,  # misconfig_count (inverted)
            0.08,  # jwt_algo_risk (inverted)
            0.07,  # ike_dh_strength (inverted)
            0.08,  # pqc_readiness
            0.02,  # dnssec_enabled
        ])

        # Invert risk features (higher = worse for these)
        adjusted = features.copy()
        adjusted[7] = 1.0 - adjusted[7]   # misconfig: fewer is better
        adjusted[8] = 1.0 - adjusted[8]   # jwt risk: lower is better
        adjusted[9] = 1.0 - adjusted[9]   # dh risk: lower is better

        # Weighted score (0-100)
        score = float(np.dot(adjusted, weights)) * 100
        score = max(0, min(100, score))

        # Classify
        if score < 25:
            risk_class = 0
        elif score < 50:
            risk_class = 1
        elif score < 75:
            risk_class = 2
        else:
            risk_class = 3

        return {
            "risk_class": risk_class,
            "risk_label": RISK_LABELS[risk_class],
            "pqc_label": PQC_LABELS[risk_class],
            "confidence": 0.70,  # Lower confidence for deterministic fallback
            "risk_probabilities": {
                RISK_LABELS[i]: round(0.7 if i == risk_class else 0.1, 4)
                for i in range(4)
            },
            "risk_score": round(score, 2),
            "features": feature_dict,
            "feature_importances": {name: round(float(w), 4) for name, w in zip(FEATURE_NAMES, weights)},
            "model_version": "deterministic-fallback-v1.0",
            "explanation": self._generate_explanation(risk_class,
                {name: round(float(w), 4) for name, w in zip(FEATURE_NAMES, weights)}, feature_dict),
        }

    def _generate_explanation(self, risk_class: int, importances: Dict, features: Dict) -> Dict[str, Any]:
        """Generate human-readable explanation of the ML prediction."""
        # Sort features by importance
        sorted_features = sorted(importances.items(), key=lambda x: x[1], reverse=True)
        top_3 = sorted_features[:3]

        # Generate risk factors
        risk_factors = []

        if features.get("tls_version_score", 1) < 0.6:
            risk_factors.append("TLS version below 1.3 — lacks PQC key exchange support")
        if features.get("sig_algo_strength", 1) < 0.5:
            risk_factors.append("Certificate uses quantum-vulnerable signature algorithm")
        if features.get("jwt_algo_risk", 0) > 0.6:
            risk_factors.append("JWT uses quantum-vulnerable signing algorithm (RSA/ECDSA)")
        if features.get("pqc_readiness", 1) < 0.1:
            risk_factors.append("No PQC/hybrid key exchange detected")
        if features.get("cipher_strength", 1) < 0.5:
            risk_factors.append("Weak cipher suites in use")
        if features.get("ike_dh_strength", 0) > 0.6:
            risk_factors.append("VPN uses quantum-vulnerable DH key exchange")
        if features.get("header_security_score", 1) < 0.4:
            risk_factors.append("Insufficient HTTP security headers")

        # Generate recommendations based on PQC label
        pqc_label = PQC_LABELS[risk_class]
        if pqc_label == "Non-PQC Ready":
            recommendations = [
                "Upgrade to TLS 1.3 to enable PQC/hybrid key exchange",
                "Plan migration to ML-KEM (FIPS 203) for key establishment",
                "Evaluate hybrid groups (X25519MLKEM768) for HNDL protection",
                "Begin certificate signature migration planning (ML-DSA/SLH-DSA)",
                "Review NIST IR 8547 transition timelines for your asset class",
            ]
        elif pqc_label == "PQC Ready":
            recommendations = [
                "Complete deployment of hybrid key exchange (X25519MLKEM768)",
                "Validate PQC handshake completion (not just advertisement)",
                "Plan certificate signature migration to ML-DSA (FIPS 204)",
                "Monitor IETF hybrid TLS draft for codepoint changes",
            ]
        else:  # Fully Quantum Safe
            recommendations = [
                "Maintain current PQC deployment and monitor for algorithm updates",
                "Consider HQC as backup KEM for algorithmic diversity",
                "Track FN-DSA (FIPS 206) for signature diversification",
                "Continue regular scanning to detect configuration drift",
            ]

        return {
            "summary": f"Asset classified as {pqc_label} ({RISK_LABELS[risk_class]} risk)",
            "top_contributing_features": [
                {"feature": name, "importance": round(imp, 4), "value": round(features.get(name, 0), 4)}
                for name, imp in top_3
            ],
            "risk_factors": risk_factors[:5],
            "recommendations": recommendations,
            "nist_alignment": {
                "ir_8547": "PQC transition timeline reference",
                "fips_203": "ML-KEM for key establishment",
                "fips_204": "ML-DSA for digital signatures",
                "fips_205": "SLH-DSA for stateless hash-based signatures",
            },
        }


# ============================================================================
# SINGLETON INSTANCE
# ============================================================================

_model_instance: Optional[QuantumRiskMLModel] = None


def get_model() -> QuantumRiskMLModel:
    """Get or create the singleton ML model instance."""
    global _model_instance
    if _model_instance is None:
        _model_instance = QuantumRiskMLModel()
        _model_instance.load()
    return _model_instance


def predict_risk(scan_data: Dict[str, Any]) -> Dict[str, Any]:
    """Convenience function: extract features and predict risk."""
    model = get_model()
    return model.predict(scan_data)
