"""Strict Pydantic v2 request/response contracts for Symptom Checker & Safety Engine.

Aligned with `packages/contracts/v1/internal-intelligence.examples.json`,
`packages/contracts/v1/envelope.schema.json`, and
`apps/api/src/integrations/intelligence/intelligence.client.js`.
"""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from src.symptoms.constants import (
    ALLOWED_AGE_BANDS,
    DEFAULT_MODEL_VERSION,
    DEFAULT_RULESET_VERSION,
    MAX_DURATION_MINUTES,
    MAX_NOTES_LENGTH,
    MAX_SYMPTOM_CODE_LENGTH,
    MAX_SYMPTOM_ENTRIES,
    MAX_SYMPTOM_NAME_LENGTH,
    NON_DIAGNOSTIC_DISCLAIMER,
    SERVICE_VERSION,
    AssessmentStatus,
    ErrorCode,
    UrgencyLevel,
)

_LOCALE_RE = re.compile(r"^[a-zA-Z]{2}(?:-[a-zA-Z0-9]{2,8})?$")


def _ensure_tz_aware(dt: datetime | None, field_name: str) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError(f"'{field_name}' must include a timezone offset (UTC ISO-8601).")
    return dt.astimezone(timezone.utc)


def _strip_non_empty(value: str | None, field_name: str) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"'{field_name}' must not be blank.")
    return cleaned


class MeasuredValues(BaseModel):
    """Validated vital / physiological measurements with strict domain bounds."""

    model_config = ConfigDict(extra="forbid")

    temperatureC: float | None = Field(default=None, ge=30.0, le=45.0)
    heartRateBpm: int | None = Field(default=None, ge=20, le=300)
    systolicBp: int | None = Field(default=None, ge=40, le=300)
    diastolicBp: int | None = Field(default=None, ge=20, le=200)
    spo2Pct: float | None = Field(default=None, ge=50.0, le=100.0)
    respiratoryRate: int | None = Field(default=None, ge=4, le=60)
    units: dict[str, str] | None = Field(default=None)

    @field_validator("heartRateBpm", "systolicBp", "diastolicBp", "respiratoryRate", mode="before")
    @classmethod
    def _reject_bool_or_float_int(cls, v: Any) -> Any:
        if isinstance(v, (bool, float)):
            raise ValueError("Expected an integer measurement value.")
        return v

    @model_validator(mode="after")
    def _check_blood_pressure_order(self) -> MeasuredValues:
        if (
            self.systolicBp is not None
            and self.diastolicBp is not None
            and self.systolicBp <= self.diastolicBp
        ):
            raise ValueError("'systolicBp' must be strictly greater than 'diastolicBp'.")
        return self


class ConsentedContext(BaseModel):
    """Minimized, pseudonymous consented context (no PII permitted)."""

    model_config = ConfigDict(extra="forbid")

    consentGranted: bool = True
    ageBand: str | None = None
    pregnancyPossible: bool | None = None
    chronicRespiratoryCondition: bool | None = None
    knownAllergiesFlag: bool | None = None

    @field_validator("ageBand")
    @classmethod
    def _validate_age_band(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if v not in ALLOWED_AGE_BANDS:
            raise ValueError(f"Unsupported ageBand '{v}'. Allowed: {sorted(ALLOWED_AGE_BANDS)}.")
        return v


class SymptomEntryInput(BaseModel):
    """Structured symptom entry provided by Express."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1, max_length=64)
    symptomName: str | None = Field(default=None, max_length=MAX_SYMPTOM_NAME_LENGTH)
    symptomCode: str | None = Field(default=None, max_length=MAX_SYMPTOM_CODE_LENGTH)
    severity: int = Field(..., ge=1, le=10)
    startedAt: datetime | None = None
    endedAt: datetime | None = None
    durationMinutes: int | None = Field(default=None, ge=0, le=MAX_DURATION_MINUTES)
    notes: str | None = Field(default=None, max_length=MAX_NOTES_LENGTH)
    measuredValues: MeasuredValues | None = None

    @field_validator("id")
    @classmethod
    def _validate_id(cls, v: str) -> str:
        cleaned = _strip_non_empty(v, "id")
        assert cleaned is not None
        return cleaned

    @field_validator("symptomName")
    @classmethod
    def _validate_symptom_name(cls, v: str | None) -> str | None:
        return _strip_non_empty(v, "symptomName")

    @field_validator("symptomCode")
    @classmethod
    def _validate_symptom_code(cls, v: str | None) -> str | None:
        return _strip_non_empty(v, "symptomCode")

    @field_validator("severity", mode="before")
    @classmethod
    def _validate_severity_type(cls, v: Any) -> Any:
        if isinstance(v, (bool, float)):
            raise ValueError("'severity' must be an integer between 1 and 10.")
        return v

    @field_validator("startedAt")
    @classmethod
    def _validate_started_at(cls, v: datetime | None) -> datetime | None:
        return _ensure_tz_aware(v, "startedAt")

    @field_validator("endedAt")
    @classmethod
    def _validate_ended_at(cls, v: datetime | None) -> datetime | None:
        return _ensure_tz_aware(v, "endedAt")

    @model_validator(mode="after")
    def _validate_entry_consistency(self) -> SymptomEntryInput:
        if self.symptomName is None and self.symptomCode is None:
            raise ValueError("Either 'symptomName' or 'symptomCode' must be provided.")
        if self.startedAt is not None and self.endedAt is not None and self.endedAt < self.startedAt:
            raise ValueError("'endedAt' must be on or after 'startedAt'.")
        return self


class SymptomAssessRequest(BaseModel):
    """Request contract for POST /internal/v1/symptoms/assess."""

    model_config = ConfigDict(extra="forbid")

    requestId: str = Field(..., min_length=1, max_length=64)
    assessmentId: str = Field(..., min_length=1, max_length=64)
    ageBand: str | None = None
    locale: str = Field(default="en-US", min_length=2, max_length=16)
    entries: list[SymptomEntryInput] = Field(..., min_length=1, max_length=MAX_SYMPTOM_ENTRIES)
    consentedContext: ConsentedContext | None = None
    priorAssessmentId: str | None = Field(default=None, min_length=1, max_length=64)
    asOf: datetime | None = None

    @field_validator("requestId", "assessmentId")
    @classmethod
    def _validate_non_empty_ids(cls, v: str, info: Any) -> str:
        cleaned = _strip_non_empty(v, info.field_name)
        assert cleaned is not None
        return cleaned

    @field_validator("ageBand")
    @classmethod
    def _validate_age_band(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if v not in ALLOWED_AGE_BANDS:
            raise ValueError(f"Unsupported ageBand '{v}'. Allowed: {sorted(ALLOWED_AGE_BANDS)}.")
        return v

    @field_validator("locale")
    @classmethod
    def _validate_locale(cls, v: str) -> str:
        cleaned = v.strip()
        if not _LOCALE_RE.match(cleaned):
            raise ValueError(f"Invalid locale format '{v}'. Expected BCP-47 like 'en-US'.")
        return cleaned

    @field_validator("asOf")
    @classmethod
    def _validate_as_of(cls, v: datetime | None) -> datetime | None:
        return _ensure_tz_aware(v, "asOf")


class SymptomReassessRequest(SymptomAssessRequest):
    """Request contract for POST /internal/v1/symptoms/reassess."""

    priorAssessmentId: str = Field(..., min_length=1, max_length=64)


class PossibleExplanationItem(BaseModel):
    """Educational possibility item (never a diagnosis or condition probability)."""

    model_config = ConfigDict(extra="forbid")

    label: str = Field(..., min_length=1, max_length=240)
    note: str | None = Field(default=None, max_length=500)


class RuleHitDetail(BaseModel):
    """Detailed metadata for a triggered deterministic safety rule."""

    model_config = ConfigDict(extra="forbid")

    ruleId: str = Field(..., min_length=1, max_length=64)
    urgency: UrgencyLevel
    explanationCode: str = Field(..., min_length=1, max_length=64)
    description: str = Field(..., min_length=1, max_length=500)


class SymptomAssessmentData(BaseModel):
    """Response payload inside `data` matching Express symptomAssessResponseSchema."""

    model_config = ConfigDict(extra="forbid")

    assessmentId: str = Field(..., min_length=1, max_length=64)
    priorAssessmentId: str | None = Field(default=None, max_length=64)
    inputSymptomIds: list[str] = Field(default_factory=list)
    urgency: UrgencyLevel
    possibleExplanations: list[PossibleExplanationItem] = Field(default_factory=list)
    guidance: str = Field(..., min_length=1, max_length=2000)
    ruleHits: list[str] = Field(default_factory=list)
    ruleHitDetails: list[RuleHitDetail] = Field(default_factory=list)
    disclaimer: str = Field(default=NON_DIAGNOSTIC_DISCLAIMER, min_length=1, max_length=1000)
    seekCareWithin: str | None = Field(default=None, max_length=160)
    rulesetVersion: str = Field(default=DEFAULT_RULESET_VERSION, min_length=1, max_length=64)
    generatedAt: datetime
    status: AssessmentStatus = AssessmentStatus.COMPLETED
    usedLlmFallback: bool = False

    @field_validator("generatedAt")
    @classmethod
    def _validate_generated_at(cls, v: datetime) -> datetime:
        checked = _ensure_tz_aware(v, "generatedAt")
        assert checked is not None
        return checked


class ResponseMeta(BaseModel):
    """Envelope metadata matching contracts/v1/envelope.schema.json."""

    model_config = ConfigDict(extra="allow")

    requestId: str = Field(..., min_length=1, max_length=64)
    serviceVersion: str = Field(default=SERVICE_VERSION, min_length=1, max_length=32)
    rulesetVersion: str = Field(default=DEFAULT_RULESET_VERSION, min_length=1, max_length=64)
    modelVersion: str | None = Field(default=DEFAULT_MODEL_VERSION, max_length=64)
    promptVersion: str | None = Field(default=None, max_length=64)


class SymptomAssessEnvelope(BaseModel):
    """Standard success envelope `{ data, meta }`."""

    model_config = ConfigDict(extra="forbid")

    data: SymptomAssessmentData
    meta: ResponseMeta


class ErrorDetail(BaseModel):
    """Error payload inside ErrorEnvelope."""

    model_config = ConfigDict(extra="forbid")

    code: ErrorCode
    message: str = Field(..., min_length=1, max_length=500)
    details: Any = None


class ErrorEnvelope(BaseModel):
    """Standard error envelope `{ error, requestId }`."""

    model_config = ConfigDict(extra="forbid")

    error: ErrorDetail
    requestId: str = Field(..., min_length=1, max_length=64)
