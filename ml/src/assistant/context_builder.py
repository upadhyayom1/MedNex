"""Consent-aware context minimization, bounded turn history, and cross-user isolation."""

from __future__ import annotations

from dataclasses import dataclass, field
import json
import re
from typing import Any

from src.assistant.constants import (
    MAX_PRIOR_TURNS,
    MAX_TURN_CONTENT_LENGTH,
    QuestionTopic,
)
from src.assistant.contracts import AssistantConsentedContext, ConversationTurn
from src.symptoms.exceptions import SymptomValidationError

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE = re.compile(r"(?<!\d)(?:\+?\d[\d\-\s]{8,}\d)(?!\d)")
_FORBIDDEN_ID_KEYS: frozenset[str] = frozenset(
    {"rangerid", "userid", "user_id", "ranger_id", "email", "phone", "address", "name"}
)


def _redact_pii(text: str) -> str:
    cleaned = _EMAIL_RE.sub("[redacted-email]", text)
    cleaned = _PHONE_RE.sub("[redacted-phone]", cleaned)
    return cleaned


@dataclass(frozen=True)
class MinimizedAssistantContext:
    """Strictly minimized, consent-filtered context safe to pass to OpenAI."""

    conversation_id: str
    consent_enabled: bool
    bounded_turns: list[dict[str, str]] = field(default_factory=list)
    adherence_7d_pct: float | None = None
    capsules: list[dict[str, str | None]] = field(default_factory=list)
    recent_symptoms: list[dict[str, Any]] = field(default_factory=list)
    symptom_assessments: list[dict[str, Any]] = field(default_factory=list)
    weekly_insights: list[dict[str, Any]] = field(default_factory=list)
    verified_sources: list[dict[str, str]] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    def to_prompt_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "consentEnabled": self.consent_enabled,
            "priorTurns": self.bounded_turns,
        }
        if not self.consent_enabled:
            return payload
        if self.adherence_7d_pct is not None:
            payload["adherence7dPct"] = self.adherence_7d_pct
        if self.capsules:
            payload["capsules"] = self.capsules
        if self.recent_symptoms:
            payload["recentSymptoms"] = self.recent_symptoms
        if self.symptom_assessments:
            payload["symptomAssessments"] = self.symptom_assessments
        if self.weekly_insights:
            payload["weeklyInsights"] = self.weekly_insights
        if self.verified_sources:
            payload["verifiedSources"] = self.verified_sources
        return payload


class ContextBuilder:
    """Builds minimized, isolated, consent-enforced context for AssistantService."""

    def __init__(
        self,
        *,
        max_prior_turns: int = MAX_PRIOR_TURNS,
        max_turn_chars: int = MAX_TURN_CONTENT_LENGTH,
        max_total_chars: int = 2800,
    ) -> None:
        self.max_prior_turns = max_prior_turns
        self.max_turn_chars = max_turn_chars
        self.max_total_chars = max_total_chars

    @staticmethod
    def _validate_adherence_dict(adherence_dict: dict[str, Any] | None) -> float | None:
        if adherence_dict is None:
            return None
        lowered_keys = {str(k).lower() for k in adherence_dict.keys()}
        forbidden_found = lowered_keys & _FORBIDDEN_ID_KEYS
        if forbidden_found:
            raise SymptomValidationError(
                f"Disallowed identifier or PII keys in adherence7d context: {sorted(forbidden_found)}"
            )
        pct = adherence_dict.get("adherencePct", adherence_dict.get("adherence7dPct"))
        if pct is None:
            return None
        val = float(pct)
        if not (0.0 <= val <= 100.0):
            raise SymptomValidationError("adherencePct in adherence7d must be in [0, 100].")
        return round(val, 2)

    def _bound_turns(self, turns: list[ConversationTurn]) -> list[dict[str, str]]:
        # Keep only the most recent max_prior_turns and redact accidental PII in turns
        recent = turns[-self.max_prior_turns :] if self.max_prior_turns > 0 else []
        bounded: list[dict[str, str]] = []
        for t in recent:
            content = _redact_pii(t.content)[: self.max_turn_chars]
            bounded.append({"role": t.role, "content": content})
        return bounded

    def minimize(
        self,
        *,
        conversation_id: str,
        topic: QuestionTopic,
        prior_turns: list[ConversationTurn],
        consented_context: AssistantConsentedContext | None,
    ) -> MinimizedAssistantContext:
        """Select only topic-relevant, explicitly consented context within size bounds."""
        bounded_turns = self._bound_turns(prior_turns)

        if consented_context is None or not consented_context.contextEnabled:
            return MinimizedAssistantContext(
                conversation_id=conversation_id,
                consent_enabled=False,
                bounded_turns=bounded_turns,
                notes=["User health context omitted (absent or contextEnabled=False)."],
            )

        dict_pct = self._validate_adherence_dict(consented_context.adherence7d)
        explicit_pct = consented_context.adherence7dPct
        if dict_pct is not None and explicit_pct is not None and abs(dict_pct - explicit_pct) > 1.0:
            raise SymptomValidationError(
                f"Conflicting adherence values in consentedContext ({explicit_pct} vs {dict_pct})."
            )
        adherence_pct = explicit_pct if explicit_pct is not None else dict_pct

        include_meds = topic in (
            QuestionTopic.MEDICATION_ROUTINE_GENERAL,
            QuestionTopic.MISSED_DOSE_CONSEQUENCE,
            QuestionTopic.CAPSULE_OR_SCHEDULE_CONTEXT,
            QuestionTopic.INSIGHTS_OR_ADHERENCE_EXPLANATION,
            QuestionTopic.DRUG_INTERACTION_OR_SAFETY,
        )
        include_symptoms = topic in (
            QuestionTopic.SYMPTOM_CAUSE_OR_PATTERN,
            QuestionTopic.CAPSULE_OR_SCHEDULE_CONTEXT,
            QuestionTopic.INSIGHTS_OR_ADHERENCE_EXPLANATION,
            QuestionTopic.EMERGENCY_CRISIS,
        )

        capsules = (
            [
                {
                    "name": c.name,
                    "strength": c.strength,
                    "unit": c.unit,
                    "dosageInstructions": c.dosageInstructions,
                    "route": c.route,
                }
                for c in consented_context.capsules[:10]
            ]
            if include_meds
            else []
        )

        recent_symptoms = (
            [
                {
                    "symptomName": s.symptomName,
                    "severity": s.severity,
                    "startedAt": s.startedAt,
                }
                for s in consented_context.recentSymptoms[:5]
            ]
            if include_symptoms
            else []
        )

        symptom_assessments = (
            [
                {
                    "urgency": a.urgency,
                    "ruleHits": a.ruleHits[:5],
                    "generatedAt": a.generatedAt,
                }
                for a in consented_context.symptomAssessments[:3]
            ]
            if include_symptoms
            else []
        )

        weekly_insights = (
            [
                {
                    "weekStart": w.weekStart,
                    "weekEnd": w.weekEnd,
                    "summary": _redact_pii(w.summary)[:300],
                    "urgentFlag": w.urgentFlag,
                }
                for w in consented_context.weeklyInsights[:2]
            ]
            if include_meds or include_symptoms
            else []
        )

        verified_sources = [
            {
                "sourceId": v.sourceId,
                "title": v.title,
                "summary": v.summary,
            }
            for v in consented_context.verifiedSources[:3]
        ]

        ctx = MinimizedAssistantContext(
            conversation_id=conversation_id,
            consent_enabled=True,
            bounded_turns=bounded_turns,
            adherence_7d_pct=adherence_pct if include_meds else None,
            capsules=capsules,
            recent_symptoms=recent_symptoms,
            symptom_assessments=symptom_assessments,
            weekly_insights=weekly_insights,
            verified_sources=verified_sources,
        )

        # Enforce total serialized context character budget by trimming oldest turns first
        while len(json.dumps(ctx.to_prompt_dict())) > self.max_total_chars and ctx.bounded_turns:
            trimmed = ctx.bounded_turns[1:]
            ctx = MinimizedAssistantContext(
                conversation_id=ctx.conversation_id,
                consent_enabled=ctx.consent_enabled,
                bounded_turns=trimmed,
                adherence_7d_pct=ctx.adherence_7d_pct,
                capsules=ctx.capsules,
                recent_symptoms=ctx.recent_symptoms,
                symptom_assessments=ctx.symptom_assessments,
                weekly_insights=ctx.weekly_insights,
                verified_sources=ctx.verified_sources,
                notes=ctx.notes,
            )

        return ctx
