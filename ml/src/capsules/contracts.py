"""Strict Pydantic v2 contracts for POST /internal/v1/capsules/explain."""

from __future__ import annotations

from datetime import datetime
import re
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.capsules.constants import CAPSULE_PROMPT_VERSION
from src.symptoms.contracts import ResponseMeta

_LOCALE_RE = re.compile(r"^[a-zA-Z]{2}(?:-[a-zA-Z0-9]{2,8})?$")


def _clean_required(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"'{field_name}' must not be blank.")
    return cleaned


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned if cleaned else None


class CapsuleInput(BaseModel):
    """Minimized user-entered capsule details supplied by Express."""

    model_config = ConfigDict(extra="forbid")

    id: Optional[str] = Field(default=None, min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=120)
    strength: Optional[str] = Field(default=None, max_length=40)
    unit: Optional[str] = Field(default=None, max_length=40)
    dosageInstructions: Optional[str] = Field(default=None, max_length=400)
    route: Optional[str] = Field(default=None, max_length=40)
    scheduleSummary: Optional[str] = Field(default=None, max_length=200)
    timing: Optional[str] = Field(default=None, max_length=200)
    purpose: Optional[str] = Field(default=None, max_length=200)
    verifiedFacts: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("name")
    @classmethod
    def _validate_name(cls, v: str) -> str:
        return _clean_required(v, "name")

    @field_validator("strength", "unit", "dosageInstructions", "route", "scheduleSummary", "timing", "purpose")
    @classmethod
    def _clean_optionals(cls, v: str | None) -> str | None:
        return _clean_optional(v)


class CapsuleExplainRequest(BaseModel):
    """Request payload for POST /internal/v1/capsules/explain."""

    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    capsule: CapsuleInput
    locale: str = Field(default="en-US", min_length=2, max_length=16)

    @field_validator("locale")
    @classmethod
    def _validate_locale(cls, v: str) -> str:
        cleaned = v.strip()
        if not _LOCALE_RE.match(cleaned):
            raise ValueError("Invalid locale format.")
        return cleaned


class CapsuleExplainData(BaseModel):
    """Structured explanation separating user-entered details from verified/unknown facts."""

    model_config = ConfigDict(extra="forbid")

    plainLanguageExplanation: str = Field(..., min_length=1, max_length=2500)
    routineTips: list[str] = Field(default_factory=list, max_length=8)
    knownFacts: list[str] = Field(default_factory=list, max_length=12)
    unknownFactsWarning: str = Field(..., min_length=1, max_length=800)
    userEnteredFields: list[str] = Field(default_factory=list, max_length=10)
    verifiedFacts: list[str] = Field(default_factory=list, max_length=10)
    unknownFacts: list[str] = Field(default_factory=list, max_length=10)
    cautions: list[str] = Field(default_factory=list, max_length=8)
    disclaimerRequired: bool = True
    fallback: bool = False
    model: str = Field(..., min_length=1, max_length=64)
    promptVersion: str = Field(default=CAPSULE_PROMPT_VERSION, min_length=1, max_length=64)
    generatedAt: datetime


class CapsuleExplainEnvelope(BaseModel):
    """Standard success envelope `{ data, meta }` for capsule explanation."""

    model_config = ConfigDict(extra="forbid")

    data: CapsuleExplainData
    meta: ResponseMeta


class CapsuleExplainLLMOutput(BaseModel):
    """Structured JSON schema expected from OpenAIClient.generate_json()."""

    model_config = ConfigDict(extra="ignore")

    plainLanguageExplanation: str = Field(..., min_length=10, max_length=2000)
    routineTips: list[str] = Field(default_factory=list, max_length=6)
    cautions: list[str] = Field(default_factory=list, max_length=6)
    unknownFactsWarning: Optional[str] = Field(default=None, min_length=10, max_length=500)
