"""Versioned, deterministic safety and red-flag rules engine."""

from __future__ import annotations

from dataclasses import dataclass, field
import json
from pathlib import Path
import re
from typing import Any

from src.symptoms.constants import URGENCY_PRECEDENCE, UrgencyLevel
from src.symptoms.normalization import NormalizationResult, NormalizedSymptom

DEFAULT_RULES_PATH: Path = Path(__file__).resolve().parent / "data" / "red_flag_rules_v1.json"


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
