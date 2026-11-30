"""Tests for dataset building, splitting, model training, and baseline comparison."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from src.config import TARGET_COLUMN
from src.model import (
    ModelTrainingConfig,
    build_logistic_regression_pipeline,
    compute_binary_metrics,
    extract_model_features,
    select_and_train_models,
)
from training.split import (
    SplitIntegrityError,
    SplitResult,
    make_chronological_split,
    make_grouped_user_split,
    verify_split_integrity,
)


def _synthetic_dataset(n_users: int = 12, n_days: int = 15, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows: list[dict[str, object]] = []
    start = pd.Timestamp("2026-01-01 08:00:00")
    for u_idx in range(n_users):
        uid = f"U{u_idx:03d}"
        user_bias = rng.uniform(0.1, 0.9)
        for d in range(n_days):
            dt = start + pd.Timedelta(days=d)
            adh = float(np.clip(user_bias + rng.normal(0.0, 0.1), 0.0, 1.0))
            missed_7d = int(round((1.0 - adh) * 6))
            missed_30d = missed_7d + int(rng.integers(0, 5))
            streak = int(1 if adh < 0.4 else 0)
            p_miss = float(np.clip(0.75 * (1.0 - adh) + 0.1 * streak, 0.05, 0.95))
            target = int(rng.random() < p_miss)
            rows.append(
                {
                    "user_id": uid,
                    "medication_id": "M01",
                    "scheduled_datetime": dt.strftime("%Y-%m-%d %H:%M:%S"),
                    "scheduled_time": "08:00:00",
                    "time_of_day": "morning",
                    "day_of_week": dt.day_name(),
                    "day_index": d + 1,
                    "dose_frequency": "Once daily",
                    "previous_adherence": np.nan if d == 0 else adh,
                    "missed_doses_last_7d": missed_7d,
                    "missed_doses_last_30d": missed_30d,
                    "snoozes_last_7d": int(rng.integers(0, 6)),
                    "previous_dose_delay_avg": np.nan if d == 0 else float(rng.uniform(5.0, 60.0)),
                    "time_since_last_dose": np.nan if d == 0 else 24.0,
                    "reminder_response_rate": np.nan if d == 0 else float(np.clip(adh + 0.1, 0.0, 1.0)),
                    "is_weekend": int(dt.dayofweek >= 5),
                    "recent_missed_streak": streak,
                    "adherence_trend_7d_vs_30d": np.nan if d < 3 else 0.0,
                    "target_missed_next_dose": target,
                }
            )
    return pd.DataFrame(rows)


def test_chronological_split_is_strict_and_reproducible() -> None:
    df = _synthetic_dataset(n_users=10, n_days=12)
    split_1 = make_chronological_split(df, train_end_date=None, val_end_date=None)
    split_2 = make_chronological_split(df, train_end_date=None, val_end_date=None)

    pd.testing.assert_frame_equal(split_1.train, split_2.train)
    pd.testing.assert_frame_equal(split_1.val, split_2.val)
    pd.testing.assert_frame_equal(split_1.test, split_2.test)

    tr_max = pd.to_datetime(split_1.train["scheduled_datetime"]).max()
    va_min = pd.to_datetime(split_1.val["scheduled_datetime"]).min()
    va_max = pd.to_datetime(split_1.val["scheduled_datetime"]).max()
    te_min = pd.to_datetime(split_1.test["scheduled_datetime"]).min()
    assert tr_max < va_min
    assert va_max < te_min


def test_grouped_user_split_has_disjoint_users() -> None:
    df = _synthetic_dataset(n_users=15, n_days=10)
    split = make_grouped_user_split(df, train_frac=0.6, val_frac=0.2, random_state=42)

    tr_u = set(split.train["user_id"])
    va_u = set(split.val["user_id"])
    te_u = set(split.test["user_id"])
    assert tr_u.isdisjoint(va_u)
    assert tr_u.isdisjoint(te_u)
    assert va_u.isdisjoint(te_u)
    assert len(tr_u) + len(va_u) + len(te_u) == 15


def test_verify_split_integrity_rejects_overlap_and_bad_order() -> None:
    df = _synthetic_dataset(n_users=6, n_days=6)
    split = make_grouped_user_split(df, train_frac=0.5, val_frac=0.25, random_state=7)

    # Inject duplicate row across train and val
    bad_val = pd.concat([split.val, split.train.iloc[[0]]], ignore_index=True)
    bad_split = SplitResult(
        scenario="BAD",
        train=split.train,
        val=bad_val,
        test=split.test,
        metadata={},
    )
    with pytest.raises(SplitIntegrityError):
        verify_split_integrity(bad_split, require_chronological=False, require_disjoint_users=True)

    # Inject chronological violation
    bad_chrono = SplitResult(
        scenario="BAD_CHRONO",
        train=split.test,
        val=split.val,
        test=split.train,
        metadata={},
    )
    with pytest.raises(SplitIntegrityError):
        verify_split_integrity(bad_chrono, require_chronological=True, require_disjoint_users=False)


def test_reproducible_training_and_baseline_comparison() -> None:
    df = _synthetic_dataset(n_users=16, n_days=18, seed=11)
    split = make_chronological_split(df, train_end_date=None, val_end_date=None)

    cfg = ModelTrainingConfig(
        random_state=42,
        c_grid=(0.1, 1.0),
        class_weight_options=(None, "balanced"),
        tree_max_depth_grid=(3,),
        tree_min_samples_leaf_grid=(10,),
    )
    res_1 = select_and_train_models(split.train, split.val, config=cfg)
    res_2 = select_and_train_models(split.train, split.val, config=cfg)

    X_val = extract_model_features(split.val)
    p1 = res_1.selected_pipeline.predict_proba(X_val)[:, 1]
    p2 = res_2.selected_pipeline.predict_proba(X_val)[:, 1]
    np.testing.assert_allclose(p1, p2)
    assert np.isfinite(p1).all()
    assert ((p1 >= 0.0) & (p1 <= 1.0)).all()

    model_names = [row["model"] for row in res_1.validation_leaderboard]
    assert any("Majority baseline" in m for m in model_names)
    assert any("Recent miss-rate baseline" in m for m in model_names)
    assert any("Rules baseline" in m for m in model_names)
    assert any("Logistic Regression" in m for m in model_names)
    assert any("Decision Tree challenger" in m for m in model_names)
    assert "train_val_auroc_gap" in res_1.diagnostics["selected_generalization"]


def test_pipeline_fits_imputers_strictly_on_training_fold() -> None:
    df = _synthetic_dataset(n_users=8, n_days=10)
    split = make_chronological_split(df, train_end_date=None, val_end_date=None)
    X_train = extract_model_features(split.train)
    y_train = split.train[TARGET_COLUMN].to_numpy()

    pipe = build_logistic_regression_pipeline(C=1.0, random_state=42)
    pipe.fit(X_train, y_train)

    num_imputer = pipe.named_steps["preprocessor"].named_transformers_["numeric"].named_steps["imputer"]
    expected_medians = X_train.select_dtypes(include=[np.number]).median().to_numpy()
    np.testing.assert_allclose(num_imputer.statistics_, expected_medians)


def test_compute_binary_metrics_validation() -> None:
    metrics = compute_binary_metrics([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9])
    assert metrics["auroc"] == pytest.approx(1.0)
    assert metrics["accuracy"] == pytest.approx(1.0)
    assert metrics["brier_score"] < 0.03

    with pytest.raises(ValueError):
        compute_binary_metrics([0, 1], [0.2, 1.5])
