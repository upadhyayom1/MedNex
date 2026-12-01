"""Strict Pydantic v2 contracts for missed-dose prediction and model metadata HTTP endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from src.symptoms.contracts import ResponseMeta

RiskBandType = Literal["LOW", "MODERATE", "HIGH", "INSUFFICIENT_DATA"]
PredictionSourceType = Literal["MODEL", "BASELINE"]


class OccurrenceFeaturesInput(BaseModel):
    """Express/contracts v1 feature payload computed strictly as-of forecast time."""

    model_config = ConfigDict(extra="forbid")

    historyCount: int = Field(..., ge=0, le=100_000)
    takenLast7: int = Field(..., ge=0, le=1_000)
    eligibleLast7: int = Field(..., ge=0, le=1_000)
    takenLast30: int = Field(..., ge=0, le=5_000)
    eligibleLast30: int = Field(..., ge=0, le=5_000)
    consecutiveMisses: int = Field(..., ge=0, le=1_000)
    sameHourMissRate: float = Field(..., ge=0.0, le=1.0)
    sameWeekdayMissRate: float = Field(..., ge=0.0, le=1.0)
    recentSnoozes: int = Field(..., ge=0, le=1_000)
    minutesUntilDue: int = Field(..., ge=-10_080, le=525_600)
    scheduleRecentlyChanged: bool = False
    # Optional fields for richer ML alignment or as-of verification
    doseFrequency: Optional[Literal["Once daily", "Twice daily", "Thrice daily"]] = None
    reminderResponseRate: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    previousDoseDelayAvg: Optional[float] = Field(default=None, ge=0.0, le=10_080.0)
    timeSinceLastDoseHours: Optional[float] = Field(default=None, ge=0.0, le=10_000.0)
    latestFeatureEventAt: Optional[datetime] = None

    @model_validator(mode="after")
    def _validate_counts(self) -> "OccurrenceFeaturesInput":
        if self.takenLast7 > self.eligibleLast7:
            raise ValueError("'takenLast7' cannot exceed 'eligibleLast7'.")
        if self.takenLast30 > self.eligibleLast30:
            raise ValueError("'takenLast30' cannot exceed 'eligibleLast30'.")
        if self.eligibleLast7 > self.eligibleLast30:
            raise ValueError("'eligibleLast7' cannot exceed 'eligibleLast30'.")
        return self


class PredictionOccurrenceItem(BaseModel):
    """Single dose occurrence item sent for missed-dose risk estimation."""

    model_config = ConfigDict(extra="forbid")

    occurrenceId: str = Field(..., min_length=1, max_length=64)
    dueAt: datetime
    timezone: str = Field(default="UTC", min_length=2, max_length=64)
    features: OccurrenceFeaturesInput

    @field_validator("timezone")
    @classmethod
    def _validate_timezone(cls, v: str) -> str:
        cleaned = v.strip()
        try:
            ZoneInfo(cleaned)
        except (ZoneInfoNotFoundError, KeyError, ValueError) as exc:
            raise ValueError(f"Unknown IANA timezone '{cleaned}'.") from exc
        return cleaned


class MissedDoseSingleRequest(BaseModel):
    """Request for POST /internal/v1/predictions/missed-dose (flat or nested occurrence)."""

    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    asOf: datetime
    occurrence: Optional[PredictionOccurrenceItem] = None
    occurrenceId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    dueAt: Optional[datetime] = None
    timezone: Optional[str] = Field(default=None, min_length=2, max_length=64)
    features: Optional[OccurrenceFeaturesInput] = None

    def resolved_occurrence(self) -> PredictionOccurrenceItem:
        if self.occurrence is not None:
            return self.occurrence
        if self.occurrenceId and self.dueAt and self.features:
            return PredictionOccurrenceItem(
                occurrenceId=self.occurrenceId,
                dueAt=self.dueAt,
                timezone=self.timezone or "UTC",
                features=self.features,
            )
        raise ValueError(
            "Provide either 'occurrence' or flat ('occurrenceId', 'dueAt', 'features')."
        )

    @model_validator(mode="after")
    def _validate_shape(self) -> "MissedDoseSingleRequest":
        self.resolved_occurrence()
        return self


class MissedDoseBatchRequest(BaseModel):
    """Request for POST /internal/v1/predictions/missed-dose/batch (max 100 occurrences)."""

    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    asOf: datetime
    occurrences: list[PredictionOccurrenceItem] = Field(..., min_length=1, max_length=100)


class ExplainPredictionRequest(BaseModel):
    """Request for POST /internal/v1/predictions/explain."""

    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    asOf: datetime
    occurrenceId: str = Field(..., min_length=1, max_length=64)
    dueAt: datetime
    timezone: str = Field(default="UTC", min_length=2, max_length=64)
    features: OccurrenceFeaturesInput
    storedPrediction: Optional[dict[str, Any]] = None


class PredictionFactorItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str
    description: str
    direction: Optional[str] = None


class PredictionResultItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    occurrenceId: str
    missProbability: float = Field(..., ge=0.0, le=1.0)
    riskBand: RiskBandType
    factors: list[PredictionFactorItem] = Field(default_factory=list, max_length=5)
    predictionSource: PredictionSourceType
    modelVersion: str
    featureSchemaVersion: str
    generatedAt: str
    expiresAt: str


class BatchResultItem(BaseModel):
    """Batch item supporting both success shape (Express Zod compatible) and per-item error."""

    model_config = ConfigDict(extra="forbid")

    occurrenceId: str
    status: Literal["OK", "ERROR"] = "OK"
    missProbability: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    riskBand: Optional[RiskBandType] = None
    factors: list[PredictionFactorItem] = Field(default_factory=list, max_length=5)
    predictionSource: Optional[PredictionSourceType] = None
    modelVersion: Optional[str] = None
    featureSchemaVersion: Optional[str] = None
    generatedAt: Optional[str] = None
    expiresAt: Optional[str] = None
    errorCode: Optional[str] = None
    message: Optional[str] = None


class PredictionSingleEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: PredictionResultItem
    meta: ResponseMeta


class PredictionBatchData(BaseModel):
    model_config = ConfigDict(extra="forbid")

    results: list[BatchResultItem]
    total: int
    succeeded: int
    failed: int


class PredictionBatchEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: PredictionBatchData
    meta: ResponseMeta


class PredictionExplainData(BaseModel):
    model_config = ConfigDict(extra="forbid")

    occurrenceId: str
    missProbability: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    riskBand: Optional[RiskBandType] = None
    factors: list[PredictionFactorItem] = Field(default_factory=list, max_length=5)
    predictionSource: str
    modelVersion: str
    featureSchemaVersion: str


class PredictionExplainEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: PredictionExplainData
    meta: ResponseMeta


class ModelMetadataEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data: dict[str, Any]
    meta: ResponseMeta
