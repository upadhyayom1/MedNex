"""Tests for probability calibration, threshold evaluation, and risk-band mapping."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from src.calibration import (
    CalibratedPredictor,
    ProbabilityCalibrator,
    RiskBandConfig,
    RiskBandMapper,
    compute_calibration_curve_data,
)
from training.calibrate import (
    compute_ranger_weeks,
    evaluate_alert_thresholds,
    select_calibration_and_thresholds,
)
from training.train import ModelTrainingConfig
from src.model import build_logistic_regression_pipeline, extract_model_features


def _make_validation_df(n_rows: int = 120, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    start = pd.Timestamp("2026-02-01 08:00:00")
    for i in range(n_rows):
        dt = start + pd.Timedelta(hours=12 * i)
        adh = float(rng.uniform(0.1, 0.95))
        p_miss = float(np.clip(1.0 - adh, 0.05, 0.95))
        rows.append(
            {
                "user_id": f"U{i % 10:03d}",
                "medication_id": "M01",
                "scheduled_datetime": dt.strftime("%Y-%m-%d %H:%M:%S"),
                "scheduled_time": dt.strftime("%H:%M:%S"),
                "time_of_day": "morning" if dt.hour < 12 else "evening",
                "day_of_week": dt.day_name(),
                "day_index": (i // 2) + 1,
                "dose_frequency": "Twice daily",
                "previous_adherence": adh,
                "missed_doses_last_7d": int(round((1.0 - adh) * 5)),
                "missed_doses_last_30d": int(round((1.0 - adh) * 15)),
                "snoozes_last_7d": int(rng.integers(0, 6)),
                "previous_dose_delay_avg": float(rng.uniform(5.0, 50.0)),
                "time_since_last_dose": 12.0,
                "reminder_response_rate": float(np.clip(adh + 0.05, 0.0, 1.0)),
                "is_weekend": int(dt.dayofweek >= 5),
                "recent_missed_streak": int(1 if adh < 0.35 else 0),
                "adherence_trend_7d_vs_30d": 0.0,
                "target_missed_next_dose": int(rng.random() < p_miss),
            }
        )
    return pd.DataFrame(rows)


def test_sigmoid_and_none_calibrators_produce_valid_probabilities() -> None:
    rng = np.random.default_rng(123)
    raw = np.clip(rng.uniform(0.05, 0.95, size=200), 0.01, 0.99)
    # Deliberately miscalibrated sharp probabilities
    true_p = 1.0 / (1.0 + np.exp(-(np.log(raw / (1.0 - raw)) * 2.5)))
    y = (rng.random(200) < true_p).astype("int64")

    raw_curve = compute_calibration_curve_data(y, raw)
    cal_none = ProbabilityCalibrator(method="none").fit(raw, y)
    cal_sig = ProbabilityCalibrator(method="sigmoid").fit(raw, y)

    p_none = cal_none.transform(raw)
    p_sig = cal_sig.transform(raw)
    np.testing.assert_allclose(p_none, raw)
    assert np.isfinite(p_sig).all()
    assert ((p_sig >= 0.0) & (p_sig <= 1.0)).all()

    sig_curve = compute_calibration_curve_data(y, p_sig)
    assert sig_curve["brier_score"] <= raw_curve["brier_score"]


def test_isotonic_guard_rejects_small_validation_samples() -> None:
    raw = np.linspace(0.1, 0.9, 100)
    y = (raw > 0.5).astype("int64")

    iso = ProbabilityCalibrator(method="isotonic", min_isotonic_samples=1000)
    with pytest.raises(ValueError, match="at least 1000"):
        iso.fit(raw, y)

    # Succeeds when sample threshold is met
    iso_ok = ProbabilityCalibrator(method="isotonic", min_isotonic_samples=50).fit(raw, y)
    out = iso_ok.transform([0.0, 0.5, 1.0])
    assert np.isfinite(out).all()
    assert ((out >= 0.0) & (out <= 1.0)).all()


def test_calibrated_predictor_and_validation_selection() -> None:
    train_df = _make_validation_df(n_rows=140, seed=1)
    val_df = _make_validation_df(n_rows=120, seed=2)

    X_train = extract_model_features(train_df)
    y_train = train_df["target_missed_next_dose"].to_numpy()
    pipe = build_logistic_regression_pipeline(C=1.0, random_state=42).fit(X_train, y_train)

    sel = select_calibration_and_thresholds(
        pipe,
        val_df,
        min_isotonic_samples=1000,  # forces CV comparison of none vs sigmoid only
        random_state=42,
    )
    assert sel.selected_method in ("none", "sigmoid")
    assert isinstance(sel.calibrated_predictor, CalibratedPredictor)

    probs = sel.calibrated_predictor.predict_proba(extract_model_features(val_df))
    assert probs.shape == (len(val_df), 2)
    assert np.isfinite(probs).all()
    assert np.allclose(probs.sum(axis=1), 1.0)


def test_risk_band_mapper_and_validation() -> None:
    cfg = RiskBandConfig(moderate_min_probability=0.35, high_min_probability=0.60)
    mapper = RiskBandMapper(cfg)

    assert mapper.map(0.10) == "LOW"
    assert mapper.map(0.35) == "MODERATE"
    assert mapper.map(0.5999) == "MODERATE"
    assert mapper.map(0.60) == "HIGH"
    assert mapper.map(None) == "INSUFFICIENT_DATA"
    assert mapper.map(0.80, insufficient_data=True) == "INSUFFICIENT_DATA"

    with pytest.raises(ValueError):
        RiskBandConfig(moderate_min_probability=0.70, high_min_probability=0.50)
    with pytest.raises(ValueError):
        mapper.map(1.20)


def test_operational_threshold_metrics_and_ranger_weeks() -> None:
    df = _make_validation_df(n_rows=28, seed=9)
    rw = compute_ranger_weeks(df)
    assert rw > 0.0

    y_true = np.array([0, 1] * 14)
    y_prob = np.array([0.2, 0.8] * 14)
    sweep = evaluate_alert_thresholds(df, y_true, y_prob, thresholds=(0.50,))
    assert len(sweep) == 1
    assert sweep[0]["precision"] == 1.0
    assert sweep[0]["recall"] == 1.0
    assert sweep[0]["false_alerts_per_ranger_week"] == 0.0
