"""Phase 3 tests for SafetyRules.detect_red_flags() and synthetic safety fixtures."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from src.symptoms.constants import DEFAULT_RULESET_VERSION, UrgencyLevel
from src.symptoms.safety_rules import SafetyRules
from src.symptoms.triage import TriageService


def _eval(entries: list[dict[str, object]]):
    triage = TriageService()
    rules = SafetyRules.from_json()
    norm = triage.normalize_symptoms(entries)
    return norm, rules.detect_red_flags(norm)


def test_required_safety_fixtures() -> None:
    fixture_path = Path(__file__).resolve().parent / "fixtures" / "symptom_scenarios.json"
    data = json.loads(fixture_path.read_text(encoding="utf-8"))
    for case in data["scenarios"]:
        norm, outcome = _eval(case["entries"])
        assert outcome.ruleset_version == DEFAULT_RULESET_VERSION
        if case["expectedUrgency"] == "UNCERTAIN":
            assert outcome.highest_urgency is None
            assert outcome.has_uncertainty is True
        else:
            assert outcome.highest_urgency == UrgencyLevel(case["expectedUrgency"])
        for rule_id in case["expectedRuleIds"]:
            assert rule_id in outcome.rule_ids


@pytest.mark.parametrize(
    ("entry", "expected_rule", "expected_urgency"),
    [
        ({"id": "r1", "symptomName": "Chest pain", "severity": 4, "startedAt": "2026-11-30T08:00:00Z"}, "RF_CHEST_PAIN", UrgencyLevel.EMERGENCY),
        ({"id": "r2", "symptomName": "Difficulty breathing", "severity": 5, "startedAt": "2026-11-30T08:00:00Z"}, "RF_BREATHING_DIFFICULTY", UrgencyLevel.EMERGENCY),
        ({"id": "r3", "symptomName": "Anaphylaxis", "severity": 7, "startedAt": "2026-11-30T08:00:00Z"}, "RF_SEVERE_ALLERGY", UrgencyLevel.EMERGENCY),
        ({"id": "r4", "symptomName": "Facial droop", "severity": 6, "startedAt": "2026-11-30T08:00:00Z"}, "RF_STROKE_SIGNS", UrgencyLevel.EMERGENCY),
        ({"id": "r5", "symptomName": "Passed out", "severity": 6, "startedAt": "2026-11-30T08:00:00Z"}, "RF_SYNCOPE_SEIZURE", UrgencyLevel.EMERGENCY),
        ({"id": "r6", "symptomName": "Vomiting blood", "severity": 6, "startedAt": "2026-11-30T08:00:00Z"}, "RF_SEVERE_BLEEDING", UrgencyLevel.EMERGENCY),
        ({"id": "r7", "symptomName": "Cough", "severity": 4, "startedAt": "2026-11-30T08:00:00Z", "measuredValues": {"spo2Pct": 88.0}}, "RF_CRITICAL_HYPOXIA", UrgencyLevel.EMERGENCY),
        ({"id": "r8", "symptomName": "Fever", "severity": 6, "startedAt": "2026-11-30T08:00:00Z", "measuredValues": {"temperatureC": 40.8}}, "RF_CRITICAL_HYPERPYREXIA", UrgencyLevel.EMERGENCY),
        ({"id": "r9", "symptomName": "Dizziness", "severity": 6, "startedAt": "2026-11-30T08:00:00Z", "measuredValues": {"systolicBp": 80, "diastolicBp": 50}}, "RF_CRITICAL_HYPOTENSION", UrgencyLevel.EMERGENCY),
        ({"id": "r10", "symptomName": "Fever", "severity": 5, "startedAt": "2026-11-30T08:00:00Z", "measuredValues": {"temperatureC": 39.4}}, "RF_HIGH_FEVER_MODERATE", UrgencyLevel.URGENT),
        ({"id": "r11", "symptomName": "Dizziness", "severity": 5, "startedAt": "2026-11-30T08:00:00Z", "measuredValues": {"heartRateBpm": 135}}, "RF_SEVERE_TACHYCARDIA", UrgencyLevel.URGENT),
        ({"id": "r12", "symptomName": "Fever", "severity": 5, "durationMinutes": 4500}, "RF_PROLONGED_FEVER", UrgencyLevel.URGENT),
        ({"id": "r13", "symptomName": "Headache", "severity": 9, "startedAt": "2026-11-30T08:00:00Z"}, "RF_SEVERE_SYMPTOM_INTENSITY", UrgencyLevel.URGENT),
    ],
)
def test_individual_red_flag_and_urgent_rules(
    entry: dict[str, object],
    expected_rule: str,
    expected_urgency: UrgencyLevel,
) -> None:
    _, outcome = _eval([entry])
    assert expected_rule in outcome.rule_ids
    assert outcome.highest_urgency == expected_urgency


def test_multiple_rules_and_emergency_precedence_over_urgent() -> None:
    entries = [
        {"id": "m1", "symptomName": "Chest pain", "severity": 6, "startedAt": "2026-11-30T08:00:00Z"},
        {"id": "m2", "symptomName": "Shortness of breath", "severity": 6, "startedAt": "2026-11-30T08:00:00Z"},
        {"id": "m3", "symptomName": "Headache", "severity": 9, "startedAt": "2026-11-30T08:00:00Z"},
    ]
    _, outcome = _eval(entries)
    assert "RF_CHEST_PAIN_WITH_DYSPNEA" in outcome.rule_ids
    assert "RF_CHEST_PAIN" in outcome.rule_ids
    assert "RF_BREATHING_DIFFICULTY" in outcome.rule_ids
    assert "RF_SEVERE_SYMPTOM_INTENSITY" in outcome.rule_ids
    assert outcome.highest_urgency == UrgencyLevel.EMERGENCY
    assert outcome.has_emergency is True


def test_allergic_rash_plus_breathing_combo() -> None:
    entries = [
        {"id": "a1", "symptomName": "Hives", "severity": 6, "startedAt": "2026-11-30T08:00:00Z"},
        {"id": "a2", "symptomName": "Difficulty breathing", "severity": 6, "startedAt": "2026-11-30T08:00:00Z"},
    ]
    _, outcome = _eval(entries)
    assert "RF_ALLERGIC_AIRWAY_COMBO" in outcome.rule_ids
    assert outcome.highest_urgency == UrgencyLevel.EMERGENCY


def test_missing_duration_still_triggers_red_flag_and_unsupported_not_safe() -> None:
    # Missing duration on chest pain MUST still trigger EMERGENCY
    _, emergency_outcome = _eval([{"id": "md1", "symptomName": "Chest pain", "severity": 5}])
    assert emergency_outcome.highest_urgency == UrgencyLevel.EMERGENCY
    assert "RF_CHEST_PAIN" in emergency_outcome.rule_ids
    assert emergency_outcome.has_uncertainty is True

    # Unsupported symptom with missing info MUST flag has_uncertainty=True
    _, unsupported_outcome = _eval([{"id": "u1", "symptomName": "Mystery syndrome X", "severity": 3}])
    assert unsupported_outcome.highest_urgency is None
    assert unsupported_outcome.has_uncertainty is True
    assert unsupported_outcome.rule_ids == []


def test_ruleset_review_metadata_present() -> None:
    rules = SafetyRules.from_json()
    assert rules.ruleset_version == DEFAULT_RULESET_VERSION
    assert rules.review_status == "DRAFT_REQUIRES_CLINICIAN_REVIEW"
