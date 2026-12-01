"""Pydantic contracts for the Weekly Health Insights feature.

These models follow the same envelope pattern used throughout the project (see
`src.symptoms.contracts`).  All fields are strict – extra fields are forbidden
so that only the minimal, consented payload reaches the service.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from src.insights.metrics import MetricVerifier
from src.symptoms.constants import (
    SERVICE_VERSION,
    DEFAULT_MODEL_VERSION,
    DEFAULT_RULESET_VERSION,
)

# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class WeeklyInsightsRequest(BaseModel):
    """Request payload for `POST /internal/v1/insights/weekly`.

    All fields mirror the contract described in the implementation spec.  The
    FastAPI route will attach a `requestId` automatically via the common
    middleware, so it is not part of this model.
    """

    model_config = ConfigDict(extra="forbid")

    rangerId: str = Field(..., min_length=1, max_length=64)
    weekStart: datetime = Field(..., description="ISO‑8601 start of the reporting week (inclusive).")
    weekEnd: datetime = Field(..., description="ISO‑8601 end of the reporting week (inclusive).")
    timezone: str = Field(..., min_length=2, max_length=64, description="IANA timezone identifier, e.g. 'America/New_York'.")
    eligibleDoses: int = Field(..., ge=0)
    takenDoses: int = Field(..., ge=0)
    missedDoses: int = Field(..., ge=0)
    skippedDoses: int = Field(..., ge=0)
    dailyAdherence: List[Any] = Field(default_factory=list, max_length=100)
    symptomTrends: List[Any] = Field(default_factory=list, max_length=100)
    upcomingAppointmentCount: Optional[int] = Field(default=None, ge=0)
    topReminderPatterns: List[Any] = Field(default_factory=list, max_length=100)
    consentFlags: Optional[dict[str, Any]] = Field(default=None)

    @model_validator(mode="after")
    def _validate_period_and_counts(self) -> "WeeklyInsightsRequest":
        if self.weekStart >= self.weekEnd:
            raise ValueError("'weekStart' must be earlier than 'weekEnd'.")
        MetricVerifier.validate_counts(
            eligible=self.eligibleDoses,
            taken=self.takenDoses,
            missed=self.missedDoses,
            skipped=self.skippedDoses,
        )
        return self

# ---------------------------------------------------------------------------
# Response envelope models (mirroring the generic envelope used elsewhere)
# ---------------------------------------------------------------------------

class WeeklyInsightsMeta(BaseModel):
    """Metadata attached to every successful insights response."""

    model_config = ConfigDict(extra="allow")

    requestId: str = Field(..., min_length=1, max_length=64)
    serviceVersion: str = Field(default=SERVICE_VERSION, min_length=1, max_length=32)
    modelVersion: str = Field(default=DEFAULT_MODEL_VERSION, max_length=64)
    promptVersion: Optional[str] = Field(default=None, max_length=64)
    reportVersion: str = Field(..., min_length=1, max_length=32)


class WeeklyInsightsData(BaseModel):
    """Payload returned in the `data` section of the envelope.

    All string fields are free‑form but bounded to avoid excessively large
    responses.
    """

    model_config = ConfigDict(extra="forbid")

    summary: str = Field(..., min_length=1, max_length=2000)
    highlights: List[str] = Field(default_factory=list, max_length=10)
    symptomObservations: List[str] = Field(default_factory=list, max_length=10)
    tips: List[str] = Field(default_factory=list, max_length=10)
    urgentFlag: bool = False
    model: str = Field(..., min_length=1, max_length=64)
    promptVersion: str = Field(..., min_length=1, max_length=64)
    generatedAt: datetime
    reportVersion: str = Field(..., min_length=1, max_length=32)
    fallback: bool = False


class WeeklyInsightsEnvelope(BaseModel):
    """Standard success envelope `{ data, meta }` for weekly insights."""

    model_config = ConfigDict(extra="forbid")

    data: WeeklyInsightsData
    meta: WeeklyInsightsMeta

# ---------------------------------------------------------------------------
# Symptom‑risk request/response models
# ---------------------------------------------------------------------------

class SymptomRiskRequest(BaseModel):
    """Request payload for `POST /internal/v1/insights/symptom-risk`."""

    model_config = ConfigDict(extra="forbid")

    rangerId: str = Field(..., min_length=1, max_length=64)
    weekStart: datetime = Field(...)
    weekEnd: datetime = Field(...)
    timezone: str = Field(..., min_length=2, max_length=64)
    symptomTrends: List[Any] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def _validate_period(self) -> "SymptomRiskRequest":
        if self.weekStart >= self.weekEnd:
            raise ValueError("'weekStart' must be earlier than 'weekEnd'.")
        return self


class SymptomRiskData(BaseModel):
    """Response payload for symptom‑risk insights."""

    model_config = ConfigDict(extra="forbid")

    observations: List[str] = Field(default_factory=list, max_length=10)
    urgentFlag: bool = False
    model: str = Field(..., min_length=1, max_length=64)
    promptVersion: str = Field(..., min_length=1, max_length=64)
    generatedAt: datetime
    reportVersion: str = Field(..., min_length=1, max_length=32)
    fallback: bool = False


class SymptomRiskEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data: SymptomRiskData
    meta: WeeklyInsightsMeta  # reuse meta schema

# ---------------------------------------------------------------------------
# Routine‑tips request/response models
# ---------------------------------------------------------------------------

class RoutineTipsRequest(BaseModel):
    """Request payload for `POST /internal/v1/insights/routine-tips`."""

    model_config = ConfigDict(extra="forbid")

    rangerId: str = Field(..., min_length=1, max_length=64)
    weekStart: datetime = Field(...)
    weekEnd: datetime = Field(...)
    timezone: str = Field(..., min_length=2, max_length=64)
    dailyAdherence: List[Any] = Field(default_factory=list, max_length=100)
    topReminderPatterns: List[Any] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def _validate_period(self) -> "RoutineTipsRequest":
        if self.weekStart >= self.weekEnd:
            raise ValueError("'weekStart' must be earlier than 'weekEnd'.")
        return self


class RoutineTipsData(BaseModel):
    """Response payload for routine‑tips insights."""

    model_config = ConfigDict(extra="forbid")

    tips: List[str] = Field(default_factory=list, max_length=10)
    urgentFlag: bool = False
    model: str = Field(..., min_length=1, max_length=64)
    promptVersion: str = Field(..., min_length=1, max_length=64)
    generatedAt: datetime
    reportVersion: str = Field(..., min_length=1, max_length=32)
    fallback: bool = False


class RoutineTipsEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data: RoutineTipsData
    meta: WeeklyInsightsMeta
