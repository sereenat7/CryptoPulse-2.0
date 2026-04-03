#!/usr/bin/env python3
"""
scanner/train_model.py
Train the Quantum Risk XGBoost Model

Generates synthetic training data, trains an XGBoost multi-class classifier,
evaluates performance, and saves the model + scaler to models/ directory.

Usage:
    python -m scanner.train_model
    python scanner/train_model.py

Output:
    models/quantum_risk_model.joblib  — Trained XGBoost classifier
    models/feature_scaler.joblib      — StandardScaler for feature normalization
    models/training_report.json       — Training metrics and evaluation report
"""

import json
import logging
import sys
import os
from pathlib import Path

import numpy as np

# Add project root to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from scanner.ml_training import generate_training_data, FEATURE_NAMES

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("cryptopulse.train")

MODELS_DIR = Path(__file__).parent.parent / "models"


def train_model(n_samples: int = 10000, seed: int = 42):
    """Train XGBoost model and save artifacts."""

    logger.info("=" * 60)
    logger.info("CryptoPulse Quantum Risk ML Model — Training Pipeline")
    logger.info("=" * 60)

    # ── Step 1: Generate training data ──
    logger.info(f"\n[1/5] Generating {n_samples} synthetic training samples...")
    X, y = generate_training_data(n_samples, seed)

    label_dist = {
        "Critical": int(np.sum(y == 0)),
        "High": int(np.sum(y == 1)),
        "Medium": int(np.sum(y == 2)),
        "Low": int(np.sum(y == 3)),
    }
    logger.info(f"  Label distribution: {label_dist}")

    # ── Step 2: Train/test split ──
    logger.info("\n[2/5] Splitting data (80/20)...")
    from sklearn.model_selection import train_test_split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=seed, stratify=y
    )
    logger.info(f"  Train: {len(X_train)} samples, Test: {len(X_test)} samples")

    # ── Step 3: Scale features ──
    logger.info("\n[3/5] Scaling features (StandardScaler)...")
    from sklearn.preprocessing import StandardScaler
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    # ── Step 4: Train XGBoost ──
    logger.info("\n[4/5] Training XGBoost classifier...")
    from xgboost import XGBClassifier

    # Calculate class weights for imbalanced handling
    from sklearn.utils.class_weight import compute_sample_weight
    sample_weights = compute_sample_weight("balanced", y_train)

    model = XGBClassifier(
        n_estimators=200,
        max_depth=6,
        learning_rate=0.1,
        min_child_weight=3,
        subsample=0.8,
        colsample_bytree=0.8,
        gamma=0.1,
        reg_alpha=0.1,
        reg_lambda=1.0,
        objective="multi:softprob",
        num_class=4,
        eval_metric="mlogloss",
        random_state=seed,
        use_label_encoder=False,
        n_jobs=-1,
    )

    model.fit(
        X_train_scaled, y_train,
        sample_weight=sample_weights,
        eval_set=[(X_test_scaled, y_test)],
        verbose=False,
    )
    logger.info("  Training complete!")

    # ── Step 5: Evaluate ──
    logger.info("\n[5/5] Evaluating model...")
    from sklearn.metrics import (
        classification_report, confusion_matrix, accuracy_score,
        f1_score, precision_score, recall_score
    )

    y_pred = model.predict(X_test_scaled)
    accuracy = accuracy_score(y_test, y_pred)
    f1_macro = f1_score(y_test, y_pred, average="macro")
    f1_weighted = f1_score(y_test, y_pred, average="weighted")

    logger.info(f"\n  Accuracy:     {accuracy:.4f}")
    logger.info(f"  F1 (macro):   {f1_macro:.4f}")
    logger.info(f"  F1 (weighted):{f1_weighted:.4f}")

    class_names = ["Critical", "High", "Medium", "Low"]
    report = classification_report(y_test, y_pred, target_names=class_names)
    logger.info(f"\n  Classification Report:\n{report}")

    cm = confusion_matrix(y_test, y_pred)
    logger.info(f"  Confusion Matrix:\n{cm}")

    # Feature importances
    importances = model.feature_importances_
    sorted_idx = np.argsort(importances)[::-1]
    logger.info("\n  Feature Importances:")
    for idx in sorted_idx:
        logger.info(f"    {FEATURE_NAMES[idx]:30s} {importances[idx]:.4f}")

    # ── Save artifacts ──
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    import joblib
    model_path = MODELS_DIR / "quantum_risk_model.joblib"
    scaler_path = MODELS_DIR / "feature_scaler.joblib"
    report_path = MODELS_DIR / "training_report.json"

    joblib.dump(model, model_path)
    logger.info(f"\n  Model saved to: {model_path}")

    joblib.dump(scaler, scaler_path)
    logger.info(f"  Scaler saved to: {scaler_path}")

    # Save training report
    training_report = {
        "model_type": "XGBClassifier",
        "n_features": 12,
        "feature_names": FEATURE_NAMES,
        "n_training_samples": len(X_train),
        "n_test_samples": len(X_test),
        "label_distribution": label_dist,
        "metrics": {
            "accuracy": round(accuracy, 4),
            "f1_macro": round(f1_macro, 4),
            "f1_weighted": round(f1_weighted, 4),
            "per_class_f1": {
                name: round(f1_score(y_test == i, y_pred == i), 4)
                for i, name in enumerate(class_names)
            },
        },
        "feature_importances": {
            FEATURE_NAMES[i]: round(float(importances[i]), 4)
            for i in sorted_idx
        },
        "confusion_matrix": cm.tolist(),
        "hyperparameters": {
            "n_estimators": 200,
            "max_depth": 6,
            "learning_rate": 0.1,
            "min_child_weight": 3,
            "subsample": 0.8,
            "colsample_bytree": 0.8,
        },
        "pqc_label_mapping": {
            "Critical": "Non-PQC Ready",
            "High": "Non-PQC Ready",
            "Medium": "PQC Ready",
            "Low": "Fully Quantum Safe",
        },
    }

    with open(report_path, "w") as f:
        json.dump(training_report, f, indent=2)
    logger.info(f"  Report saved to: {report_path}")

    logger.info("\n" + "=" * 60)
    logger.info("Training complete! Model ready for deployment.")
    logger.info("=" * 60)

    return model, scaler, training_report


if __name__ == "__main__":
    train_model()
