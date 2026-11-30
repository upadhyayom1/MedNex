"""Strict Pydantic v2 request/response contracts for POST /internal/v1/assistant/respond."""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.assistant.constants import (
    ASSISTANT_PROMPT_VERSION,
    MAX_ASSESSMENTS_CONTEXT,
    MAX_CAPSULES_CONTEXT,
    MAX_INSIGHTS_CONTEXT,
    MAX_PRIOR_TURNS,
    MAX_QUESTION_LENGTH,
    MAX_SYMPTOMS_CONTEXT,
    MAX_TURN_CONTENT_LENGTH,
    MAX_VERIFIED_SOURCES,
    Answerability,
    ConfidenceLevel,
    SafetyCategory,
)
from src.symptoms.contracts import ResponseMeta

_LOCALE_RE = re.compile(r"^[a-zA-Z]{2}(?:-[a-zA-Z0-9]{2,8})?$")


def _strip_required(v: str, field_name: str) -> str:
    cleaned = v.strip()
    if not cleaned:
        raise ValueError(f"'{field_name}' must not be blank.")
    return cleaned


class ConversationTurn(BaseModel):
    """Bounded prior conversation turn."""

    model_config = ConfigDict(extra="forbid")

    role: Literal["USER", "ASSISTANT"]
    content: str = Field(..., min_length=1, max_length=MAX_TURN_CONTENT_LENGTH)

    @field_validator("role", mode="before")
    @classmethod
    def _normalize_role(cls, v: Any) -> Any:
        if isinstance(v, str):
            return v.strip().upper()
        return v

    @field_validator("content")
    @classmethod
    def _clean_content(cls, v: str) -> str:
        return _strip_required(v, "content")


class CapsuleContextItem(BaseModel):
    """Minimized capsule context supplied by Express."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1, max_length=120)
    strength: str | None = Field(default=None, max_length=40)
    unit: str | None = Field(default=None, max_length=40)
    dosageInstructions: str | None = Field(default=None, max_length=300)
    route: str | None = Field(default=None, max_length=40)


class SymptomContextItem(BaseModel):
    """Minimized recent symptom summary supplied by Express."""

    model_config = ConfigDict(extra="forbid")

    symptomName: str = Field(..., min_length=1, max_length=120)
    severity: int = Field(..., ge=1, le=10)
    startedAt: str | None = Field(default=None, max_length=64)


class SymptomAssessmentSummaryItem(BaseModel):
    """Minimized prior symptom assessment summary supplied by Express."""

    model_config = ConfigDict(extra="forbid")

    assessmentId: str = Field(..., min_length=1, max_length=64)
    urgency: str = Field(..., min_length=1, max_length=32)
    ruleHits: list[str] = Field(default_factory=list, max_length=20)
    generatedAt: str | None = Field(default=None, max_length=64)


class WeeklyInsightSummaryItem(BaseModel):
    """Minimized weekly insight summary supplied by Express."""

    model_config = ConfigDict(extra="forbid")

    weekStart: str = Field(..., min_length=1, max_length=32)
    weekEnd: str = Field(..., min_length=1, max_length=32)
    summary: str = Field(..., min_length=1, max_length=600)
    urgentFlag: bool = False


class VerifiedSourceItem(BaseModel):
    """Explicitly supplied trusted medical reference snippet (when available)."""

    model_config = ConfigDict(extra="forbid")

    sourceId: str = Field(..., min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=200)
    medicineName: str | None = Field(default=None, max_length=120)
    topic: str = Field(..., min_length=1, max_length=80)
    summary: str = Field(..., min_length=1, max_length=1000)


class AssistantConsentedContext(BaseModel):
    """Consent-gated, minimized pseudonymous context (forbids PII fields)."""

    model_config = ConfigDict(extra="forbid")

    contextEnabled: bool = True
    adherence7dPct: float | None = Field(default=None, ge=0.0, le=100.0)
    adherence7d: dict[str, Any] | None = None
    capsules: list[CapsuleContextItem] = Field(default_factory=list, max_length=MAX_CAPSULES_CONTEXT)
    recentSymptoms: list[SymptomContextItem] = Field(
        default_factory=list, max_length=MAX_SYMPTOMS_CONTEXT
    )
    symptomAssessments: list[SymptomAssessmentSummaryItem] = Field(
        default_factory=list, max_length=MAX_ASSESSMENTS_CONTEXT
    )
    weeklyInsights: list[WeeklyInsightSummaryItem] = Field(
        default_factory=list, max_length=MAX_INSIGHTS_CONTEXT
    )
    verifiedSources: list[VerifiedSourceItem] = Field(
        default_factory=list, max_length=MAX_VERIFIED_SOURCES
    )


class AssistantRespondRequest(BaseModel):
    """Request contract for POST /internal/v1/assistant/respond."""

    model_config = ConfigDict(extra="forbid")

    requestId: str = Field(..., min_length=1, max_length=64)
    conversationId: str = Field(..., min_length=1, max_length=64)
    question: str = Field(..., min_length=1, max_length=MAX_QUESTION_LENGTH)
    priorTurns: list[ConversationTurn] = Field(default_factory=list, max_length=MAX_PRIOR_TURNS)
    consentedContext: AssistantConsentedContext | None = None
    locale: str = Field(default="en-US", min_length=2, max_length=16)

    @field_validator("requestId", "conversationId", "question")
    @classmethod
    def _clean_required(cls, v: str, info: Any) -> str:
        return _strip_required(v, info.field_name)

    @field_validator("locale")
    @classmethod
    def _validate_locale(cls, v: str) -> str:
        cleaned = v.strip()
        if not _LOCALE_RE.match(cleaned):
            raise ValueError(f"Invalid locale format '{v}'. Expected BCP-47 like 'en-US'.")
        return cleaned


class AssistantResponseData(BaseModel):
    """Structured response payload compatible with Express assistantRespondResponseSchema."""

    model_config = ConfigDict(extra="forbid")

    answer: str = Field(..., min_length=1, max_length=3000)
    answerability: Answerability
    safetyCategory: SafetyCategory
    confidenceLevel: ConfidenceLevel
    requiresProfessional: bool
    suggestedActions: list[str] = Field(default_factory=list, max_length=8)
    supportingInformation: list[str] = Field(default_factory=list, max_length=8)
    disclaimerRequired: bool = True
    fallback: bool = False
    model: str | None = Field(default=None, max_length=64)
    promptVersion: str = Field(default=ASSISTANT_PROMPT_VERSION, min_length=1, max_length=64)
    generatedAt: datetime

    @field_validator("generatedAt")
    @classmethod
    def _ensure_utc(cls, v: datetime) -> datetime:
        if v.tzinfo is None or v.utcoffset() is None:
            raise ValueError("'generatedAt' must be timezone-aware.")
        return v.astimezone(timezone.utc)


class AssistantRespondEnvelope(BaseModel):
    """Standard `{ data, meta }` envelope matching contracts/v1/envelope.schema.json."""

    model_config = ConfigDict(extra="forbid")

    data: AssistantResponseData
    meta: ResponseMeta
