"""Central configuration and dataset schema constants for Missed-Dose ML."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

ML_ROOT: Path = Path(__file__).resolve().parent.parent
DATA_RAW_DIR: Path = ML_ROOT / "data" / "raw"
DATA_PROCESSED_DIR: Path = ML_ROOT / "data" / "processed"
ARTIFACTS_DIR: Path = ML_ROOT / "artifacts"
REPORTS_DIR: Path = ML_ROOT / "reports"

DEFAULT_RAW_DATASET_PATH: Path = DATA_RAW_DIR / "missed_dose.csv"
DEFAULT_DATASET_REPORT_PATH: Path = REPORTS_DIR / "dataset_report.md"

FEATURE_SCHEMA_VERSION: str = "missed_dose_features_v1"
TARGET_COLUMN: str = "target_missed_next_dose"

IDENTIFIER_COLUMNS: tuple[str, ...] = ("user_id", "medication_id")
COMPOSITE_KEY_COLUMNS: tuple[str, ...] = ("user_id", "medication_id", "scheduled_datetime")

EXPECTED_RAW_COLUMNS: tuple[str, ...] = (
    "user_id",
    "medication_id",
    "scheduled_datetime",
    "scheduled_time",
    "time_of_day",
    "day_of_week",
    "day_index",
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
    "target_missed_next_dose",
)

ALLOWED_TIME_OF_DAY: frozenset[str] = frozenset({"morning", "afternoon", "evening", "night"})
ALLOWED_DAYS_OF_WEEK: frozenset[str] = frozenset(
    {"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}
)
ALLOWED_DOSE_FREQUENCY: frozenset[str] = frozenset({"Once daily", "Twice daily", "Thrice daily"})
ALLOWED_BINARY_VALUES: frozenset[int] = frozenset({0, 1})

# Numeric domain bounds: (min_inclusive, max_inclusive) where None means unbounded
NUMERIC_BOUNDS: dict[str, tuple[float | None, float | None]] = {
    "day_index": (1, None),
    "previous_adherence": (0.0, 1.0),
    "missed_doses_last_7d": (0, None),
    "missed_doses_last_30d": (0, None),
    "snoozes_last_7d": (0, None),
    "previous_dose_delay_avg": (0.0, None),
    "time_since_last_dose": (0.0, None),
    "reminder_response_rate": (0.0, 1.0),
    "is_weekend": (0, 1),
    "recent_missed_streak": (0, None),
    "adherence_trend_7d_vs_30d": (-1.0, 1.0),
    "target_missed_next_dose": (0, 1),
}

# Columns that may legitimately be missing (e.g., cold-start / no prior history)
ALLOWED_NULLABLE_COLUMNS: frozenset[str] = frozenset(
    {
        "previous_adherence",
        "previous_dose_delay_avg",
        "time_since_last_dose",
        "reminder_response_rate",
        "adherence_trend_7d_vs_30d",
    }
)


@dataclass(frozen=True)
class ValidationConfig:
    """Configuration for raw dataset validation."""

    require_exact_columns: bool = True
    allow_missing_in_nullable_cols: bool = True
    max_missing_fraction: float = 0.25
    check_temporal_consistency: bool = True
