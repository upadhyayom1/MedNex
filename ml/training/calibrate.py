"""Validation-only probability calibration and alert-threshold selection."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence

import numpy as np
import pandas as pd
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import StratifiedKFold

from src.calibration import (
    CalibratedPredictor,
    CalibrationMethod,
    ProbabilityCalibrator,
    RiskBandConfig,
    compute_calibration_curve_data,
)
from src.config import TARGET_COLUMN
from src.model import extract_model_features


@dataclass
class CalibrationSelectionResult:
    """Outputs of validation-only calibration comparison and threshold selection."""

    selected_method: CalibrationMethod
    calibrator: ProbabilityCalibrator
    calibrated_predictor: CalibratedPredictor
    val_raw_calibration: dict[str, Any]
    val_calibrated_calibration: dict[str, Any]
    cv_comparison: dict[str, dict[str, float]]
    threshold_sweep: list[dict[str, Any]]
    selected_risk_config: RiskBandConfig


def compute_ranger_weeks(df: pd.DataFrame) -> float:
    """Estimate total Ranger-weeks covered by a DataFrame for operational alert rates."""
    if df.empty:
        return 0.0
    dt = pd.to_datetime(df["scheduled_datetime"], errors="raise")
    span_days = max(1.0, (dt.max() - dt.min()).total_seconds() / 86400.0 + 1.0)
    n_users = int(df["user_id"].nunique())
    return float(n_users * (span_days / 7.0))


def evaluate_alert_thresholds(
    df: pd.DataFrame,
    y_true: Sequence[int] | np.ndarray,
    y_prob: Sequence[float] | np.ndarray,
    *,
    thresholds: Sequence[float] = (0.35, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70),
) -> list[dict[str, Any]]:
    """Evaluate precision, recall, F1, alert rate, and false alerts per Ranger-week."""
    y_arr = np.asarray(y_true, dtype="int64")
    p_arr = np.asarray(y_prob, dtype="float64")
    ranger_weeks = max(compute_ranger_weeks(df), 1e-9)
    n_rows = len(y_arr)

    rows: list[dict[str, Any]] = []
    for thr in thresholds:
        y_pred = (p_arr >= thr).astype("int64")
        tn, fp, fn, tp = confusion_matrix(y_arr, y_pred, labels=[0, 1]).ravel()
        rows.append(
            {
                "threshold": float(thr),
                "precision": round(float(precision_score(y_arr, y_pred, zero_division=0)), 6),
                "recall": round(float(recall_score(y_arr, y_pred, zero_division=0)), 6),
                "f1": round(float(f1_score(y_arr, y_pred, zero_division=0)), 6),
                "alert_count": int(tp + fp),
                "alert_rate": round(float((tp + fp) / n_rows), 6),
                "false_positives": int(fp),
                "false_alerts_per_ranger_week": round(float(fp / ranger_weeks), 6),
                "tn": int(tn),
                "fp": int(fp),
                "fn": int(fn),
                "tp": int(tp),
            }
        )
    return rows


def select_calibration_and_thresholds(
    base_pipeline: Any,
    val_df: pd.DataFrame,
    *,
    min_brier_improvement: float = 0.0002,
    min_isotonic_samples: int = 1000,
    random_state: int = 42,
) -> CalibrationSelectionResult:
    """Compare raw vs sigmoid vs isotonic via CV inside validation, then pick thresholds.

    Test data is never accessed here.
    """
    X_val = extract_model_features(val_df)
    y_val = val_df[TARGET_COLUMN].to_numpy(dtype="int64")
    raw_val_probs = base_pipeline.predict_proba(X_val)[:, 1]

    val_raw_calibration = compute_calibration_curve_data(y_val, raw_val_probs)

    # Evaluate calibration methods using 5-fold CV within the validation set to avoid
    # overfitting isotonic steps when comparing against raw probabilities.
    methods: list[CalibrationMethod] = ["none", "sigmoid"]
    if len(y_val) >= min_isotonic_samples:
        methods.append("isotonic")

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=random_state)
    oof_preds: dict[CalibrationMethod, np.ndarray] = {
        m: np.zeros(len(y_val), dtype="float64") for m in methods
    }

    for tr_idx, te_idx in skf.split(raw_val_probs, y_val):
        for method in methods:
            if method == "isotonic" and len(tr_idx) < min_isotonic_samples:
                cal = ProbabilityCalibrator(method="none").fit(raw_val_probs[tr_idx], y_val[tr_idx])
            else:
                cal = ProbabilityCalibrator(
                    method=method,
                    min_isotonic_samples=min_isotonic_samples,
                ).fit(raw_val_probs[tr_idx], y_val[tr_idx])
            oof_preds[method][te_idx] = cal.transform(raw_val_probs[te_idx])

    cv_comparison: dict[str, dict[str, float]] = {}
    for method in methods:
        curve = compute_calibration_curve_data(y_val, oof_preds[method])
        cv_comparison[method] = {
            "brier_score": curve["brier_score"],
            "ece": curve["ece"],
            "log_loss": curve["log_loss"],
        }

    # Select raw ("none") unless a calibrator beats out-of-fold validation Brier by margin
    best_method: CalibrationMethod = "none"
    best_brier = cv_comparison["none"]["brier_score"]
    for method in methods:
        if method == "none":
            continue
        if cv_comparison[method]["brier_score"] <= best_brier - min_brier_improvement:
            best_brier = cv_comparison[method]["brier_score"]
            best_method = method

    # Fit chosen calibrator on full validation set
    final_calibrator = ProbabilityCalibrator(
        method=best_method,
        min_isotonic_samples=min_isotonic_samples,
    ).fit(raw_val_probs, y_val)
    cal_val_probs = final_calibrator.transform(raw_val_probs)
    val_calibrated_calibration = compute_calibration_curve_data(y_val, cal_val_probs)

    # Evaluate alert thresholds on calibrated validation probabilities
    threshold_sweep = evaluate_alert_thresholds(val_df, y_val, cal_val_probs)

    # Choose HIGH threshold balancing operational usefulness vs notification fatigue:
    # prefer highest F1 among thresholds achieving precision >= 0.55 and <= 3.0 false alerts/Ranger-week;
    # fall back to highest F1 overall if none meet both constraints.
    feasible = [
        row
        for row in threshold_sweep
        if row["precision"] >= 0.55 and row["false_alerts_per_ranger_week"] <= 3.0
    ]
    pool = feasible if feasible else threshold_sweep
    chosen_high_row = max(pool, key=lambda r: (r["f1"], r["precision"]))
    high_thr = float(chosen_high_row["threshold"])
    # Moderate band starts below high threshold (e.g., 0.35 if high > 0.35, else high - 0.10)
    moderate_thr = 0.35 if high_thr > 0.35 else round(max(0.20, high_thr - 0.10), 2)

    risk_config = RiskBandConfig(
        moderate_min_probability=moderate_thr,
        high_min_probability=high_thr,
    )
    calibrated_predictor = CalibratedPredictor(base_pipeline=base_pipeline, calibrator=final_calibrator)

    return CalibrationSelectionResult(
        selected_method=best_method,
        calibrator=final_calibrator,
        calibrated_predictor=calibrated_predictor,
        val_raw_calibration=val_raw_calibration,
        val_calibrated_calibration=val_calibrated_calibration,
        cv_comparison=cv_comparison,
        threshold_sweep=threshold_sweep,
        selected_risk_config=risk_config,
    )
