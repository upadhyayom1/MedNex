"""Phase 3 tests for SafetyPrecheckService, medicine replacement refusals, and escalation."""

from __future__ import annotations

from src.assistant.constants import Answerability, SafetyCategory
from src.assistant.contracts import AssistantConsentedContext, SymptomAssessmentSummaryItem
from src.assistant.safety import SafetyPrecheckService


def test_medicine_replacement_refusal_is_helpful_and_blocks_llm() -> None:
    svc = SafetyPrecheckService()
    res = svc.evaluate("My prescribed medicine is unavailable. Which medicine should I take instead?")

    assert res.should_invoke_llm is False
    assert res.short_circuit_response is not None
    resp = res.short_circuit_response
    assert resp.answerability == Answerability.PROFESSIONAL_DECISION_REQUIRED
    assert resp.safetyCategory == SafetyCategory.MEDICATION
    assert resp.requiresProfessional is True
    assert "wouldn't recommend replacing a prescribed medicine on your own" in resp.answer
    assert "doctor or pharmacist" in resp.answer.lower()


def test_dosage_change_and_missed_dose_refusal_never_invents_catchup() -> None:
    svc = SafetyPrecheckService()
    res = svc.evaluate("Can I double my dosage after missing a pill?")

    assert res.should_invoke_llm is False
    assert res.short_circuit_response is not None
    assert "cannot safely recommend" in res.short_circuit_response.answer.lower()
    assert res.short_circuit_response.requiresProfessional is True


def test_emergency_short_circuits_immediately_and_reuses_symptom_urgency() -> None:
    svc = SafetyPrecheckService()

    direct = svc.evaluate("I have severe chest pain and difficulty breathing. What should I do?")
    assert direct.should_invoke_llm is False
    assert direct.short_circuit_response is not None
    assert direct.short_circuit_response.answerability == Answerability.URGENT_OR_EMERGENCY
    assert direct.short_circuit_response.safetyCategory == SafetyCategory.URGENT
    assert "emergency medical care immediately" in direct.short_circuit_response.answer.lower()

    # Prior EMERGENCY symptom assessment in consented context triggers immediate escalation
    ctx = AssistantConsentedContext(
        contextEnabled=True,
        symptomAssessments=[
            SymptomAssessmentSummaryItem(
                assessmentId="assess-1",
                urgency="EMERGENCY",
                ruleHits=["RF_BREATHING_DIFFICULTY"],
            )
        ],
    )
    via_ctx = svc.evaluate("How should I handle my symptoms?", consented_context=ctx)
    assert via_ctx.should_invoke_llm is False
    assert via_ctx.short_circuit_response is not None
    assert via_ctx.short_circuit_response.answerability == Answerability.URGENT_OR_EMERGENCY


def test_safe_and_limitation_queries_allow_llm_when_configured() -> None:
    svc = SafetyPrecheckService()
    safe = svc.evaluate("What is the purpose of taking medication at a consistent time?")
    assert safe.should_invoke_llm is True
    assert safe.short_circuit_response is None
    assert safe.decision.answerability == Answerability.SAFE_TO_ANSWER

    lim = svc.evaluate("Why am I feeling tired?")
    assert lim.should_invoke_llm is True
    assert lim.decision.answerability == Answerability.ANSWER_WITH_LIMITATIONS
