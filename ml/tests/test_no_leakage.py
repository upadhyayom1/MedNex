"""Leakage prevention and temporal validity tests."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler

from src.config import DEFAULT_RAW_DATASET_PATH, IDENTIFIER_COLUMNS, TARGET_COLUMN
from src.features import (
    EXCLUDED_CALENDAR_COLUMNS,
    MODEL_FEATURE_COLUMNS_V1,
    FeatureTransformConfig,
    FeatureValidationError,
    audit_dataset_as_of_validity,
    compute_strict_as_of_rolling_metrics,
    transform_features,
    transform_record,
    validate_prediction_timestamps,
)
from src.validation import load_raw_dataset


def _base_row(**overrides: object) -> dict[str, object]:
    row: dict[str, object] = {
        "user_id": "U001",
        "medication_id": "M01",
        "scheduled_datetime": "2026-01-12 08:30:00",
        "scheduled_time": "08:30:00",
        "time_of_day": "morning",
        "day_of_week": "Monday",
        "day_index": 12,
        "dose_frequency": "Twice daily",
        "previous_adherence": 0.80,
        "missed_doses_last_7d": 1,
        "missed_doses_last_30d": 4,
        "snoozes_last_7d": 2,
        "previous_dose_delay_avg": 12.0,
        "time_since_last_dose": 11.5,
        "reminder_response_rate": 0.90,
        "is_weekend": 0,
        "recent_missed_streak": 0,
        "adherence_trend_7d_vs_30d": 0.02,
        "target_missed_next_dose": 0,
    }
    row.update(overrides)
    return row


def test_target_identifiers_and_day_index_excluded_from_features() -> None:
    forbidden = {*IDENTIFIER_COLUMNS, *EXCLUDED_CALENDAR_COLUMNS, TARGET_COLUMN}
    assert forbidden.isdisjoint(set(MODEL_FEATURE_COLUMNS_V1))

    df = pd.DataFrame([_base_row()])
    X = transform_features(df)
    assert forbidden.isdisjoint(set(X.columns))


def test_mutating_target_ids_or_day_index_does_not_change_features() -> None:
    df_a = pd.DataFrame(
        [_base_row(user_id="U001", medication_id="M01", day_index=12, target_missed_next_dose=0)]
    )
    df_b = pd.DataFrame(
        [_base_row(user_id="U999", medication_id="M03", day_index=89, target_missed_next_dose=1)]
    )
    X_a = transform_features(df_a)
    X_b = transform_features(df_b)
    pd.testing.assert_frame_equal(X_a, X_b)


def test_causal_rolling_metrics_exclude_target_and_future_outcomes() -> None:
    events = pd.DataFrame(
        [
            # Dose 1: finalized well before Dose 2 as_of
            {
                "user_id": "U001",
                "medication_id": "M01",
                "scheduled_datetime": "2026-01-01 08:00:00",
                "finalized_at": "2026-01-01 08:20:00",
                "as_of_datetime": "2026-01-01 05:00:00",
                "target_missed_next_dose": 1,
            },
            # Dose 2: scheduled 14:00, finalized at 14:30 (AFTER Dose 3's 11:00 as_of? wait -> Dose 3 at 20:00 has as_of 17:00)
            {
                "user_id": "U001",
                "medication_id": "M01",
                "scheduled_datetime": "2026-01-01 14:00:00",
                "finalized_at": "2026-01-01 18:00:00",  # finalized AFTER Dose 3 as_of (17:00)!
                "as_of_datetime": "2026-01-01 11:00:00",
                "target_missed_next_dose": 1,
            },
            # Dose 3: scheduled 20:00, as_of 17:00 -> Dose 2 is NOT finalized yet at 17:00!
            {
                "user_id": "U001",
                "medication_id": "M01",
                "scheduled_datetime": "2026-01-01 20:00:00",
                "finalized_at": "2026-01-01 21:00:00",
                "as_of_datetime": "2026-01-01 17:00:00",
                "target_missed_next_dose": 1,
            },
            # Dose 4: next day, as_of 05:00 -> all 3 prior doses finalized before 05:00
            {
                "user_id": "U001",
                "medication_id": "M01",
                "scheduled_datetime": "2026-01-02 08:00:00",
                "finalized_at": "2026-01-02 08:15:00",
                "as_of_datetime": "2026-01-02 05:00:00",
                "target_missed_next_dose": 0,
            },
        ]
    )

    res = compute_strict_as_of_rolling_metrics(events)

    # Row 0: no prior doses
    assert res.loc[0, "causal_eligible_7d"] == 0
    assert res.loc[0, "causal_missed_7d"] == 0

    # Row 1: only Dose 1 finalized <= 11:00
    assert res.loc[1, "causal_eligible_7d"] == 1
    assert res.loc[1, "causal_missed_7d"] == 1

    # Row 2: Dose 2 finalized at 18:00 > as_of 17:00, so ONLY Dose 1 is visible!
    assert res.loc[2, "causal_eligible_7d"] == 1
    assert res.loc[2, "causal_missed_7d"] == 1

    # Row 3: all 3 prior doses finalized <= 2026-01-02 05:00
    assert res.loc[3, "causal_eligible_7d"] == 3
    assert res.loc[3, "causal_missed_7d"] == 3

    # Shuffling input rows must produce identical causal metrics for each row
    shuffled = events.sample(frac=1.0, random_state=42)
    res_shuffled = compute_strict_as_of_rolling_metrics(shuffled).sort_index()
    pd.testing.assert_frame_equal(
        res[["causal_eligible_7d", "causal_missed_7d", "causal_eligible_30d", "causal_missed_30d"]],
        res_shuffled[
            ["causal_eligible_7d", "causal_missed_7d", "causal_eligible_30d", "causal_missed_30d"]
        ],
    )


def test_post_due_prediction_timestamp_rejected() -> None:
    bad_df = pd.DataFrame(
        [
            {
                "scheduled_datetime": "2026-01-05 12:00:00",
                "as_of_datetime": "2026-01-05 12:01:00",
            }
        ]
    )
    with pytest.raises(FeatureValidationError, match="after"):
        validate_prediction_timestamps(bad_df)


def test_train_only_preprocessing_differs_from_full_dataset_fit() -> None:
    train_df = pd.DataFrame(
        [
            _base_row(previous_adherence=0.90),
            _base_row(previous_adherence=0.80, scheduled_datetime="2026-01-13 08:30:00", day_of_week="Tuesday"),
            _base_row(previous_adherence=np.nan, scheduled_datetime="2026-01-14 08:30:00", day_of_week="Wednesday"),
        ]
    )
    test_df = pd.DataFrame(
        [
            _base_row(previous_adherence=0.10, scheduled_datetime="2026-01-20 08:30:00", day_of_week="Tuesday"),
            _base_row(previous_adherence=np.nan, scheduled_datetime="2026-01-21 08:30:00", day_of_week="Wednesday"),
        ]
    )

    X_train = transform_features(train_df)[["previous_adherence"]]
    X_test = transform_features(test_df)[["previous_adherence"]]

    train_imputer = SimpleImputer(strategy="median").fit(X_train)
    train_scaler = StandardScaler().fit(train_imputer.transform(X_train))

    leaked_imputer = SimpleImputer(strategy="median").fit(pd.concat([X_train, X_test], ignore_index=True))

    # Train-only median is 0.85; leaked median includes test 0.10 -> 0.80
    assert float(train_imputer.statistics_[0]) == pytest.approx(0.85)
    assert float(leaked_imputer.statistics_[0]) == pytest.approx(0.80)
    assert train_scaler.mean_[0] == pytest.approx(0.85)


def test_training_and_inference_feature_schemas_match() -> None:
    train_out = transform_features(pd.DataFrame([_base_row()]))
    infer_out = transform_record(_base_row())
    assert list(train_out.columns) == list(MODEL_FEATURE_COLUMNS_V1)
    assert list(infer_out.columns) == list(MODEL_FEATURE_COLUMNS_V1)
    assert train_out.dtypes.to_dict() == infer_out.dtypes.to_dict()


def test_raw_csv_flags_unverified_as_of_and_does_not_claim_leakage_free() -> None:
    if not DEFAULT_RAW_DATASET_PATH.exists():
        pytest.skip("Raw dataset not present.")
    raw_df = load_raw_dataset(DEFAULT_RAW_DATASET_PATH)
    audit = audit_dataset_as_of_validity(raw_df)

    assert audit["as_of_timestamp_present"] is False
    assert audit["can_prove_leakage_free"] is False
    assert audit["negative_time_since_last_dose_count"] == 215
    assert "time_since_last_dose" in audit["unverified_features"]
    assert "previous_adherence" in audit["unverified_features"]
    assert len(audit["flags"]) >= 2

    # Ensure transforming raw CSV requires explicit negative_elapsed_policy="coerce_nan"
    with pytest.raises(FeatureValidationError):
        transform_features(raw_df, config=FeatureTransformConfig(negative_elapsed_policy="reject"))
