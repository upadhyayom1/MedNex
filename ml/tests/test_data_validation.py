"""Phase 1 tests for dataset loading and validation."""

from __future__ import annotations

from pathlib import Path
import sys

import pandas as pd
import pytest

ML_ROOT = Path(__file__).resolve().parent.parent
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.config import DEFAULT_RAW_DATASET_PATH, EXPECTED_RAW_COLUMNS  # noqa: E402
from src.validation import load_raw_dataset, validate_raw_dataset  # noqa: E402


def _make_valid_sample_df(n_rows: int = 4) -> pd.DataFrame:
    """Build a minimal valid DataFrame matching the raw CSV schema."""
    return pd.DataFrame(
        {
            "user_id": [f"U{i:03d}" for i in range(n_rows)],
            "medication_id": ["M01"] * n_rows,
            "scheduled_datetime": [
                "2026-01-01 08:00:00",
                "2026-01-02 08:00:00",
                "2026-01-03 20:00:00",
                "2026-01-04 08:00:00",
            ][:n_rows],
            "scheduled_time": ["08:00:00", "08:00:00", "20:00:00", "08:00:00"][:n_rows],
            "time_of_day": ["morning", "morning", "evening", "morning"][:n_rows],
            "day_of_week": ["Thursday", "Friday", "Saturday", "Sunday"][:n_rows],
            "day_index": [1, 2, 3, 4][:n_rows],
            "dose_frequency": ["Once daily"] * n_rows,
            "previous_adherence": [None, 1.0, 0.5, 0.67][:n_rows],
            "missed_doses_last_7d": [0, 0, 1, 1][:n_rows],
            "missed_doses_last_30d": [0, 0, 1, 1][:n_rows],
            "snoozes_last_7d": [0, 1, 2, 1][:n_rows],
            "previous_dose_delay_avg": [None, 5.0, 10.0, 7.5][:n_rows],
            "time_since_last_dose": [None, 24.0, 12.0, 12.0][:n_rows],
            "reminder_response_rate": [None, 1.0, 0.5, 0.75][:n_rows],
            "is_weekend": [0, 0, 1, 1][:n_rows],
            "recent_missed_streak": [0, 0, 1, 0][:n_rows],
            "adherence_trend_7d_vs_30d": [None, None, 0.0, 0.05][:n_rows],
            "target_missed_next_dose": [0, 1, 0, 0][:n_rows],
        }
    )


def test_valid_sample_passes_validation() -> None:
    df = _make_valid_sample_df()
    result = validate_raw_dataset(df)
    assert result.is_valid is True
    assert result.errors == []
    assert list(df.columns) == list(EXPECTED_RAW_COLUMNS)


def test_invalid_target_values_rejected() -> None:
    df = _make_valid_sample_df()
    df.loc[0, "target_missed_next_dose"] = 2
    result = validate_raw_dataset(df)
    assert result.is_valid is False
    assert any("target_missed_next_dose" in err for err in result.errors)


def test_duplicate_occurrence_key_rejected() -> None:
    df = _make_valid_sample_df()
    df.loc[1, "user_id"] = df.loc[0, "user_id"]
    df.loc[1, "medication_id"] = df.loc[0, "medication_id"]
    df.loc[1, "scheduled_datetime"] = df.loc[0, "scheduled_datetime"]
    result = validate_raw_dataset(df)
    assert result.is_valid is False
    assert result.checks["duplicate_occurrence_count"] == 1


def test_invalid_timestamp_rejected() -> None:
    df = _make_valid_sample_df()
    df.loc[0, "scheduled_datetime"] = "not-a-timestamp"
    result = validate_raw_dataset(df)
    assert result.is_valid is False
    assert result.checks["invalid_timestamp_count"] == 1


def test_invalid_feature_range_rejected() -> None:
    df = _make_valid_sample_df()
    df.loc[1, "previous_adherence"] = 1.5
    result = validate_raw_dataset(df)
    assert result.is_valid is False
    assert any("previous_adherence" in err for err in result.errors)


def test_missing_in_non_nullable_column_rejected() -> None:
    df = _make_valid_sample_df()
    df.loc[0, "missed_doses_last_7d"] = None
    result = validate_raw_dataset(df)
    assert result.is_valid is False
    assert any("missed_doses_last_7d" in err for err in result.errors)


def test_unexpected_column_rejected() -> None:
    df = _make_valid_sample_df()
    df["extra_leak_col"] = 123
    result = validate_raw_dataset(df)
    assert result.is_valid is False
    assert result.checks["unexpected_columns"] == ["extra_leak_col"]


def test_invalid_categorical_value_rejected() -> None:
    df = _make_valid_sample_df()
    df.loc[0, "time_of_day"] = "midnight_snack"
    result = validate_raw_dataset(df)
    assert result.is_valid is False
    assert result.checks["invalid_time_of_day"] == ["midnight_snack"]


@pytest.mark.skipif(
    not DEFAULT_RAW_DATASET_PATH.exists(),
    reason="Raw dataset missed_dose.csv not present locally.",
)
def test_raw_dataset_audit_checks() -> None:
    df = load_raw_dataset(DEFAULT_RAW_DATASET_PATH)
    result = validate_raw_dataset(df)
    assert result.checks["row_count"] == 127140
    assert result.checks["column_count"] == 19
    assert result.checks["missing_columns"] == []
    assert result.checks["unexpected_columns"] == []
    assert result.checks["duplicate_occurrence_count"] == 0
    assert result.checks["invalid_target_count"] == 0
    assert result.checks["invalid_timestamp_count"] == 0
    # Known data-quality anomaly discovered in Phase 1: 215 rows have time_since_last_dose < 0
    assert any("time_since_last_dose" in err and "215" in err for err in result.errors)
