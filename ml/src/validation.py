"""Dataset validation utilities for the Missed-Dose Prediction ML pipeline."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pandas as pd

from src.config import (
    ALLOWED_BINARY_VALUES,
    ALLOWED_DAYS_OF_WEEK,
    ALLOWED_DOSE_FREQUENCY,
    ALLOWED_NULLABLE_COLUMNS,
    ALLOWED_TIME_OF_DAY,
    COMPOSITE_KEY_COLUMNS,
    EXPECTED_RAW_COLUMNS,
    NUMERIC_BOUNDS,
    TARGET_COLUMN,
    ValidationConfig,
)


@dataclass
class ValidationResult:
    """Structured outcome of dataset validation checks."""

    is_valid: bool
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    checks: dict[str, Any] = field(default_factory=dict)

    def add_error(self, message: str) -> None:
        self.errors.append(message)
        self.is_valid = False

    def add_warning(self, message: str) -> None:
        self.warnings.append(message)


def load_raw_dataset(path: Path | str) -> pd.DataFrame:
    """Load the raw missed-dose CSV without modifying the source file."""
    csv_path = Path(path)
    if not csv_path.exists():
        raise FileNotFoundError(f"Raw dataset not found at: {csv_path}")
    return pd.read_csv(csv_path)


def validate_schema(
    df: pd.DataFrame,
    config: ValidationConfig,
    result: ValidationResult,
) -> None:
    """Verify required columns exist and flag unexpected columns."""
    actual_cols = list(df.columns)
    expected_set = set(EXPECTED_RAW_COLUMNS)
    actual_set = set(actual_cols)

    missing_cols = [c for c in EXPECTED_RAW_COLUMNS if c not in actual_set]
    unexpected_cols = [c for c in actual_cols if c not in expected_set]

    result.checks["missing_columns"] = missing_cols
    result.checks["unexpected_columns"] = unexpected_cols

    if missing_cols:
        result.add_error(f"Missing required columns: {missing_cols}")
    if unexpected_cols:
        if config.require_exact_columns:
            result.add_error(f"Unexpected columns present: {unexpected_cols}")
        else:
            result.add_warning(f"Unexpected columns present: {unexpected_cols}")


def validate_target(df: pd.DataFrame, result: ValidationResult) -> None:
    """Validate target column exists, has no nulls, and contains only 0/1."""
    if TARGET_COLUMN not in df.columns:
        return

    null_count = int(df[TARGET_COLUMN].isna().sum())
    if null_count > 0:
        result.add_error(f"Target column '{TARGET_COLUMN}' has {null_count} null values.")

    non_null = df[TARGET_COLUMN].dropna()
    invalid_mask = ~non_null.isin(ALLOWED_BINARY_VALUES)
    invalid_count = int(invalid_mask.sum())
    result.checks["invalid_target_count"] = invalid_count
    if invalid_count > 0:
        bad_vals = sorted(non_null[invalid_mask].unique().tolist())
        result.add_error(
            f"Target column '{TARGET_COLUMN}' contains invalid values: {bad_vals}"
        )


def validate_duplicates(df: pd.DataFrame, result: ValidationResult) -> None:
    """Check for duplicate (user_id, medication_id, scheduled_datetime) occurrences."""
    if not all(c in df.columns for c in COMPOSITE_KEY_COLUMNS):
        return
    dupe_count = int(df.duplicated(subset=list(COMPOSITE_KEY_COLUMNS)).sum())
    result.checks["duplicate_occurrence_count"] = dupe_count
    if dupe_count > 0:
        result.add_error(
            f"Found {dupe_count} duplicate rows on key {COMPOSITE_KEY_COLUMNS}."
        )


def validate_timestamps(df: pd.DataFrame, result: ValidationResult) -> pd.Series | None:
    """Parse scheduled_datetime and verify all timestamps are valid."""
    if "scheduled_datetime" not in df.columns:
        return None
    parsed = pd.to_datetime(df["scheduled_datetime"], errors="coerce")
    invalid_ts_count = int(parsed.isna().sum())
    result.checks["invalid_timestamp_count"] = invalid_ts_count
    if invalid_ts_count > 0:
        result.add_error(
            f"Found {invalid_ts_count} invalid or unparseable 'scheduled_datetime' values."
        )
    return parsed


def validate_categoricals(df: pd.DataFrame, result: ValidationResult) -> None:
    """Check categorical columns against allowed domain values."""
    domain_map = {
        "time_of_day": ALLOWED_TIME_OF_DAY,
        "day_of_week": ALLOWED_DAYS_OF_WEEK,
        "dose_frequency": ALLOWED_DOSE_FREQUENCY,
    }
    for col, allowed in domain_map.items():
        if col not in df.columns:
            continue
        series = df[col]
        if series.isna().any():
            result.add_error(f"Categorical column '{col}' contains null values.")
        invalid_vals = sorted(set(series.dropna().unique()) - allowed)
        result.checks[f"invalid_{col}"] = invalid_vals
        if invalid_vals:
            result.add_error(
                f"Categorical column '{col}' contains unexpected values: {invalid_vals}"
            )


def validate_numeric_ranges(df: pd.DataFrame, result: ValidationResult) -> None:
    """Validate numeric columns against configured min/max bounds."""
    for col, (min_val, max_val) in NUMERIC_BOUNDS.items():
        if col not in df.columns:
            continue
        numeric_series = pd.to_numeric(df[col], errors="coerce")
        non_null_raw = df[col].notna().sum()
        non_null_num = numeric_series.notna().sum()
        if non_null_num < non_null_raw:
            result.add_error(f"Column '{col}' contains non-numeric values.")
            continue

        valid_vals = numeric_series.dropna()
        if min_val is not None:
            below = int((valid_vals < min_val).sum())
            if below > 0:
                result.add_error(
                    f"Column '{col}' has {below} values below minimum {min_val}."
                )
        if max_val is not None:
            above = int((valid_vals > max_val).sum())
            if above > 0:
                result.add_error(
                    f"Column '{col}' has {above} values above maximum {max_val}."
                )


def validate_missingness(
    df: pd.DataFrame,
    config: ValidationConfig,
    result: ValidationResult,
) -> None:
    """Ensure missing values only occur in allowed nullable columns within thresholds."""
    n_rows = len(df)
    missing_counts = {col: int(df[col].isna().sum()) for col in df.columns}
    result.checks["missing_counts"] = missing_counts

    for col, count in missing_counts.items():
        if count == 0:
            continue
        if col not in ALLOWED_NULLABLE_COLUMNS:
            result.add_error(
                f"Column '{col}' has {count} missing values but is not nullable."
            )
        elif not config.allow_missing_in_nullable_cols:
            result.add_error(f"Column '{col}' has {count} missing values.")
        elif n_rows > 0 and (count / n_rows) > config.max_missing_fraction:
            result.add_warning(
                f"Nullable column '{col}' missing rate {count / n_rows:.2%} exceeds "
                f"threshold {config.max_missing_fraction:.2%}."
            )


def validate_temporal_consistency(
    df: pd.DataFrame,
    parsed_dt: pd.Series | None,
    result: ValidationResult,
) -> None:
    """Check internal consistency of derived date/time and rolling-window fields."""
    if parsed_dt is not None and not parsed_dt.isna().any():
        if "day_of_week" in df.columns:
            actual_dow = parsed_dt.dt.day_name()
            dow_mismatches = int((df["day_of_week"] != actual_dow).sum())
            result.checks["day_of_week_mismatches"] = dow_mismatches
            if dow_mismatches > 0:
                result.add_warning(
                    f"Found {dow_mismatches} rows where 'day_of_week' disagrees with 'scheduled_datetime'."
                )

        if "is_weekend" in df.columns:
            expected_weekend = (parsed_dt.dt.dayofweek >= 5).astype(int)
            weekend_mismatches = int((df["is_weekend"] != expected_weekend).sum())
            result.checks["is_weekend_mismatches"] = weekend_mismatches
            if weekend_mismatches > 0:
                result.add_warning(
                    f"Found {weekend_mismatches} rows where 'is_weekend' disagrees with 'scheduled_datetime'."
                )

        if "scheduled_time" in df.columns:
            expected_time = parsed_dt.dt.strftime("%H:%M:%S")
            # Also allow HH:MM format if present
            expected_hhmm = parsed_dt.dt.strftime("%H:%M")
            time_str = df["scheduled_time"].astype(str).str.strip()
            time_mismatches = int(
                (~((time_str == expected_time) | (time_str == expected_hhmm))).sum()
            )
            result.checks["scheduled_time_mismatches"] = time_mismatches
            if time_mismatches > 0:
                result.add_warning(
                    f"Found {time_mismatches} rows where 'scheduled_time' disagrees with 'scheduled_datetime'."
                )

    if {"missed_doses_last_7d", "missed_doses_last_30d"}.issubset(df.columns):
        invalid_window = int(
            (df["missed_doses_last_7d"] > df["missed_doses_last_30d"]).sum()
        )
        result.checks["missed_7d_gt_30d_count"] = invalid_window
        if invalid_window > 0:
            result.add_warning(
                f"Found {invalid_window} rows where 'missed_doses_last_7d' > 'missed_doses_last_30d'."
            )


def validate_raw_dataset(
    df: pd.DataFrame,
    config: ValidationConfig | None = None,
) -> ValidationResult:
    """Run all Phase 1 dataset validation checks and return a structured result."""
    cfg = config or ValidationConfig()
    result = ValidationResult(is_valid=True)

    if df.empty:
        result.add_error("Dataset is empty (0 rows).")
        return result

    result.checks["row_count"] = int(len(df))
    result.checks["column_count"] = int(len(df.columns))

    validate_schema(df, cfg, result)
    validate_target(df, result)
    validate_duplicates(df, result)
    parsed_dt = validate_timestamps(df, result)
    validate_categoricals(df, result)
    validate_numeric_ranges(df, result)
    validate_missingness(df, cfg, result)
    if cfg.check_temporal_consistency:
        validate_temporal_consistency(df, parsed_dt, result)

    return result
