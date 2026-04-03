# scanner/ml_training.py
# Synthetic Training Data Generator for Quantum Risk ML Model
#
# Generates 10,000+ labeled samples using the existing QMS engine's
# deterministic rules as ground truth. Adds controlled noise for
# model robustness.
#
# Distribution target: 15% Critical, 25% High, 35% Medium, 25% Low
# PNB can retrain on real scan history after deployment.

import numpy as np
import pandas as pd
from typing import Tuple
import logging

logger = logging.getLogger("cryptopulse.ml.training")

# Feature ranges for realistic banking infrastructure
FEATURE_RANGES = {
    # Feature: (min, max, description)
    "tls_version_score":     (0.0, 1.0),   # TLSv1=0, TLSv1.3=0.85
    "key_size_normalized":   (0.3, 0.85),  # 256-bit ECC to 4096-bit RSA
    "cipher_strength":       (0.1, 1.0),   # Weak to strong AEAD
    "cert_validity_days":    (0.0, 1.0),   # 0 to 730 days normalized
    "san_count":             (0.01, 0.5),  # 1 to 50 SANs
    "sig_algo_strength":     (0.0, 1.0),   # MD5 to ML-DSA
    "header_security_score": (0.1, 1.0),   # Missing to full headers
    "misconfig_count":       (0.0, 0.8),   # 0 to 8 misconfigs
    "jwt_algo_risk":         (0.0, 1.0),   # No JWT to "none" algo
    "ike_dh_strength":       (0.0, 1.0),   # No VPN to DH-768
    "pqc_readiness":         (0.0, 1.0),   # No PQC to full PQC
    "dnssec_enabled":        (0.0, 1.0),   # Binary
}

FEATURE_NAMES = list(FEATURE_RANGES.keys())


def _compute_label(features: np.ndarray) -> int:
    """
    Compute ground-truth label using QMS-aligned deterministic rules.

    This mirrors the 6-layer QMS engine logic to create labels that
    are consistent with the existing scoring system.

    Returns: 0=Critical, 1=High, 2=Medium, 3=Low risk
    """
    # Unpack features
    tls_ver = features[0]
    key_size = features[1]
    cipher = features[2]
    cert_days = features[3]
    san_count = features[4]
    sig_algo = features[5]
    headers = features[6]
    misconfigs = features[7]
    jwt_risk = features[8]
    dh_risk = features[9]
    pqc = features[10]
    dnssec = features[11]

    # Layer 1: Protocol Security (25%) — TLS version is dominant
    l1 = tls_ver * 0.7 + key_size * 0.3

    # Layer 2: Algorithm Strength (25%) — sig algo + cipher
    l2 = sig_algo * 0.5 + cipher * 0.3 + (1.0 - jwt_risk) * 0.2

    # Layer 3: Certificate Lifecycle (20%)
    l3 = cert_days * 0.6 + (1.0 - min(san_count * 3, 1.0)) * 0.2 + sig_algo * 0.2

    # Layer 4: Cipher Hygiene (15%)
    l4 = cipher * 0.6 + (1.0 - misconfigs) * 0.4

    # Layer 5: Crypto Agility (10%) — headers + DNSSEC + PQC readiness signal
    l5 = headers * 0.3 + dnssec * 0.2 + pqc * 0.5

    # Layer 6: PQC Adoption (5%)
    l6 = pqc

    # Weighted QMS score
    qms = (l1 * 0.25 + l2 * 0.25 + l3 * 0.20 + l4 * 0.15 + l5 * 0.10 + l6 * 0.05) * 100

    # Apply VPN penalty if DH is weak
    if dh_risk > 0.7:
        qms *= 0.85
    elif dh_risk > 0.5:
        qms *= 0.92

    # Classify
    if qms < 25:
        return 0  # Critical
    elif qms < 50:
        return 1  # High
    elif qms < 75:
        return 2  # Medium
    else:
        return 3  # Low


def generate_profile(profile_type: str, rng: np.random.Generator) -> np.ndarray:
    """
    Generate a feature vector for a specific infrastructure profile.

    Profiles model realistic banking infrastructure configurations:
    - legacy: Old systems, TLS 1.0/1.1, weak crypto
    - transitioning: Mixed TLS 1.2/1.3, upgrading
    - modern: TLS 1.3, strong crypto, no PQC yet
    - pqc_ready: TLS 1.3 + hybrid/PQC deployment
    """
    features = np.zeros(12)

    if profile_type == "legacy":
        features[0] = rng.choice([0.0, 0.15, 0.55], p=[0.2, 0.3, 0.5])  # TLS 1.0/1.1/1.2
        features[1] = rng.uniform(0.3, 0.65)     # Small keys
        features[2] = rng.uniform(0.1, 0.5)      # Weak ciphers
        features[3] = rng.uniform(0.0, 0.7)      # Variable cert life
        features[4] = rng.uniform(0.01, 0.15)    # Few SANs
        features[5] = rng.uniform(0.0, 0.35)     # Weak sig algos
        features[6] = rng.uniform(0.1, 0.4)      # Poor headers
        features[7] = rng.uniform(0.2, 0.8)      # Many misconfigs
        features[8] = rng.uniform(0.5, 1.0)      # Risky JWT
        features[9] = rng.uniform(0.6, 1.0)      # Weak DH
        features[10] = 0.0                        # No PQC
        features[11] = rng.choice([0.0, 1.0], p=[0.8, 0.2])  # Rarely DNSSEC

    elif profile_type == "transitioning":
        features[0] = rng.choice([0.55, 0.85], p=[0.6, 0.4])  # TLS 1.2/1.3
        features[1] = rng.uniform(0.5, 0.75)     # Medium keys
        features[2] = rng.uniform(0.4, 0.8)      # Decent ciphers
        features[3] = rng.uniform(0.2, 0.9)      # Variable
        features[4] = rng.uniform(0.02, 0.25)    # Moderate SANs
        features[5] = rng.uniform(0.35, 0.60)    # SHA-256 era
        features[6] = rng.uniform(0.3, 0.7)      # Improving headers
        features[7] = rng.uniform(0.05, 0.4)     # Some misconfigs
        features[8] = rng.uniform(0.2, 0.8)      # Mixed JWT
        features[9] = rng.uniform(0.3, 0.7)      # Mixed DH
        features[10] = rng.uniform(0.0, 0.2)     # Minimal PQC
        features[11] = rng.choice([0.0, 1.0], p=[0.5, 0.5])

    elif profile_type == "modern":
        features[0] = rng.choice([0.55, 0.85], p=[0.2, 0.8])  # Mostly TLS 1.3
        features[1] = rng.uniform(0.6, 0.8)      # Strong keys
        features[2] = rng.uniform(0.7, 1.0)      # Strong AEAD
        features[3] = rng.uniform(0.3, 1.0)      # Good cert life
        features[4] = rng.uniform(0.01, 0.3)     # Variable SANs
        features[5] = rng.uniform(0.45, 0.65)    # SHA-256/ECDSA
        features[6] = rng.uniform(0.5, 0.9)      # Good headers
        features[7] = rng.uniform(0.0, 0.2)      # Few misconfigs
        features[8] = rng.uniform(0.0, 0.5)      # Better JWT
        features[9] = rng.uniform(0.0, 0.6)      # Better DH
        features[10] = rng.uniform(0.0, 0.4)     # Some PQC awareness
        features[11] = rng.choice([0.0, 1.0], p=[0.3, 0.7])

    elif profile_type == "pqc_ready":
        features[0] = 0.85                        # TLS 1.3 always
        features[1] = rng.uniform(0.65, 0.85)    # Strong keys
        features[2] = rng.uniform(0.8, 1.0)      # Strongest ciphers
        features[3] = rng.uniform(0.4, 1.0)      # Good cert life
        features[4] = rng.uniform(0.01, 0.2)     # Reasonable SANs
        features[5] = rng.uniform(0.6, 1.0)      # PQC sigs possible
        features[6] = rng.uniform(0.6, 1.0)      # Strong headers
        features[7] = rng.uniform(0.0, 0.1)      # Minimal misconfigs
        features[8] = rng.uniform(0.0, 0.3)      # Strong JWT
        features[9] = rng.uniform(0.0, 0.4)      # Better DH
        features[10] = rng.uniform(0.5, 1.0)     # PQC deployed
        features[11] = rng.choice([0.0, 1.0], p=[0.1, 0.9])

    return features


def generate_training_data(n_samples: int = 10000, seed: int = 42) -> Tuple[np.ndarray, np.ndarray]:
    """
    Generate synthetic training data using realistic banking infrastructure profiles.

    Distribution target: 15% Critical, 25% High, 35% Medium, 25% Low
    This is achieved by mixing profiles with controlled proportions.

    Args:
        n_samples: Total number of samples to generate
        seed: Random seed for reproducibility

    Returns:
        Tuple of (X, y) where X is (n_samples, 12) and y is (n_samples,)
    """
    rng = np.random.default_rng(seed)

    # Profile distribution to approximately match target label distribution
    profile_mix = {
        "legacy":        int(n_samples * 0.20),
        "transitioning": int(n_samples * 0.35),
        "modern":        int(n_samples * 0.30),
        "pqc_ready":     int(n_samples * 0.15),
    }

    # Adjust to exact n_samples
    remaining = n_samples - sum(profile_mix.values())
    profile_mix["transitioning"] += remaining

    X = []
    y = []

    for profile_type, count in profile_mix.items():
        for _ in range(count):
            features = generate_profile(profile_type, rng)

            # Add Gaussian noise for model robustness
            noise = rng.normal(0, 0.03, size=12)
            features = np.clip(features + noise, 0.0, 1.0)

            # Special handling for binary feature
            features[11] = 1.0 if features[11] > 0.5 else 0.0

            label = _compute_label(features)

            X.append(features)
            y.append(label)

    X = np.array(X, dtype=np.float64)
    y = np.array(y, dtype=np.int32)

    # Shuffle
    indices = rng.permutation(n_samples)
    X = X[indices]
    y = y[indices]

    logger.info(f"Generated {n_samples} training samples")
    logger.info(f"Label distribution: Critical={np.sum(y==0)}, High={np.sum(y==1)}, "
                f"Medium={np.sum(y==2)}, Low={np.sum(y==3)}")

    return X, y


def generate_training_dataframe(n_samples: int = 10000, seed: int = 42) -> pd.DataFrame:
    """Generate training data as a labeled DataFrame."""
    X, y = generate_training_data(n_samples, seed)

    df = pd.DataFrame(X, columns=FEATURE_NAMES)
    df["risk_label"] = y
    df["risk_name"] = df["risk_label"].map({
        0: "Critical", 1: "High", 2: "Medium", 3: "Low"
    })

    return df
