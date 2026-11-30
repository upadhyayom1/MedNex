"""Phase 5 tests for curated educational explanations and non-diagnostic safety."""

from __future__ import annotations

from datetime import datetime, timezone

from src.symptoms.constants import NON_DIAGNOSTIC_DISCLAIMER, UrgencyLevel
from src.symptoms.contracts import PossibleExplanationItem, SymptomAssessmentData
from src.symptoms.explanations_kb import EducationalKnowledgeBase
from src.symptoms.safety_rules import SafetyRules
from src.symptoms.triage import TriageService


def test_curated_explanations_for_supported_symptom() -> None:
    svc = TriageService()
    res = svc.assess(
        {
            "requestId": "req-exp-1",
            "assessmentId": "assess-exp-1",
            "entries": [
                {
                    "id": "e1",
                    "symptomName": "Headache",
                    "symptomCode": "R51",
                    "severity": 4,
                    "durationMinutes": 90,
                }
            ],
        }
    )
    assert res.data.urgency == UrgencyLevel.SELF_CARE
    assert len(res.data.possibleExplanations) >= 1
    for item in res.data.possibleExplanations:
        assert "not a diagnosis" in item.label.lower()
        assert "%" not in item.label
    assert res.data.disclaimer == NON_DIAGNOSTIC_DISCLAIMER


def test_unsupported_symptom_receives_limited_context_not_invented_facts() -> None:
    svc = TriageService()
    res = svc.assess(
        {
            "requestId": "req-exp-2",
            "assessmentId": "assess-exp-2",
            "entries": [
                {
                    "id": "e-unk",
                    "symptomName": "Unlisted rare sensation",
                    "severity": 3,
                    "durationMinutes": 45,
                }
            ],
        }
    )
    assert res.data.urgency == UrgencyLevel.UNCERTAIN
    assert len(res.data.possibleExplanations) == 1
    assert "limited educational context" in res.data.possibleExplanations[0].label.lower()


def test_empty_kb_entry_falls_back_gracefully_without_inventing_facts() -> None:
    empty_kb = EducationalKnowledgeBase(
        version="symptom-kb-empty",
        review_status="DRAFT",
        entries={},
    )
    svc = TriageService(knowledge_base=empty_kb)
    res = svc.assess(
        {
            "requestId": "req-exp-3",
            "assessmentId": "assess-exp-3",
            "entries": [
                {
                    "id": "e1",
                    "symptomName": "Headache",
                    "severity": 3,
                    "durationMinutes": 30,
                }
            ],
        }
    )
    assert res.data.urgency == UrgencyLevel.SELF_CARE
    assert "no curated educational summary available" in res.data.possibleExplanations[0].label.lower()


def test_emergency_urgency_unaffected_by_explanations() -> None:
    svc = TriageService()
    res = svc.assess(
        {
            "requestId": "req-exp-4",
            "assessmentId": "assess-exp-4",
            "entries": [
                {
                    "id": "e1",
                    "symptomName": "Chest pain",
                    "severity": 6,
                    "durationMinutes": 15,
                },
                {
                    "id": "e2",
                    "symptomName": "Headache",
                    "severity": 3,
                    "durationMinutes": 60,
                },
            ],
        }
    )
    assert res.data.urgency == UrgencyLevel.EMERGENCY
    assert "RF_CHEST_PAIN" in res.data.ruleHits
    assert "not a medical diagnosis" in res.data.disclaimer.lower()


def test_output_validator_rejects_condition_probabilities_and_diagnoses() -> None:
    svc = TriageService()
    norm = svc.normalize_symptoms(
        [{"id": "e1", "symptomName": "Headache", "severity": 3, "durationMinutes": 30}]
    )
    outcome = svc.safety_rules.detect_red_flags(norm)

    bad = SymptomAssessmentData(
        assessmentId="a-prob",
        inputSymptomIds=["e1"],
        urgency=UrgencyLevel.SELF_CARE,
        possibleExplanations=[
            PossibleExplanationItem(
                label="Tension headache (85% chance)",
                note="Confirmed diagnosis of tension headache.",
            )
        ],
        guidance="Monitor symptoms.",
        ruleHits=[],
        disclaimer=NON_DIAGNOSTIC_DISCLAIMER,
        generatedAt=datetime.now(timezone.utc),
    )
    violations = SafetyRules.validate_output(bad, norm, outcome)
    assert len(violations) >= 2
