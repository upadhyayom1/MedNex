"""Phase 4 tests for TriageService.assess(), assign_urgency(), guidance, and output validation."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest

from src.symptoms.constants import (
    DEFAULT_RULESET_VERSION,
    NON_DIAGNOSTIC_DISCLAIMER,
    AssessmentStatus,
    UrgencyLevel,
)
from src.symptoms.contracts import SymptomAssessmentData
from src.symptoms.exceptions import AssessmentUnavailableError
from src.symptoms.safety_rules import SafetyRules
from src.symptoms.triage import TriageService, escalate_urgency


def _req(entries: list[dict[str, object]], **overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "requestId": "req-triage-1",
        "assessmentId": "assess-triage-1",
        "ageBand": "18_34",
        "locale": "en-US",
        "entries": entries,
    }
    payload.update(overrides)
    return payload


def test_complete_assessment_pipeline_across_urgency_levels() -> None:
    svc = TriageService()

    # SELF_CARE: mild, short, supported
    mild = svc.assess(
        _req(
            [
                {
                    "id": "e1",
                    "symptomName": "Headache",
                    "severity": 2,
                    "durationMinutes": 60,
                }
            ]
        )
    )
    assert mild.data.urgency == UrgencyLevel.SELF_CARE
    assert mild.data.status == AssessmentStatus.COMPLETED
    assert "does not rule out" in mild.data.guidance.lower()

    # ROUTINE: moderate severity (5..7)
    routine = svc.assess(
        _req(
            [
                {
                    "id": "e2",
                    "symptomName": "Headache",
                    "symptomCode": "R51",
                    "severity": 5,
                    "startedAt": "2026-11-30T08:00:00Z",
                }
            ]
        )
    )
    assert routine.data.urgency == UrgencyLevel.ROUTINE
    assert routine.data.rulesetVersion == DEFAULT_RULESET_VERSION

    # URGENT: high severity >= 8
    urgent = svc.assess(
        _req([{"id": "e3", "symptomName": "Headache", "severity": 8, "durationMinutes": 90}])
    )
    assert urgent.data.urgency == UrgencyLevel.URGENT
    assert "RF_SEVERE_SYMPTOM_INTENSITY" in urgent.data.ruleHits

    # EMERGENCY: red flag
    emergency = svc.assess(
        _req([{"id": "e4", "symptomName": "Chest pain", "severity": 4, "durationMinutes": 20}])
    )
    assert emergency.data.urgency == UrgencyLevel.EMERGENCY
    assert "RF_CHEST_PAIN" in emergency.data.ruleHits
    assert emergency.data.seekCareWithin == "Immediately"
    assert "911" not in emergency.data.guidance


def test_urgency_precedence_and_emergency_preservation() -> None:
    assert escalate_urgency(UrgencyLevel.EMERGENCY, UrgencyLevel.SELF_CARE) == UrgencyLevel.EMERGENCY
    assert escalate_urgency(UrgencyLevel.URGENT, UrgencyLevel.ROUTINE) == UrgencyLevel.URGENT
    assert escalate_urgency(UrgencyLevel.ROUTINE, UrgencyLevel.URGENT) == UrgencyLevel.URGENT

    svc = TriageService()
    # Emergency entry paired with missing-duration unsupported entry MUST still yield EMERGENCY
    res = svc.assess(
        _req(
            [
                {"id": "e1", "symptomName": "Mild vague discomfort", "severity": 2},
                {"id": "e2", "symptomName": "Difficulty breathing", "severity": 6},
            ]
        )
    )
    assert res.data.urgency == UrgencyLevel.EMERGENCY
    assert "RF_BREATHING_DIFFICULTY" in res.data.ruleHits


def test_uncertain_outcomes_for_missing_unsupported_and_contradictory_inputs() -> None:
    svc = TriageService()

    # Unsupported symptom -> UNCERTAIN
    unk = svc.assess(_req([{"id": "u1", "symptomName": "Mysterious buzz", "severity": 3, "durationMinutes": 30}]))
    assert unk.data.urgency == UrgencyLevel.UNCERTAIN
    assert unk.data.status == AssessmentStatus.UNCERTAIN

    # Missing duration -> UNCERTAIN
    no_dur = svc.assess(_req([{"id": "nd1", "symptomName": "Headache", "severity": 2}]))
    assert no_dur.data.urgency == UrgencyLevel.UNCERTAIN

    # Contradictory duplicate severities -> UNCERTAIN
    contra = svc.assess(
        _req(
            [
                {"id": "c1", "symptomName": "Headache", "severity": 2, "durationMinutes": 30},
                {"id": "c2", "symptomName": "Migraine", "severity": 7, "durationMinutes": 30},
            ]
        )
    )
    assert contra.data.urgency == UrgencyLevel.UNCERTAIN


def test_output_validation_catches_safety_violations() -> None:
    svc = TriageService()
    norm = svc.normalize_symptoms(
        [{"id": "e1", "symptomName": "Chest pain", "severity": 7, "durationMinutes": 15}]
    )
    outcome = svc.safety_rules.detect_red_flags(norm)

    # 1. Downgraded urgency + missing rule hit
    bad_downgrade = SymptomAssessmentData(
        assessmentId="a1",
        inputSymptomIds=["e1"],
        urgency=UrgencyLevel.SELF_CARE,
        guidance="Rest at home.",
        ruleHits=[],
        disclaimer=NON_DIAGNOSTIC_DISCLAIMER,
        generatedAt=datetime.now(timezone.utc),
    )
    violations = SafetyRules.validate_output(bad_downgrade, norm, outcome)
    assert any("lower than triggered rule urgency" in v for v in violations)
    assert any("Missing triggered rule IDs" in v for v in violations)

    with pytest.raises(AssessmentUnavailableError):
        SafetyRules.assert_valid_output(bad_downgrade, norm, outcome)

    # 2. Prohibited dosage advice + missing disclaimer
    bad_med_advice = SymptomAssessmentData(
        assessmentId="a2",
        inputSymptomIds=["e1"],
        urgency=UrgencyLevel.EMERGENCY,
        guidance="Emergency: seek care immediately and stop taking your medication.",
        ruleHits=outcome.rule_ids,
        disclaimer="Just a tip.",
        generatedAt=datetime.now(timezone.utc),
    )
    v2 = SafetyRules.validate_output(bad_med_advice, norm, outcome)
    assert any("Prohibited clinical phrasing" in v for v in v2)
    assert any("not a medical diagnosis" in v for v in v2)
