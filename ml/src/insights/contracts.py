"""Pydantic contracts for the Weekly Health Insights feature.

These models follow the same envelope pattern used throughout the project (see
`src.symptoms.contracts`). All request models enforce `extra="forbid"` so only
the minimal, consented, pseudonymous payload reaches the service.
"""

from __future__ import annotations

from datetime import date, datetime, time, timezone
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from src.insights.metrics import MetricVerifier
from src.symptoms.constants import (
    DEFAULT_MODEL_VERSION,
    SERVICE_VERSION,
    UrgencyLevel,
)


def _to_utc_datetime(value: datetime | date, *, end_of_day: bool = False) -> datetime:
    """Normalize a date or datetime to timezone-aware UTC datetime for period comparison."""
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)
    t = time.max if end_of_day else time.min
    return datetime.combine(value, t, tzinfo=timezone.utc)


def _validate_optional_period(
    week_start: datetime | date | None,
    week_end: datetime | date | None,
) -> None:
    if (week_start is None) != (week_end is None):
        raise ValueError("Both 'weekStart' and 'weekEnd' must be provided together.")
    if week_start is not None and week_end is not None:
        start_dt = _to_utc_datetime(week_start, end_of_day=False)
        end_dt = _to_utc_datetime(week_end, end_of_day=True)
        if start_dt >= end_dt:
            raise ValueError("'weekStart' must be earlier than 'weekEnd'.")


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------


class WeeklyInsightsRequest(BaseModel):
    """Request payload for `POST /internal/v1/insights/weekly`."""

    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    rangerId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    rangerPseudonym: Optional[str] = Field(default=None, min_length=1, max_length=64)
    weekStart: datetime | date = Field(
        ..., description="ISO-8601 start of the reporting week (inclusive)."
    )
    weekEnd: datetime | date = Field(
        ..., description="ISO-8601 end of the reporting week (inclusive)."
    )
    timezone: str = Field(
        default="UTC",
        min_length=2,
        max_length=64,
        description="IANA timezone identifier, e.g. 'America/New_York'.",
    )
    eligibleDoses: int = Field(..., ge=0)
    takenDoses: int = Field(..., ge=0)
    missedDoses: int = Field(..., ge=0)
    skippedDoses: int = Field(..., ge=0)
    missedStreak: Optional[int] = Field(default=None, ge=0)
    symptomCount: Optional[int] = Field(default=None, ge=0)
    averageSeverity: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    appointmentCount: Optional[int] = Field(default=None, ge=0)
    upcomingAppointmentCount: Optional[int] = Field(default=None, ge=0)
    dailyAdherence: List[Any] = Field(default_factory=list, max_length=100)
    symptomTrends: List[Any] = Field(default_factory=list, max_length=100)
    topReminderPatterns: List[Any] = Field(default_factory=list, max_length=100)
    consentFlags: Optional[dict[str, Any]] = Field(default=None)

    @property
    def effective_appointment_count(self) -> Optional[int]:
        if self.upcomingAppointmentCount is not None:
            return self.upcomingAppointmentCount
        return self.appointmentCount

    @model_validator(mode="after")
    def _validate_period_and_counts(self) -> "WeeklyInsightsRequest":
        if not self.rangerId and not self.rangerPseudonym:
            raise ValueError("Either 'rangerId' or 'rangerPseudonym' must be provided.")
        _validate_optional_period(self.weekStart, self.weekEnd)
        MetricVerifier.validate_counts(
            eligible=self.eligibleDoses,
            taken=self.takenDoses,
            missed=self.missedDoses,
            skipped=self.skippedDoses,
        )
        return self


class SymptomRiskRequest(BaseModel):
    """Request payload for `POST /internal/v1/insights/symptom-risk`."""

    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    rangerId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    weekStart: Optional[datetime | date] = Field(default=None)
    weekEnd: Optional[datetime | date] = Field(default=None)
    timezone: str = Field(default="UTC", min_length=2, max_length=64)
    symptomTrends: List[Any] = Field(default_factory=list, max_length=100)
    trends: List[Any] = Field(default_factory=list, max_length=100)
    assessmentIds: List[str] = Field(default_factory=list, max_length=100)

    @property
    def combined_trends(self) -> List[Any]:
        return self.symptomTrends if self.symptomTrends else self.trends

    @model_validator(mode="after")
    def _validate_period(self) -> "SymptomRiskRequest":
        _validate_optional_period(self.weekStart, self.weekEnd)
        return self


class RoutineTipsRequest(BaseModel):
    """Request payload for `POST /internal/v1/insights/routine-tips`."""

    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    rangerId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    weekStart: Optional[datetime | date] = Field(default=None)
    weekEnd: Optional[datetime | date] = Field(default=None)
    timezone: str = Field(default="UTC", min_length=2, max_length=64)
    dailyAdherence: List[Any] = Field(default_factory=list, max_length=100)
    topReminderPatterns: List[Any] = Field(default_factory=list, max_length=100)
    adherence7dPct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    adherence30dPct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    peakMissHours: List[int] = Field(default_factory=list, max_length=24)

    @model_validator(mode="after")
    def _validate_period(self) -> "RoutineTipsRequest":
        _validate_optional_period(self.weekStart, self.weekEnd)
        return self


# ---------------------------------------------------------------------------
# Response envelope models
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
    """Payload returned in the `data` section of the weekly insights envelope."""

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


class SymptomRiskData(BaseModel):
    """Response payload for symptom-risk insights."""

    model_config = ConfigDict(extra="forbid")

    observations: List[str] = Field(default_factory=list, max_length=10)
    urgentFlag: bool = False
    urgency: UrgencyLevel = UrgencyLevel.ROUTINE
    uncertainty: str = Field(..., min_length=1, max_length=500)
    model: str = Field(..., min_length=1, max_length=64)
    promptVersion: str = Field(..., min_length=1, max_length=64)
    generatedAt: datetime
    reportVersion: str = Field(..., min_length=1, max_length=32)
    fallback: bool = False


class SymptomRiskEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data: SymptomRiskData
    meta: WeeklyInsightsMeta


class RoutineTipsData(BaseModel):
    """Response payload for routine-tips insights."""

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


# ---------------------------------------------------------------------------
# Structured LLM output models (validated via OpenAIClient.generate_json)
# ---------------------------------------------------------------------------


class WeeklyInsightsLLMOutput(BaseModel):
    """Expected structured JSON output from the LLM for weekly summary."""

    model_config = ConfigDict(extra="ignore")

    summary: str = Field(..., min_length=5, max_length=2000)
    highlights: List[str] = Field(default_factory=list, max_length=10)
    symptomObservations: List[str] = Field(default_factory=list, max_length=10)
    tips: List[str] = Field(default_factory=list, max_length=10)
    urgentFlag: bool = False


class SymptomRiskLLMOutput(BaseModel):
    """Expected structured JSON output from the LLM for symptom-risk insights."""

    model_config = ConfigDict(extra="ignore")

    observations: List[str] = Field(default_factory=list, max_length=10)
    urgentFlag: bool = False
    urgency: Optional[UrgencyLevel] = None
    uncertainty: Optional[str] = Field(default=None, min_length=5, max_length=500)


class RoutineTipsLLMOutput(BaseModel):
    """Expected structured JSON output from the LLM for routine-tips insights."""

    model_config = ConfigDict(extra="ignore")

    tips: List[str] = Field(..., min_length=1, max_length=10)
    urgentFlag: bool = False
