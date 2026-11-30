"""Versioned feature schema and deterministic transformations (missed_dose_features_v1).

This module is the single source of truth for feature definitions, provenance,
temporal validity flags, validation, and training/inference feature parity.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal, Mapping

import numpy as np
import pandas as pd

from src.config import (
    ALLOWED_BINARY_VALUES,
    ALLOWED_DAYS_OF_WEEK,
    ALLOWED_DOSE_FREQUENCY,
    ALLOWED_NULLABLE_COLUMNS,
    ALLOWED_TIME_OF_DAY,
    FEATURE_SCHEMA_VERSION,
    IDENTIFIER_COLUMNS,
    TARGET_COLUMN,
)

TemporalValidity = Literal[
    "VERIFIED_AT_PREDICTION_TIME",
    "UNVERIFIED_PRE_DOSE_AS_OF",
    "UNVERIFIED_POST_SCHEDULE_OBSERVED",
]

NegativeElapsedPolicy = Literal["reject", "coerce_nan"]

EXCLUDED_CALENDAR_COLUMNS: tuple[str, ...] = ("day_index",)
EXCLUDED_RAW_TIME_COLUMNS: tuple[str, ...] = ("scheduled_datetime", "scheduled_time")
ALL_EXCLUDED_INPUT_COLUMNS: frozenset[str] = frozenset(
    {
        *IDENTIFIER_COLUMNS,
        *EXCLUDED_CALENDAR_COLUMNS,
        *EXCLUDED_RAW_TIME_COLUMNS,
        TARGET_COLUMN,
    }
)

PRECOMPUTED_HISTORY_COLUMNS: tuple[str, ...] = (
    "previous_adherence",
    "missed_doses_last_7d",
    "missed_doses_last_30d",
    "snoozes_last_7d",
    "previous_dose_delay_avg",
    "time_since_last_dose",
    "reminder_response_rate",
    "recent_missed_streak",
    "adherence_trend_7d_vs_30d",
)

NULLABLE_HISTORY_COLUMNS: tuple[str, ...] = (
    "previous_adherence",
    "previous_dose_delay_avg",
    "time_since_last_dose",
    "reminder_response_rate",
    "adherence_trend_7d_vs_30d",
)

REQUIRED_RAW_FEATURE_INPUT_COLUMNS: tuple[str, ...] = (
    "time_of_day",
    "day_of_week",
    "dose_frequency",
    "previous_adherence",
    "missed_doses_last_7d",
    "missed_doses_last_30d",
    "snoozes_last_7d",
    "previous_dose_delay_avg",
    "time_since_last_dose",
    "reminder_response_rate",
    "is_weekend",
    "recent_missed_streak",
    "adherence_trend_7d_vs_30d",
)


class FeatureValidationError(ValueError):
    """Raised when raw input rows violate the missed_dose_features_v1 contract."""


@dataclass(frozen=True)
class FeatureSpec:
    """Metadata and validation specification for a single model feature."""

    name: str
    dtype: Literal["float64", "int64", "category"]
    category: Literal[
        "recent_adherence",
        "time_pattern",
        "reminder_pattern",
        "schedule_context",
        "data_quality",
    ]
    source_columns: tuple[str, ...]
    min_value: float | None
    max_value: float | None
    nullable: bool
    missing_policy: str
    temporal_validity: TemporalValidity
    description: str
    allowed_values: frozenset[str] | None = None


@dataclass(frozen=True)
class UnavailableFeatureSpec:
    """Documents a conceptual feature from ADYA.md that cannot be built from CSV."""

    name: str
    category: Literal[
        "recent_adherence",
        "time_pattern",
        "reminder_pattern",
        "schedule_context",
        "data_quality",
    ]
    reason: str


@dataclass(frozen=True)
class FeatureTransformConfig:
    """Controls validation and missing/anomalous value policies during transformation."""

    negative_elapsed_policy: NegativeElapsedPolicy = "reject"
    validate_cross_field_consistency: bool = True
    require_no_future_leakage_columns: bool = True


FEATURE_SPECS_V1: tuple[FeatureSpec, ...] = (
    FeatureSpec(
        name="scheduled_hour",
        dtype="int64",
        category="time_pattern",
        source_columns=("scheduled_time", "scheduled_datetime"),
        min_value=0,
        max_value=23,
        nullable=False,
        missing_policy="reject",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Scheduled local hour of dose (0-23).",
    ),
    FeatureSpec(
        name="scheduled_minute",
        dtype="int64",
        category="time_pattern",
        source_columns=("scheduled_time", "scheduled_datetime"),
        min_value=0,
        max_value=59,
        nullable=False,
        missing_policy="reject",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Scheduled local minute of dose (0-59).",
    ),
    FeatureSpec(
        name="hour_sin",
        dtype="float64",
        category="time_pattern",
        source_columns=("scheduled_time", "scheduled_datetime"),
        min_value=-1.0,
        max_value=1.0,
        nullable=False,
        missing_policy="reject",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Sine cyclical encoding of scheduled clock time.",
    ),
    FeatureSpec(
        name="hour_cos",
        dtype="float64",
        category="time_pattern",
        source_columns=("scheduled_time", "scheduled_datetime"),
        min_value=-1.0,
        max_value=1.0,
        nullable=False,
        missing_policy="reject",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Cosine cyclical encoding of scheduled clock time.",
    ),
    FeatureSpec(
        name="is_weekend",
        dtype="int64",
        category="time_pattern",
        source_columns=("is_weekend", "scheduled_datetime"),
        min_value=0,
        max_value=1,
        nullable=False,
        missing_policy="reject",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Binary weekend indicator (1 for Saturday/Sunday, else 0).",
    ),
    FeatureSpec(
        name="time_of_day",
        dtype="category",
        category="time_pattern",
        source_columns=("time_of_day",),
        min_value=None,
        max_value=None,
        nullable=False,
        missing_policy="reject",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Coarse scheduled bucket (morning, afternoon, evening, night).",
        allowed_values=ALLOWED_TIME_OF_DAY,
    ),
    FeatureSpec(
        name="day_of_week",
        dtype="category",
        category="time_pattern",
        source_columns=("day_of_week",),
        min_value=None,
        max_value=None,
        nullable=False,
        missing_policy="reject",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Scheduled weekday name (Monday..Sunday).",
        allowed_values=ALLOWED_DAYS_OF_WEEK,
    ),
    FeatureSpec(
        name="dose_frequency",
        dtype="category",
        category="schedule_context",
        source_columns=("dose_frequency",),
        min_value=None,
        max_value=None,
        nullable=False,
        missing_policy="reject",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Prescribed daily frequency (Once/Twice/Thrice daily).",
        allowed_values=ALLOWED_DOSE_FREQUENCY,
    ),
    FeatureSpec(
        name="previous_adherence",
        dtype="float64",
        category="recent_adherence",
        source_columns=("previous_adherence",),
        min_value=0.0,
        max_value=1.0,
        nullable=True,
        missing_policy="train_median_impute_with_indicator",
        temporal_validity="UNVERIFIED_PRE_DOSE_AS_OF",
        description="Pre-computed cumulative adherence rate in [0, 1]; asOf horizon unverified.",
    ),
    FeatureSpec(
        name="missed_doses_last_7d",
        dtype="float64",
        category="recent_adherence",
        source_columns=("missed_doses_last_7d",),
        min_value=0.0,
        max_value=None,
        nullable=False,
        missing_policy="reject",
        temporal_validity="UNVERIFIED_PRE_DOSE_AS_OF",
        description="Missed doses in preceding 7-day window; asOf horizon unverified.",
    ),
    FeatureSpec(
        name="missed_doses_last_30d",
        dtype="float64",
        category="recent_adherence",
        source_columns=("missed_doses_last_30d",),
        min_value=0.0,
        max_value=None,
        nullable=False,
        missing_policy="reject",
        temporal_validity="UNVERIFIED_PRE_DOSE_AS_OF",
        description="Missed doses in preceding 30-day window; asOf horizon unverified.",
    ),
    FeatureSpec(
        name="recent_missed_streak",
        dtype="float64",
        category="recent_adherence",
        source_columns=("recent_missed_streak",),
        min_value=0.0,
        max_value=None,
        nullable=False,
        missing_policy="reject",
        temporal_validity="UNVERIFIED_PRE_DOSE_AS_OF",
        description="Consecutive missed doses count prior to row; asOf horizon unverified.",
    ),
    FeatureSpec(
        name="adherence_trend_7d_vs_30d",
        dtype="float64",
        category="recent_adherence",
        source_columns=("adherence_trend_7d_vs_30d",),
        min_value=-1.0,
        max_value=1.0,
        nullable=True,
        missing_policy="train_median_impute_with_indicator",
        temporal_validity="UNVERIFIED_PRE_DOSE_AS_OF",
        description="7-day vs 30-day adherence delta in [-1, 1]; asOf horizon unverified.",
    ),
    FeatureSpec(
        name="snoozes_last_7d",
        dtype="float64",
        category="reminder_pattern",
        source_columns=("snoozes_last_7d",),
        min_value=0.0,
        max_value=None,
        nullable=False,
        missing_policy="reject",
        temporal_validity="UNVERIFIED_PRE_DOSE_AS_OF",
        description="Snooze count in preceding 7-day window; asOf horizon unverified.",
    ),
    FeatureSpec(
        name="previous_dose_delay_avg",
        dtype="float64",
        category="reminder_pattern",
        source_columns=("previous_dose_delay_avg",),
        min_value=0.0,
        max_value=None,
        nullable=True,
        missing_policy="train_median_impute_with_indicator",
        temporal_validity="UNVERIFIED_PRE_DOSE_AS_OF",
        description="Average historical dose delay in minutes; asOf horizon unverified.",
    ),
    FeatureSpec(
        name="time_since_last_dose",
        dtype="float64",
        category="schedule_context",
        source_columns=("time_since_last_dose",),
        min_value=0.0,
        max_value=None,
        nullable=True,
        missing_policy="coerce_negative_to_nan_if_configured_then_train_median_impute",
        temporal_validity="UNVERIFIED_POST_SCHEDULE_OBSERVED",
        description=(
            "Hours since previous taken dose; 215 negative values in raw CSV indicate "
            "a delayed prior dose taken after scheduled_datetime."
        ),
    ),
    FeatureSpec(
        name="reminder_response_rate",
        dtype="float64",
        category="reminder_pattern",
        source_columns=("reminder_response_rate",),
        min_value=0.0,
        max_value=1.0,
        nullable=True,
        missing_policy="train_median_impute_with_indicator",
        temporal_validity="UNVERIFIED_PRE_DOSE_AS_OF",
        description="Historical reminder response rate in [0, 1]; asOf horizon unverified.",
    ),
    FeatureSpec(
        name="previous_adherence_missing",
        dtype="int64",
        category="data_quality",
        source_columns=("previous_adherence",),
        min_value=0,
        max_value=1,
        nullable=False,
        missing_policy="derived_indicator",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="1 if previous_adherence is missing (cold-start/no history), else 0.",
    ),
    FeatureSpec(
        name="previous_dose_delay_avg_missing",
        dtype="int64",
        category="data_quality",
        source_columns=("previous_dose_delay_avg",),
        min_value=0,
        max_value=1,
        nullable=False,
        missing_policy="derived_indicator",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="1 if previous_dose_delay_avg is missing, else 0.",
    ),
    FeatureSpec(
        name="time_since_last_dose_missing",
        dtype="int64",
        category="data_quality",
        source_columns=("time_since_last_dose",),
        min_value=0,
        max_value=1,
        nullable=False,
        missing_policy="derived_indicator",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="1 if time_since_last_dose is missing (or coerced from negative), else 0.",
    ),
    FeatureSpec(
        name="reminder_response_rate_missing",
        dtype="int64",
        category="data_quality",
        source_columns=("reminder_response_rate",),
        min_value=0,
        max_value=1,
        nullable=False,
        missing_policy="derived_indicator",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="1 if reminder_response_rate is missing, else 0.",
    ),
    FeatureSpec(
        name="adherence_trend_7d_vs_30d_missing",
        dtype="int64",
        category="data_quality",
        source_columns=("adherence_trend_7d_vs_30d",),
        min_value=0,
        max_value=1,
        nullable=False,
        missing_policy="derived_indicator",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="1 if adherence_trend_7d_vs_30d is missing, else 0.",
    ),
    FeatureSpec(
        name="missing_history_feature_count",
        dtype="int64",
        category="data_quality",
        source_columns=NULLABLE_HISTORY_COLUMNS,
        min_value=0,
        max_value=5,
        nullable=False,
        missing_policy="derived_count",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="Count of missing nullable historical input features (0-5).",
    ),
    FeatureSpec(
        name="has_any_missing_history",
        dtype="int64",
        category="data_quality",
        source_columns=NULLABLE_HISTORY_COLUMNS,
        min_value=0,
        max_value=1,
        nullable=False,
        missing_policy="derived_indicator",
        temporal_validity="VERIFIED_AT_PREDICTION_TIME",
        description="1 if any nullable historical input feature is missing, else 0.",
    ),
)

FEATURE_SPEC_BY_NAME: dict[str, FeatureSpec] = {spec.name: spec for spec in FEATURE_SPECS_V1}
MODEL_FEATURE_COLUMNS_V1: tuple[str, ...] = tuple(spec.name for spec in FEATURE_SPECS_V1)
NUMERIC_FEATURE_COLUMNS_V1: tuple[str, ...] = tuple(
    spec.name for spec in FEATURE_SPECS_V1 if spec.dtype in ("float64", "int64")
)
CATEGORICAL_FEATURE_COLUMNS_V1: tuple[str, ...] = tuple(
    spec.name for spec in FEATURE_SPECS_V1 if spec.dtype == "category"
)

UNAVAILABLE_FEATURES_V1: tuple[UnavailableFeatureSpec, ...] = (
    UnavailableFeatureSpec(
        name="eligible_doses_last_7d",
        category="recent_adherence",
        reason="CSV omits explicit eligible vs skipped/canceled/paused counts.",
    ),
    UnavailableFeatureSpec(
        name="taken_doses_last_7d",
        category="recent_adherence",
        reason="CSV omits explicit taken-dose counts over 7d.",
    ),
    UnavailableFeatureSpec(
        name="eligible_doses_last_30d",
        category="recent_adherence",
        reason="CSV omits explicit eligible vs skipped/canceled/paused counts.",
    ),
    UnavailableFeatureSpec(
        name="taken_doses_last_30d",
        category="recent_adherence",
        reason="CSV omits explicit taken-dose counts over 30d.",
    ),
    UnavailableFeatureSpec(
        name="smoothed_adherence_7d",
        category="recent_adherence",
        reason="Cannot compute smoothed rate without eligible/taken numerator and denominator.",
    ),
    UnavailableFeatureSpec(
        name="smoothed_adherence_30d",
        category="recent_adherence",
        reason="Cannot compute smoothed rate without eligible/taken numerator and denominator.",
    ),
    UnavailableFeatureSpec(
        name="same_hour_historical_miss_rate",
        category="time_pattern",
        reason="Cannot verify strictly-before-asOf finalization in CSV or compute in single-row inference.",
    ),
    UnavailableFeatureSpec(
        name="same_weekday_historical_miss_rate",
        category="time_pattern",
        reason="Cannot verify strictly-before-asOf finalization in CSV or compute in single-row inference.",
    ),
    UnavailableFeatureSpec(
        name="reminder_response_latency",
        category="reminder_pattern",
        reason="Not present in CSV; only aggregate reminder_response_rate and snoozes_last_7d exist.",
    ),
    UnavailableFeatureSpec(
        name="push_available",
        category="reminder_pattern",
        reason="Push consent/availability flag is not present in CSV.",
    ),
    UnavailableFeatureSpec(
        name="capsule_schedule_age_days",
        category="schedule_context",
        reason="Schedule start/creation date is not present in CSV.",
    ),
    UnavailableFeatureSpec(
        name="schedule_recently_changed",
        category="schedule_context",
        reason="Schedule modification history is not present in CSV.",
    ),
    UnavailableFeatureSpec(
        name="doses_scheduled_today",
        category="schedule_context",
        reason="Not explicitly provided; cannot infer reliably across multi-medication days in single-row inference.",
    ),
    UnavailableFeatureSpec(
        name="minutes_until_due",
        category="schedule_context",
        reason="CSV has scheduled_datetime but no asOf prediction timestamp.",
    ),
    UnavailableFeatureSpec(
        name="historical_eligible_occurrence_count",
        category="data_quality",
        reason="Cannot verify eligible occurrence count strictly before asOf from CSV alone.",
    ),
    UnavailableFeatureSpec(
        name="days_of_observation",
        category="data_quality",
        reason="Observation start date and asOf timestamp are unavailable in single-row payloads.",
    ),
)


def get_feature_schema_metadata() -> dict[str, Any]:
    """Return a serializable description of missed_dose_features_v1."""
    return {
        "schema_version": FEATURE_SCHEMA_VERSION,
        "feature_count": len(FEATURE_SPECS_V1),
        "model_features": list(MODEL_FEATURE_COLUMNS_V1),
        "numeric_features": list(NUMERIC_FEATURE_COLUMNS_V1),
        "categorical_features": list(CATEGORICAL_FEATURE_COLUMNS_V1),
        "excluded_columns": sorted(ALL_EXCLUDED_INPUT_COLUMNS),
        "unverified_pre_dose_features": [
            spec.name
            for spec in FEATURE_SPECS_V1
            if spec.temporal_validity != "VERIFIED_AT_PREDICTION_TIME"
        ],
        "unavailable_features": [
            {"name": item.name, "category": item.category, "reason": item.reason}
            for item in UNAVAILABLE_FEATURES_V1
        ],
    }


def _parse_scheduled_hour_minute(
    df: pd.DataFrame,
) -> tuple[pd.Series, pd.Series, pd.Series | None]:
    """Extract validated hour (0-23) and minute (0-59) from scheduled_time/scheduled_datetime."""
    has_time = "scheduled_time" in df.columns
    has_dt = "scheduled_datetime" in df.columns

    if not has_time and not has_dt:
        raise FeatureValidationError(
            "Input must include 'scheduled_time' or 'scheduled_datetime' to extract clock time."
        )

    parsed_dt: pd.Series | None = None
    if has_dt:
        if df["scheduled_datetime"].isna().any():
            raise FeatureValidationError("Column 'scheduled_datetime' contains null values.")
        parsed_dt = pd.to_datetime(df["scheduled_datetime"], errors="coerce", format="mixed")
        if parsed_dt.isna().any():
            raise FeatureValidationError("Column 'scheduled_datetime' contains invalid timestamps.")

    if has_time:
        if df["scheduled_time"].isna().any():
            raise FeatureValidationError("Column 'scheduled_time' contains null values.")
        time_str = df["scheduled_time"].astype(str).str.strip()
        extracted = time_str.str.extract(r"^(\d{1,2}):(\d{2})(?::(\d{2}))?$")
        if extracted[0].isna().any() or extracted[1].isna().any():
            raise FeatureValidationError(
                "Column 'scheduled_time' must use HH:MM or HH:MM:SS format."
            )
        hours = extracted[0].astype(int)
        minutes = extracted[1].astype(int)
        seconds = extracted[2].fillna("0").astype(int)
        if (hours < 0).any() or (hours > 23).any():
            raise FeatureValidationError("Column 'scheduled_time' has hour outside [0, 23].")
        if (minutes < 0).any() or (minutes > 59).any():
            raise FeatureValidationError("Column 'scheduled_time' has minute outside [0, 59].")
        if (seconds < 0).any() or (seconds > 59).any():
            raise FeatureValidationError("Column 'scheduled_time' has second outside [0, 59].")

        if parsed_dt is not None:
            dt_hours = parsed_dt.dt.hour
            dt_minutes = parsed_dt.dt.minute
            if ((hours != dt_hours) | (minutes != dt_minutes)).any():
                raise FeatureValidationError(
                    "'scheduled_time' disagrees with 'scheduled_datetime' hour/minute."
                )
        return hours, minutes, parsed_dt

    assert parsed_dt is not None
    return parsed_dt.dt.hour.astype(int), parsed_dt.dt.minute.astype(int), parsed_dt


def _validate_and_prepare_inputs(
    df: pd.DataFrame,
    config: FeatureTransformConfig,
) -> tuple[pd.DataFrame, pd.Series, pd.Series]:
    """Validate raw feature columns and return working copy plus extracted hour/minute."""
    if df.empty:
        raise FeatureValidationError("Cannot transform empty DataFrame.")

    missing_required = [c for c in REQUIRED_RAW_FEATURE_INPUT_COLUMNS if c not in df.columns]
    if missing_required:
        raise FeatureValidationError(f"Missing required input columns: {missing_required}")

    hours, minutes, parsed_dt = _parse_scheduled_hour_minute(df)

    # Validate categorical domains
    cat_domains = {
        "time_of_day": ALLOWED_TIME_OF_DAY,
        "day_of_week": ALLOWED_DAYS_OF_WEEK,
        "dose_frequency": ALLOWED_DOSE_FREQUENCY,
    }
    for col, allowed in cat_domains.items():
        if df[col].isna().any():
            raise FeatureValidationError(f"Categorical column '{col}' contains null values.")
        invalid_vals = sorted(set(df[col].astype(str).unique()) - allowed)
        if invalid_vals:
            raise FeatureValidationError(
                f"Categorical column '{col}' has unexpected values: {invalid_vals}"
            )

    if config.validate_cross_field_consistency and parsed_dt is not None:
        if (df["day_of_week"].astype(str) != parsed_dt.dt.day_name()).any():
            raise FeatureValidationError("'day_of_week' disagrees with 'scheduled_datetime'.")
        expected_weekend = (parsed_dt.dt.dayofweek >= 5).astype(int)
        weekend_num = pd.to_numeric(df["is_weekend"], errors="coerce")
        if weekend_num.isna().any() or (weekend_num != expected_weekend).any():
            raise FeatureValidationError("'is_weekend' disagrees with 'scheduled_datetime'.")

    work = df.copy()

    # Validate numeric fields
    numeric_checks: dict[str, tuple[float | None, float | None, bool]] = {
        "previous_adherence": (0.0, 1.0, True),
        "missed_doses_last_7d": (0.0, None, False),
        "missed_doses_last_30d": (0.0, None, False),
        "snoozes_last_7d": (0.0, None, False),
        "previous_dose_delay_avg": (0.0, None, True),
        "time_since_last_dose": (0.0, None, True),
        "reminder_response_rate": (0.0, 1.0, True),
        "is_weekend": (0.0, 1.0, False),
        "recent_missed_streak": (0.0, None, False),
        "adherence_trend_7d_vs_30d": (-1.0, 1.0, True),
    }

    for col, (min_val, max_val, nullable) in numeric_checks.items():
        raw_series = work[col]
        num_series = pd.to_numeric(raw_series, errors="coerce")
        if num_series.isna().sum() > raw_series.isna().sum():
            raise FeatureValidationError(f"Numeric column '{col}' contains non-numeric values.")
        if np.isinf(num_series.dropna()).any():
            raise FeatureValidationError(f"Numeric column '{col}' contains infinite values.")
        if not nullable and num_series.isna().any():
            raise FeatureValidationError(f"Non-nullable column '{col}' contains missing values.")

        if col == "time_since_last_dose" and config.negative_elapsed_policy == "coerce_nan":
            num_series = num_series.mask(num_series < 0.0, np.nan)
        elif min_val is not None and (num_series.dropna() < min_val).any():
            raise FeatureValidationError(
                f"Numeric column '{col}' has values below minimum {min_val}."
            )

        if max_val is not None and (num_series.dropna() > max_val).any():
            raise FeatureValidationError(
                f"Numeric column '{col}' has values above maximum {max_val}."
            )
        work[col] = num_series.astype("float64")

    if not set(work["is_weekend"].astype(int).unique()).issubset(ALLOWED_BINARY_VALUES):
        raise FeatureValidationError("Column 'is_weekend' must contain only 0 or 1.")

    if config.validate_cross_field_consistency:
        if (work["missed_doses_last_7d"] > work["missed_doses_last_30d"]).any():
            raise FeatureValidationError(
                "'missed_doses_last_7d' cannot exceed 'missed_doses_last_30d'."
            )

    return work, hours, minutes


def transform_features(
    df: pd.DataFrame,
    config: FeatureTransformConfig | None = None,
) -> pd.DataFrame:
    """Transform validated raw inputs into the ordered missed_dose_features_v1 matrix.

    Guarantees identical feature columns and ordering for both training DataFrames
    and single-record inference payloads. Never emits identifiers, day_index, or target.
    """
    cfg = config or FeatureTransformConfig()
    work, hours, minutes = _validate_and_prepare_inputs(df, cfg)

    fractional_hour = hours.astype("float64") + (minutes.astype("float64") / 60.0)
    radians = 2.0 * np.pi * fractional_hour / 24.0

    out = pd.DataFrame(index=work.index)
    out["scheduled_hour"] = hours.astype("int64")
    out["scheduled_minute"] = minutes.astype("int64")
    out["hour_sin"] = np.sin(radians).astype("float64")
    out["hour_cos"] = np.cos(radians).astype("float64")
    out["is_weekend"] = work["is_weekend"].astype("int64")

    out["time_of_day"] = work["time_of_day"].astype(str)
    out["day_of_week"] = work["day_of_week"].astype(str)
    out["dose_frequency"] = work["dose_frequency"].astype(str)

    out["previous_adherence"] = work["previous_adherence"].astype("float64")
    out["missed_doses_last_7d"] = work["missed_doses_last_7d"].astype("float64")
    out["missed_doses_last_30d"] = work["missed_doses_last_30d"].astype("float64")
    out["recent_missed_streak"] = work["recent_missed_streak"].astype("float64")
    out["adherence_trend_7d_vs_30d"] = work["adherence_trend_7d_vs_30d"].astype("float64")

    out["snoozes_last_7d"] = work["snoozes_last_7d"].astype("float64")
    out["previous_dose_delay_avg"] = work["previous_dose_delay_avg"].astype("float64")
    out["time_since_last_dose"] = work["time_since_last_dose"].astype("float64")
    out["reminder_response_rate"] = work["reminder_response_rate"].astype("float64")

    missing_indicators: list[pd.Series] = []
    for col in NULLABLE_HISTORY_COLUMNS:
        ind = work[col].isna().astype("int64")
        out[f"{col}_missing"] = ind
        missing_indicators.append(ind)

    missing_count = pd.concat(missing_indicators, axis=1).sum(axis=1).astype("int64")
    out["missing_history_feature_count"] = missing_count
    out["has_any_missing_history"] = (missing_count > 0).astype("int64")

    # Enforce exact column set and order
    out = out.loc[:, list(MODEL_FEATURE_COLUMNS_V1)]
    return out


def transform_record(
    record: Mapping[str, Any],
    config: FeatureTransformConfig | None = None,
) -> pd.DataFrame:
    """Transform a single occurrence mapping using the exact training feature pipeline."""
    if not isinstance(record, Mapping) or not record:
        raise FeatureValidationError("Single-record input must be a non-empty mapping.")
    single_df = pd.DataFrame([dict(record)])
    return transform_features(single_df, config=config)


def validate_prediction_timestamps(
    df: pd.DataFrame,
    as_of_col: str = "as_of_datetime",
    scheduled_col: str = "scheduled_datetime",
) -> None:
    """Ensure every prediction timestamp occurs strictly on or before scheduled due time."""
    if as_of_col not in df.columns or scheduled_col not in df.columns:
        raise FeatureValidationError(
            f"Columns '{as_of_col}' and '{scheduled_col}' are required for timestamp validation."
        )
    as_of_dt = pd.to_datetime(df[as_of_col], errors="coerce", format="mixed")
    sched_dt = pd.to_datetime(df[scheduled_col], errors="coerce", format="mixed")
    if as_of_dt.isna().any() or sched_dt.isna().any():
        raise FeatureValidationError("Invalid or null timestamps in prediction timestamp check.")
    if (as_of_dt > sched_dt).any():
        bad_count = int((as_of_dt > sched_dt).sum())
        raise FeatureValidationError(
            f"Found {bad_count} rows where prediction '{as_of_col}' is after '{scheduled_col}'."
        )


def compute_strict_as_of_rolling_metrics(
    events_df: pd.DataFrame,
    group_cols: tuple[str, ...] = ("user_id", "medication_id"),
    scheduled_col: str = "scheduled_datetime",
    finalized_col: str = "finalized_at",
    as_of_col: str = "as_of_datetime",
    outcome_col: str = TARGET_COLUMN,
) -> pd.DataFrame:
    """Compute strictly causal rolling missed-dose counts using only outcomes finalized <= as_of.

    Intended for event logs that carry explicit `as_of_datetime` and `finalized_at`
    timestamps (e.g., Express production exports or leakage unit tests).
    """
    required = {*group_cols, scheduled_col, finalized_col, as_of_col, outcome_col}
    missing = sorted(required - set(events_df.columns))
    if missing:
        raise FeatureValidationError(
            f"Event log missing columns required for causal rolling calculation: {missing}"
        )

    df = events_df.copy()
    validate_prediction_timestamps(df, as_of_col=as_of_col, scheduled_col=scheduled_col)
    df[scheduled_col] = pd.to_datetime(df[scheduled_col], errors="raise")
    df[finalized_col] = pd.to_datetime(df[finalized_col], errors="raise")
    df[as_of_col] = pd.to_datetime(df[as_of_col], errors="raise")

    # Sort deterministically without touching original row index
    df["_orig_idx"] = df.index
    df = df.sort_values([*group_cols, scheduled_col, "_orig_idx"]).reset_index(drop=True)

    prior_eligible_7d = np.zeros(len(df), dtype="int64")
    prior_missed_7d = np.zeros(len(df), dtype="int64")
    prior_eligible_30d = np.zeros(len(df), dtype="int64")
    prior_missed_30d = np.zeros(len(df), dtype="int64")

    for _, group in df.groupby(list(group_cols), sort=False):
        indices = group.index.to_numpy()
        sched_ns = group[scheduled_col].to_numpy(dtype="datetime64[ns]")
        fin_ns = group[finalized_col].to_numpy(dtype="datetime64[ns]")
        asof_ns = group[as_of_col].to_numpy(dtype="datetime64[ns]")
        outcomes = group[outcome_col].to_numpy(dtype="int64")

        seven_days = np.timedelta64(7, "D")
        thirty_days = np.timedelta64(30, "D")

        for pos, row_idx in enumerate(indices):
            cutoff = min(asof_ns[pos], sched_ns[pos])
            # Strictly prior occurrences whose outcome finalized at or before prediction time
            causal_mask = (
                (np.arange(len(indices)) < pos)
                & (sched_ns < sched_ns[pos])
                & (fin_ns <= cutoff)
            )
            mask_7d = causal_mask & (sched_ns >= (cutoff - seven_days))
            mask_30d = causal_mask & (sched_ns >= (cutoff - thirty_days))

            prior_eligible_7d[row_idx] = int(mask_7d.sum())
            prior_missed_7d[row_idx] = int(outcomes[mask_7d].sum())
            prior_eligible_30d[row_idx] = int(mask_30d.sum())
            prior_missed_30d[row_idx] = int(outcomes[mask_30d].sum())

    df["causal_eligible_7d"] = prior_eligible_7d
    df["causal_missed_7d"] = prior_missed_7d
    df["causal_eligible_30d"] = prior_eligible_30d
    df["causal_missed_30d"] = prior_missed_30d

    return df.sort_values("_orig_idx").set_index("_orig_idx").rename_axis(events_df.index.name)


def audit_dataset_as_of_validity(df: pd.DataFrame) -> dict[str, Any]:
    """Audit whether pre-dose asOf temporal validity can be proven for a dataset."""
    has_as_of = any(col in df.columns for col in ("asOf", "as_of", "as_of_datetime"))
    negative_elapsed_count = 0
    if "time_since_last_dose" in df.columns:
        num = pd.to_numeric(df["time_since_last_dose"], errors="coerce")
        negative_elapsed_count = int((num < 0).sum())

    unverified_features = [
        spec.name
        for spec in FEATURE_SPECS_V1
        if spec.temporal_validity != "VERIFIED_AT_PREDICTION_TIME"
    ]

    flags: list[str] = []
    if not has_as_of:
        flags.append(
            "Dataset lacks an explicit asOf prediction timestamp; pre-dose temporal validity "
            "of pre-computed historical features cannot be verified."
        )
    if negative_elapsed_count > 0:
        flags.append(
            f"'time_since_last_dose' has {negative_elapsed_count} negative values, providing "
            "empirical evidence of post-scheduled_datetime event timing."
        )

    return {
        "schema_version": FEATURE_SCHEMA_VERSION,
        "as_of_timestamp_present": has_as_of,
        "can_prove_leakage_free": bool(has_as_of and negative_elapsed_count == 0),
        "negative_time_since_last_dose_count": negative_elapsed_count,
        "unverified_features": unverified_features,
        "excluded_leakage_columns": sorted(ALL_EXCLUDED_INPUT_COLUMNS),
        "flags": flags,
    }
