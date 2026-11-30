"""Versioned constants, enums, and safety bounds for the Symptom Checker."""

from __future__ import annotations

from enum import Enum


class UrgencyLevel(str, Enum):
    """Conservative triage urgency levels aligned with packages/contracts/v1."""

    EMERGENCY = "EMERGENCY"
    URGENT = "URGENT"
    ROUTINE = "ROUTINE"
    SELF_CARE = "SELF_CARE"
    UNCERTAIN = "UNCERTAIN"


# Strict precedence for clinical escalation (UNCERTAIN handled separately)
URGENCY_PRECEDENCE: dict[UrgencyLevel, int] = {
    UrgencyLevel.EMERGENCY: 4,
    UrgencyLevel.URGENT: 3,
    UrgencyLevel.ROUTINE: 2,
    UrgencyLevel.SELF_CARE: 1,
}


class AssessmentStatus(str, Enum):
    """Execution status of a symptom assessment."""

    COMPLETED = "COMPLETED"
    UNCERTAIN = "UNCERTAIN"
    FALLBACK = "FALLBACK"
    UNAVAILABLE = "UNAVAILABLE"


class ErrorCode(str, Enum):
    """Stable internal intelligence error codes (ADYA.md & envelope.schema.json)."""

    VALIDATION_ERROR = "VALIDATION_ERROR"
    UNAUTHORIZED = "UNAUTHORIZED"
    FORBIDDEN = "FORBIDDEN"
    MODEL_UNAVAILABLE = "MODEL_UNAVAILABLE"
    LLM_UNAVAILABLE = "LLM_UNAVAILABLE"
    RATE_LIMITED = "RATE_LIMITED"
    TIMEOUT = "TIMEOUT"
    INTERNAL_ERROR = "INTERNAL_ERROR"


SERVICE_VERSION: str = "1.0.0"
DEFAULT_RULESET_VERSION: str = "triage-rules-v1"
DEFAULT_CATALOG_VERSION: str = "symptom-catalog-v1"
DEFAULT_MODEL_VERSION: str = "triage-v1"

NON_DIAGNOSTIC_DISCLAIMER: str = (
    "This guidance is informational triage support only and is NOT a medical diagnosis. "
    "It does not replace evaluation by a qualified clinician. Seek emergency medical care "
    "immediately if you experience severe or rapidly worsening symptoms."
)

ALLOWED_AGE_BANDS: frozenset[str] = frozenset(
    {"under_18", "18_34", "35_49", "50_64", "65_plus", "unknown"}
)

MAX_SYMPTOM_ENTRIES: int = 20
MAX_REQUEST_BYTES: int = 65_536
MAX_SYMPTOM_NAME_LENGTH: int = 120
MAX_SYMPTOM_CODE_LENGTH: int = 60
MAX_NOTES_LENGTH: int = 1000
MAX_DURATION_MINUTES: int = 525_600  # 1 year

# Measurement domain bounds matching Express apps/api/src/modules/symptoms/symptoms.schema.js
MEASUREMENT_BOUNDS: dict[str, tuple[float, float, str]] = {
    "temperatureC": (30.0, 45.0, "degC"),
    "heartRateBpm": (20.0, 300.0, "bpm"),
    "systolicBp": (40.0, 300.0, "mmHg"),
    "diastolicBp": (20.0, 200.0, "mmHg"),
    "spo2Pct": (50.0, 100.0, "%"),
    "respiratoryRate": (4.0, 60.0, "breaths/min"),
}
