"""Unit tests for missed_dose_features_v1 schema and transformations."""

from __future__ import annotations

import math

import numpy as np
import pandas as pd
import pytest

from src.config import DEFAULT_RAW_DATASET_PATH, FEATURE_SCHEMA_VERSION
from src.features import (
    CATEGORICAL_FEATURE_COLUMNS_V1,
    FEATURE_SPECS_V1,
    FEATURE_SPEC_BY_NAME,
    MODEL_FEATURE_COLUMNS_V1,
    NUMERIC_FEATURE_COLUMNS_V1,
    UNAVAILABLE_FEATURES_V1,
    FeatureTransformConfig,
    FeatureValidationError,
    get_feature_schema_metadata,
    transform_features,
    transform_record,
)
from src.validation import load_raw_dataset


def _sample_record(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "user_id": "U001",
        "medication_id": "M01",
        "scheduled_datetime": "2026-01-10 08:30:00",
        "scheduled_time": "08:30:00",
        "time_of_day": "morning",
        "day_of_week": "Saturday",
        "day_index": 10,
        "dose_frequency": "Twice daily",
        "previous_adherence": 0.75,
        "missed_doses_last_7d": 2,
        "missed_doses_last_30d": 6,
        "snoozes_last_7d": 3,
        "previous_dose_delay_avg": 18.5,
        "time_since_last_dose": 12.25,
        "reminder_response_rate": 0.85,
        "is_weekend": 1,
        "recent_missed_streak": 1,
        "adherence_trend_7d_vs_30d": -0.05,
        "target_missed_next_dose": 0,
    }
    base.update(overrides)
    return base


def test_schema_version_and_spec_completeness() -> None:
    meta = get_feature_schema_metadata()
    assert meta["schema_version"] == FEATURE_SCHEMA_VERSION == "missed_dose_features_v1"
    assert len(FEATURE_SPECS_V1) == len(MODEL_FEATURE_COLUMNS_V1)
    assert set(NUMERIC_FEATURE_COLUMNS_V1).isdisjoint(set(CATEGORICAL_FEATURE_COLUMNS_V1))
    assert set(NUMERIC_FEATURE_COLUMNS_V1) | set(CATEGORICAL_FEATURE_COLUMNS_V1) == set(
        MODEL_FEATURE_COLUMNS_V1
    )
    assert len(UNAVAILABLE_FEATURES_V1) >= 10
    for name in MODEL_FEATURE_COLUMNS_V1:
        assert name in FEATURE_SPEC_BY_NAME


def test_time_extraction_and_cyclical_encoding() -> None:
    late = _sample_record(
        scheduled_datetime="2026-01-10 23:55:00",
        scheduled_time="23:55",
        time_of_day="night",
    )
    early = _sample_record(
        scheduled_datetime="2026-01-11 00:05:00",
        scheduled_time="00:05:00",
        time_of_day="night",
        day_of_week="Sunday",
    )
    df = pd.DataFrame([late, early])
    out = transform_features(df)

    assert list(out["scheduled_hour"]) == [23, 0]
    assert list(out["scheduled_minute"]) == [55, 5]

    # Unit circle norm check
    norms = out["hour_sin"] ** 2 + out["hour_cos"] ** 2
    assert np.allclose(norms, 1.0, atol=1e-9)

    # 23:55 and 00:05 are 10 minutes apart on the circle, not ~24 hours apart
    dist = math.hypot(
        float(out.loc[0, "hour_sin"] - out.loc[1, "hour_sin"]),
        float(out.loc[0, "hour_cos"] - out.loc[1, "hour_cos"]),
    )
    assert dist < 0.05


def test_scheduled_time_fallback_from_scheduled_datetime() -> None:
    rec = _sample_record()
    rec.pop("scheduled_time")
    out = transform_record(rec)
    assert int(out.loc[0, "scheduled_hour"]) == 8
    assert int(out.loc[0, "scheduled_minute"]) == 30


def test_missing_value_indicators_for_cold_start() -> None:
    cold_start = _sample_record(
        previous_adherence=np.nan,
        previous_dose_delay_avg=np.nan,
        time_since_last_dose=np.nan,
        reminder_response_rate=np.nan,
        adherence_trend_7d_vs_30d=np.nan,
    )
    warm = _sample_record()
    out = transform_features(pd.DataFrame([cold_start, warm]))

    assert int(out.loc[0, "previous_adherence_missing"]) == 1
    assert int(out.loc[0, "previous_dose_delay_avg_missing"]) == 1
    assert int(out.loc[0, "time_since_last_dose_missing"]) == 1
    assert int(out.loc[0, "reminder_response_rate_missing"]) == 1
    assert int(out.loc[0, "adherence_trend_7d_vs_30d_missing"]) == 1
    assert int(out.loc[0, "missing_history_feature_count"]) == 5
    assert int(out.loc[0, "has_any_missing_history"]) == 1

    assert int(out.loc[1, "missing_history_feature_count"]) == 0
    assert int(out.loc[1, "has_any_missing_history"]) == 0


def test_negative_time_since_last_dose_policy() -> None:
    rec = _sample_record(time_since_last_dose=-1.25)

    with pytest.raises(FeatureValidationError, match="time_since_last_dose"):
        transform_record(rec, config=FeatureTransformConfig(negative_elapsed_policy="reject"))

    coerced = transform_record(
        rec, config=FeatureTransformConfig(negative_elapsed_policy="coerce_nan")
    )
    assert pd.isna(coerced.loc[0, "time_since_last_dose"])
    assert int(coerced.loc[0, "time_since_last_dose_missing"]) == 1
    assert int(coerced.loc[0, "has_any_missing_history"]) == 1


@pytest.mark.parametrize(
    "overrides",
    [
        {"previous_adherence": 1.25},
        {"previous_adherence": -0.05},
        {"missed_doses_last_7d": -1},
        {"missed_doses_last_7d": 10, "missed_doses_last_30d": 5},
        {"dose_frequency": "Four times daily"},
        {"time_of_day": "midnight"},
        {"day_of_week": "Sunday"},  # disagrees with 2026-01-10 Saturday
        {"is_weekend": 0},  # disagrees with 2026-01-10 Saturday
        {"scheduled_time": "09:00:00"},  # disagrees with 08:30:00
        {"scheduled_time": "bad-time"},
        {"missed_doses_last_7d": np.nan},
        {"snoozes_last_7d": np.inf},
        {"previous_adherence": "not_a_number"},
    ],
)
def test_invalid_inputs_rejected(overrides: dict[str, object]) -> None:
    rec = _sample_record(**overrides)
    with pytest.raises(FeatureValidationError):
        transform_record(rec)


def test_empty_inputs_rejected() -> None:
    with pytest.raises(FeatureValidationError):
        transform_features(pd.DataFrame())
    with pytest.raises(FeatureValidationError):
        transform_record({})


def test_training_and_inference_parity() -> None:
    rec_a = _sample_record()
    # Inference payload without IDs, target, day_index, or scheduled_datetime
    rec_infer = {
        k: v
        for k, v in rec_a.items()
        if k not in {"user_id", "medication_id", "day_index", "target_missed_next_dose", "scheduled_datetime"}
    }
    batch_out = transform_features(pd.DataFrame([rec_a]))
    infer_out = transform_record(rec_infer)

    assert list(batch_out.columns) == list(MODEL_FEATURE_COLUMNS_V1)
    assert list(infer_out.columns) == list(MODEL_FEATURE_COLUMNS_V1)
    pd.testing.assert_frame_equal(batch_out, infer_out)


def test_raw_csv_transforms_with_coerce_nan_policy() -> None:
    if not DEFAULT_RAW_DATASET_PATH.exists():
        pytest.skip("Raw dataset not present.")
    raw_df = load_raw_dataset(DEFAULT_RAW_DATASET_PATH)
    transformed = transform_features(
        raw_df,
        config=FeatureTransformConfig(negative_elapsed_policy="coerce_nan"),
    )
    assert len(transformed) == len(raw_df)
    assert list(transformed.columns) == list(MODEL_FEATURE_COLUMNS_V1)
    assert (transformed["time_since_last_dose"].dropna() >= 0.0).all()
