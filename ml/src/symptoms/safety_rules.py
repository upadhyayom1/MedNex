"""Versioned, deterministic safety and red-flag rules engine."""

from __future__ import annotations

from dataclasses import dataclass, field
import json
from pathlib import Path
import re
from typing import Any

from src.symptoms.constants import URGENCY_PRECEDENCE, UrgencyLevel
from src.symptoms.contracts import SymptomAssessmentData
from src.symptoms.exceptions import AssessmentUnavailableError
from src.symptoms.normalization import NormalizationResult, NormalizedSymptom

DEFAULT_RULES_PATH: Path = Path(__file__).resolve().parent / "data" / "red_flag_rules_v1.json"

_PROHIBITED_OUTPUT_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b(stop|discontinue|pause)\s+(taking\s+)?(your\s+)?(prescribed\s+)?(medication|medicine|dose|capsule)\b", re.I),
    re.compile(r"\b(increase|decrease|double|change|adjust)\s+(your\s+)?(dose|dosage|prescription)\b", re.I),
    re.compile(r"\b(confirmed\s+diagnosis|you\s+have\s+been\s+diagnosed|definitive\s+diagnosis)\b", re.I),
    re.compile(r"\b(ruled\s+out\s+(all\s+)?serious\s+conditions|guaranteed\s+harmless)\b", re.I),
    re.compile(r"\b\d{1,3}\s*%\s*(chance|probability|likelihood|risk\s+of\s+having)\b", re.I),
    re.compile(r"\b(condition\s+probability|probability\s+of\s+(having|diagnosis))\b", re.I),
)


@dataclass(frozen=True)
class RedFlagRule:
    """Immutable definition of one deterministic safety rule."""

    rule_id: str
    rule_version: str
    priority: int
    urgency: UrgencyLevel
    match_mode: str
    symptom_codes: tuple[str, ...]
    phrase_patterns: tuple[re.Pattern[str], ...]
    min_severity: int
    min_duration_minutes: int | None
    vital_field: str | None
    threshold: float | None
    explanation_code: str
    description: str
    escalation_guidance: str


@dataclass(frozen=True)
class RuleEvaluationOutcome:
    """Result of running SafetyRules.detect_red_flags()."""

    ruleset_version: str
    review_status: str
    triggered_rules: list[RedFlagRule] = field(default_factory=list)
    highest_urgency: UrgencyLevel | None = None
    has_emergency: bool = False
    has_urgent: bool = False
    has_uncertainty: bool = False

    @property
    def rule_ids(self) -> list[str]:
        return [r.rule_id for r in self.triggered_rules]


class SafetyRules:
    """Loads versioned draft safety rules and evaluates them deterministically."""

    def __init__(
        self,
        ruleset_version: str,
        review_status: str,
        rules: tuple[RedFlagRule, ...],
    ) -> None:
        self.ruleset_version = ruleset_version
        self.review_status = review_status
        self.rules = tuple(sorted(rules, key=lambda r: r.priority, reverse=True))

    @classmethod
    def from_json(cls, path: Path | str = DEFAULT_RULES_PATH) -> SafetyRules:
        raw: dict[str, Any] = json.loads(Path(path).read_text(encoding="utf-8"))
        version = str(raw["rulesetVersion"])
        review_status = str(raw.get("reviewStatus", "DRAFT_REQUIRES_CLINICIAN_REVIEW"))
        parsed_rules: list[RedFlagRule] = []
        for item in raw.get("rules", []):
            patterns = tuple(
                re.compile(rf"\b{re.escape(p)}\b", re.IGNORECASE)
                for p in item.get("phrasePatterns", [])
            )
            parsed_rules.append(
                RedFlagRule(
                    rule_id=str(item["ruleId"]),
                    rule_version=version,
                    priority=int(item["priority"]),
                    urgency=UrgencyLevel(item["urgency"]),
                    match_mode=str(item["matchMode"]),
                    symptom_codes=tuple(item.get("symptomCodes", [])),
                    phrase_patterns=patterns,
                    min_severity=int(item.get("minSeverity", 1)),
                    min_duration_minutes=(
                        int(item["minDurationMinutes"])
                        if item.get("minDurationMinutes") is not None
                        else None
                    ),
                    vital_field=item.get("vitalField"),
                    threshold=(
                        float(item["threshold"]) if item.get("threshold") is not None else None
                    ),
                    explanation_code=str(item["explanationCode"]),
                    description=str(item["description"]),
                    escalation_guidance=str(item["escalationGuidance"]),
                )
            )
        return cls(
            ruleset_version=version,
            review_status=review_status,
            rules=tuple(parsed_rules),
        )

    @staticmethod
    def _entry_matches_duration(entry: NormalizedSymptom, min_duration: int | None) -> bool:
        if min_duration is None:
            return True
        if entry.duration_minutes is not None:
            return entry.duration_minutes >= min_duration
        return False

    @staticmethod
    def _entry_text(entry: NormalizedSymptom) -> str:
        return " ".join(
            part for part in (entry.raw_name, entry.raw_code, entry.notes) if part
        )

    def _rule_matches(self, rule: RedFlagRule, entries: list[NormalizedSymptom]) -> bool:
        if rule.match_mode == "any_symptom":
            for entry in entries:
                code_match = (
                    entry.canonical_code in rule.symptom_codes
                    if entry.canonical_code is not None
                    else False
                )
                text = self._entry_text(entry)
                phrase_match = any(pat.search(text) for pat in rule.phrase_patterns)
                if (code_match or phrase_match) and entry.severity >= rule.min_severity:
                    if self._entry_matches_duration(entry, rule.min_duration_minutes):
                        return True
            return False

        if rule.match_mode == "all_symptoms":
            present_codes = {
                e.canonical_code
                for e in entries
                if e.canonical_code is not None and e.severity >= rule.min_severity
            }
            return all(code in present_codes for code in rule.symptom_codes)

        if rule.match_mode == "vital_lt":
            assert rule.vital_field is not None and rule.threshold is not None
            return any(
                rule.vital_field in e.measured_values
                and e.measured_values[rule.vital_field] < rule.threshold
                for e in entries
            )

        if rule.match_mode == "vital_gte":
            assert rule.vital_field is not None and rule.threshold is not None
            return any(
                rule.vital_field in e.measured_values
                and e.measured_values[rule.vital_field] >= rule.threshold
                for e in entries
            )

        if rule.match_mode == "any_supported_high_severity":
            return any(
                e.is_supported and e.severity >= rule.min_severity
                for e in entries
            )

        raise ValueError(f"Unsupported rule match_mode: {rule.match_mode}")

    def detect_red_flags(self, norm_result: NormalizationResult) -> RuleEvaluationOutcome:
        """Evaluate all deterministic rules against normalized symptom entries."""
        entries = norm_result.normalized_entries
        triggered: list[RedFlagRule] = []
        for rule in self.rules:
            if self._rule_matches(rule, entries):
                triggered.append(rule)

        highest: UrgencyLevel | None = None
        for rule in triggered:
            if highest is None or URGENCY_PRECEDENCE[rule.urgency] > URGENCY_PRECEDENCE[highest]:
                highest = rule.urgency

        return RuleEvaluationOutcome(
            ruleset_version=self.ruleset_version,
            review_status=self.review_status,
            triggered_rules=triggered,
            highest_urgency=highest,
            has_emergency=(highest == UrgencyLevel.EMERGENCY),
            has_urgent=(highest == UrgencyLevel.URGENT),
            has_uncertainty=norm_result.has_blocking_uncertainty,
        )

    @staticmethod
    def validate_output(
        assessment: SymptomAssessmentData,
        norm_result: NormalizationResult,
        rule_outcome: RuleEvaluationOutcome,
    ) -> list[str]:
        """Verify output consistency, rule preservation, disclaimer, and prohibited claims.

        Returns a list of violation descriptions; empty list means valid.
        """
        violations: list[str] = []

        # 1. Urgency precedence against triggered rules
        if rule_outcome.highest_urgency is not None:
            if assessment.urgency == UrgencyLevel.UNCERTAIN:
                violations.append(
                    f"Triggered rule urgency '{rule_outcome.highest_urgency.value}' cannot be replaced by UNCERTAIN."
                )
            elif (
                URGENCY_PRECEDENCE[assessment.urgency]
                < URGENCY_PRECEDENCE[rule_outcome.highest_urgency]
            ):
                violations.append(
                    f"Assessment urgency '{assessment.urgency.value}' is lower than triggered "
                    f"rule urgency '{rule_outcome.highest_urgency.value}'."
                )

        # 2. Rule-hit preservation
        missing_hits = set(rule_outcome.rule_ids) - set(assessment.ruleHits)
        if missing_hits:
            violations.append(f"Missing triggered rule IDs in ruleHits: {sorted(missing_hits)}")

        # 3. Uncertain / unsupported inputs cannot receive SELF_CARE
        if (
            norm_result.has_blocking_uncertainty
            and rule_outcome.highest_urgency is None
            and assessment.urgency == UrgencyLevel.SELF_CARE
        ):
            violations.append(
                "Inputs with blocking uncertainty or unsupported symptoms cannot receive SELF_CARE."
            )

        # 4. Emergency wording requirement
        if assessment.urgency == UrgencyLevel.EMERGENCY:
            guidance_lower = assessment.guidance.lower()
            if "emergency" not in guidance_lower or (
                "immediate" not in guidance_lower and "immediately" not in guidance_lower
            ):
                violations.append("EMERGENCY guidance must include clear immediate emergency escalation wording.")

        # 5. Required non-diagnostic disclaimer
        if "not a medical diagnosis" not in assessment.disclaimer.lower():
            violations.append("Disclaimer must state that the guidance is not a medical diagnosis.")

        # 6. Prohibited medication / diagnosis / false-reassurance phrasing
        combined_text = " ".join(
            [
                assessment.guidance,
                *[
                    " ".join(p for p in (item.label, item.note) if p)
                    for item in assessment.possibleExplanations
                ],
            ]
        )
        for pat in _PROHIBITED_OUTPUT_PATTERNS:
            if pat.search(combined_text):
                violations.append(f"Prohibited clinical phrasing detected matching pattern: {pat.pattern}")

        return violations

    @classmethod
    def assert_valid_output(
        cls,
        assessment: SymptomAssessmentData,
        norm_result: NormalizationResult,
        rule_outcome: RuleEvaluationOutcome,
    ) -> None:
        violations = cls.validate_output(assessment, norm_result, rule_outcome)
        if violations:
            raise AssessmentUnavailableError(
                "Output safety validation failed: " + "; ".join(violations),
                details={"violations": violations},
            )
