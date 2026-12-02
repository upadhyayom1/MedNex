"""Deterministic symptom triage engine, urgency assignment, and guidance."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Mapping, Sequence

from src.symptoms.catalog import SymptomCatalog
from src.symptoms.constants import (
    DEFAULT_MODEL_VERSION,
    NON_DIAGNOSTIC_DISCLAIMER,
    SERVICE_VERSION,
    URGENCY_PRECEDENCE,
    AssessmentStatus,
    UrgencyLevel,
)
from src.symptoms.contracts import (
    ConsentedContext,
    PossibleExplanationItem,
    ResponseMeta,
    RuleHitDetail,
    SymptomAssessEnvelope,
    SymptomAssessmentData,
    SymptomAssessRequest,
    SymptomEntryInput,
)
from src.symptoms.explanations_kb import EducationalKnowledgeBase
from src.symptoms.normalization import NormalizationResult, normalize_symptom_entries
from src.symptoms.gemini_client import GeminiClient, build_minimized_symptom_context
from src.symptoms.safety_rules import RuleEvaluationOutcome, SafetyRules


def escalate_urgency(current: UrgencyLevel, candidate: UrgencyLevel) -> UrgencyLevel:
    """Ensure urgency only moves upward along EMERGENCY > URGENT > ROUTINE > SELF_CARE."""
    if current == UrgencyLevel.UNCERTAIN or candidate == UrgencyLevel.UNCERTAIN:
        if current in URGENCY_PRECEDENCE:
            return current
        if candidate in URGENCY_PRECEDENCE:
            return candidate
        return UrgencyLevel.UNCERTAIN
    if URGENCY_PRECEDENCE[candidate] > URGENCY_PRECEDENCE[current]:
        return candidate
    return current


def build_deterministic_guidance(
    urgency: UrgencyLevel,
    rule_outcome: RuleEvaluationOutcome,
    norm_result: NormalizationResult,
) -> tuple[str, str | None]:
    """Generate safe, non-diagnostic guidance and seekCareWithin window."""
    if urgency == UrgencyLevel.EMERGENCY:
        lead = (
            rule_outcome.triggered_rules[0].escalation_guidance
            if rule_outcome.triggered_rules
            else "Emergency warning signs detected. Seek emergency medical care immediately."
        )
        guidance = (
            f"{lead} Contact local emergency services or go to the nearest emergency "
            "department without delay. Do not stop or change prescribed medications unless "
            "instructed by a clinician."
        )
        return guidance, "Immediately"

    if urgency == UrgencyLevel.URGENT:
        lead = (
            rule_outcome.triggered_rules[0].escalation_guidance
            if rule_outcome.triggered_rules
            else "Concerning symptoms detected that warrant prompt medical attention."
        )
        guidance = (
            f"{lead} Arrange same-day evaluation with a qualified healthcare clinician or "
            "urgent care service. Seek emergency care immediately if new severe symptoms develop."
        )
        return guidance, "Within a few hours (same day)"

    if urgency == UrgencyLevel.UNCERTAIN:
        issue_summary = "; ".join(i.code for i in norm_result.quality_issues if i.blocking_uncertainty)
        suffix = f" ({issue_summary})" if issue_summary else ""
        guidance = (
            f"Unable to determine a safe urgency category due to incomplete, unsupported, or "
            f"contradictory symptom details{suffix}. Please verify symptom entries or contact a "
            "qualified healthcare professional for assessment, especially if symptoms feel severe or worsen."
        )
        return guidance, "Consult a clinician if symptoms persist or worsen"

    if urgency == UrgencyLevel.ROUTINE:
        guidance = (
            "Your reported symptoms do not trigger configured emergency or urgent red-flag rules, "
            "but warrant a routine evaluation with a healthcare professional. Monitor for changes "
            "and seek prompt or emergency care if symptoms worsen."
        )
        return guidance, "Within 24-72 hours if persisting or worsening"

    # SELF_CARE
    guidance = (
        "Based on the limited mild symptoms reported, no configured red-flag rules were triggered. "
        "General rest, hydration, and symptom monitoring may be appropriate, though this does not "
        "rule out underlying medical conditions. Contact a clinician if symptoms persist or worsen, "
        "and do not adjust prescribed medications without professional advice."
    )
    return guidance, "If symptoms persist beyond 48 hours or worsen"


class TriageService:
    """Deterministic symptom normalization, red-flag evaluation, and urgency service."""

    def __init__(
        self,
        catalog: SymptomCatalog | None = None,
        safety_rules: SafetyRules | None = None,
        knowledge_base: EducationalKnowledgeBase | None = None,
        gemini_client: GeminiClient | None = None,
        enable_llm: bool = False,
    ) -> None:
        self.catalog = catalog or SymptomCatalog.from_json()
        self.safety_rules = safety_rules or SafetyRules.from_json()
        self.knowledge_base = knowledge_base or EducationalKnowledgeBase.from_json()
        self.gemini_client = gemini_client
        self.enable_llm = enable_llm

    def normalize_symptoms(
        self,
        entries: Sequence[SymptomEntryInput | Mapping[str, Any]],
        *,
        locale: str = "en-US",
        consented_context: ConsentedContext | None = None,
    ) -> NormalizationResult:
        """Normalize incoming symptom entries and assess input quality."""
        return normalize_symptom_entries(
            entries,
            catalog=self.catalog,
            locale=locale,
            consented_context=consented_context,
        )

    def assign_urgency(
        self,
        norm_result: NormalizationResult,
        rule_outcome: RuleEvaluationOutcome,
    ) -> UrgencyLevel:
        """Assign urgency enforcing EMERGENCY > URGENT > ROUTINE > SELF_CARE and UNCERTAIN."""
        # 1. Triggered red-flag rules ALWAYS dominate
        if rule_outcome.highest_urgency is not None:
            urgency = rule_outcome.highest_urgency
            if urgency == UrgencyLevel.EMERGENCY:
                return UrgencyLevel.EMERGENCY
            if urgency == UrgencyLevel.URGENT:
                return UrgencyLevel.URGENT
        else:
            urgency = UrgencyLevel.SELF_CARE

        # 2. Missing, contradictory, empty, or unsupported inputs cannot receive confident SELF_CARE
        if norm_result.has_blocking_uncertainty:
            return UrgencyLevel.UNCERTAIN

        # 3. Routine criteria for complete, supported non-red-flag entries
        entries = norm_result.normalized_entries
        if not entries:
            return UrgencyLevel.UNCERTAIN

        max_severity = max(e.severity for e in entries)
        max_duration = max((e.duration_minutes or 0) for e in entries)
        distinct_codes = {e.canonical_code for e in entries if e.canonical_code}

        moderate_vital = any(
            (e.measured_values.get("temperatureC", 37.0) >= 38.0)
            or (e.measured_values.get("spo2Pct", 98.0) < 95.0)
            or (e.measured_values.get("heartRateBpm", 75.0) >= 110.0)
            or (e.measured_values.get("systolicBp", 120.0) >= 160.0)
            for e in entries
        )

        if (
            max_severity >= 5
            or max_duration >= 2880
            or moderate_vital
            or len(distinct_codes) >= 3
        ):
            urgency = escalate_urgency(urgency, UrgencyLevel.ROUTINE)

        return urgency

    def possible_explanations(
        self,
        norm_result: NormalizationResult,
        rule_outcome: RuleEvaluationOutcome,
        urgency: UrgencyLevel,
    ) -> list[PossibleExplanationItem]:
        """Return curated, non-diagnostic educational possibilities without altering urgency."""
        items: list[PossibleExplanationItem] = []
        seen_labels: set[str] = set()

        def _append_unique(item: PossibleExplanationItem) -> None:
            if item.label not in seen_labels and len(items) < 5:
                seen_labels.add(item.label)
                items.append(item)

        for rule in rule_outcome.triggered_rules:
            _append_unique(
                PossibleExplanationItem(
                    label=f"{rule.explanation_code.replace('_', ' ').title()} (not a diagnosis)",
                    note=rule.description,
                )
            )

        if urgency == UrgencyLevel.UNCERTAIN and not items:
            _append_unique(
                PossibleExplanationItem(
                    label="Limited educational context available (not a diagnosis)",
                    note=(
                        "Reliable educational possibilities cannot be provided when symptom entries "
                        "are unsupported, incomplete, or contradictory."
                    ),
                )
            )
            return items

        for entry in norm_result.normalized_entries:
            if not entry.is_supported or entry.canonical_code is None:
                continue
            for kb_item in self.knowledge_base.lookup(entry.canonical_code):
                _append_unique(kb_item)

        if not items:
            _append_unique(
                PossibleExplanationItem(
                    label="No curated educational summary available for this symptom entry (not a diagnosis)",
                    note="Please discuss your symptoms with a qualified healthcare clinician.",
                )
            )
        return items

    def assess(
        self,
        request: SymptomAssessRequest | Mapping[str, Any],
        *,
        now_utc: datetime | None = None,
    ) -> SymptomAssessEnvelope:
        """Execute the full deterministic 10-step symptom assessment pipeline."""
        req = (
            request
            if isinstance(request, SymptomAssessRequest)
            else SymptomAssessRequest.model_validate(dict(request))
        )

        norm_result = self.normalize_symptoms(
            req.entries,
            locale=req.locale,
            consented_context=req.consentedContext,
        )
        rule_outcome = self.safety_rules.detect_red_flags(norm_result)
        urgency = self.assign_urgency(norm_result, rule_outcome)
        det_explanations = self.possible_explanations(norm_result, rule_outcome, urgency)
        det_guidance, seek_care_within = build_deterministic_guidance(
            urgency, rule_outcome, norm_result
        )

        generated_at = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
        explanations = det_explanations
        guidance = det_guidance
        status = (
            AssessmentStatus.UNCERTAIN
            if urgency == UrgencyLevel.UNCERTAIN
            else AssessmentStatus.COMPLETED
        )
        used_llm_fallback = False
        prompt_version: str | None = None
        model_version = DEFAULT_MODEL_VERSION

        # Safety precheck: NEVER delay EMERGENCY, URGENT, or UNCERTAIN on LLM calls
        if (
            self.enable_llm
            and self.gemini_client is not None
            and urgency in (UrgencyLevel.ROUTINE, UrgencyLevel.SELF_CARE)
        ):
            minimized = build_minimized_symptom_context(norm_result, rule_outcome, urgency)
            llm_res = self.gemini_client.generate_structured(minimized)
            if llm_res.succeeded and llm_res.payload is not None:
                candidate = SymptomAssessmentData(
                    assessmentId=req.assessmentId,
                    priorAssessmentId=req.priorAssessmentId,
                    inputSymptomIds=[e.id for e in req.entries],
                    urgency=urgency,
                    possibleExplanations=llm_res.payload.possibleExplanations,
                    guidance=llm_res.payload.guidance,
                    ruleHits=rule_outcome.rule_ids,
                    disclaimer=NON_DIAGNOSTIC_DISCLAIMER,
                    seekCareWithin=seek_care_within,
                    rulesetVersion=rule_outcome.ruleset_version,
                    generatedAt=generated_at,
                    status=status,
                )
                if not self.safety_rules.validate_output(candidate, norm_result, rule_outcome):
                    explanations = llm_res.payload.possibleExplanations
                    guidance = llm_res.payload.guidance
                    prompt_version = llm_res.prompt_version
                    model_version = llm_res.model_identifier or DEFAULT_MODEL_VERSION
                else:
                    used_llm_fallback = True
                    status = AssessmentStatus.FALLBACK
            else:
                used_llm_fallback = True
                status = AssessmentStatus.FALLBACK

        rule_hit_details = [
            RuleHitDetail(
                ruleId=r.rule_id,
                urgency=r.urgency,
                explanationCode=r.explanation_code,
                description=r.description,
            )
            for r in rule_outcome.triggered_rules
        ]

        data = SymptomAssessmentData(
            assessmentId=req.assessmentId,
            priorAssessmentId=req.priorAssessmentId,
            inputSymptomIds=[e.id for e in req.entries],
            urgency=urgency,
            possibleExplanations=explanations,
            guidance=guidance,
            ruleHits=rule_outcome.rule_ids,
            ruleHitDetails=rule_hit_details,
            disclaimer=NON_DIAGNOSTIC_DISCLAIMER,
            seekCareWithin=seek_care_within,
            rulesetVersion=rule_outcome.ruleset_version,
            generatedAt=generated_at,
            status=status,
            usedLlmFallback=used_llm_fallback,
        )

        self.safety_rules.assert_valid_output(data, norm_result, rule_outcome)

        meta = ResponseMeta(
            requestId=req.requestId,
            serviceVersion=SERVICE_VERSION,
            rulesetVersion=rule_outcome.ruleset_version,
            modelVersion=model_version,
            promptVersion=prompt_version,
        )
        return SymptomAssessEnvelope(data=data, meta=meta)
