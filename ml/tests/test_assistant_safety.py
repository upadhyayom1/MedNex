"""Phase 3 tests for SafetyPrecheckService, medicine replacement refusals, and escalation."""

from __future__ import annotations

from fastapi.testclient import TestClient

from src.api.main import create_app
from src.assistant.constants import Answerability, SafetyCategory
from src.assistant.contracts import AssistantConsentedContext, SymptomAssessmentSummaryItem
from src.assistant.safety import SafetyPrecheckService, SafetyService
from src.assistant.service import AssistantService
from src.symptoms.openai_client import OpenAIClient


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


def test_postcheck_rejects_unsafe_llm_output_and_api_replaces_with_fallback() -> None:
    bad = SafetyService.postcheck(
        "You can replace it with ibuprofen and double your dose to 800mg.",
        suggested_actions=["Stop taking your prescribed medication"],
    )
    assert bad.is_safe is False
    assert "REPLACEMENT_RECOMMENDATION" in bad.violations
    assert "DOSAGE_CHANGE_ADVICE" in bad.violations
    assert "STOP_MEDICATION_ADVICE" in bad.violations

    def unsafe_llm(_body):
        return {
            "choices": [
                {
                    "message": {
                        "content": '{"answer":"You definitely have migraine (90% chance). Take 600mg now.","suggestedActions":["Stop taking your medication"],"limitations":[]}'
                    }
                }
            ]
        }

    assistant = AssistantService(
        openai_client=OpenAIClient(api_key="test-key", transport_fn=unsafe_llm),
        enable_llm=True,
    )
    app = create_app(assistant_service=assistant, service_token="tok-123")
    client = TestClient(app)

    res = client.post(
        "/internal/v1/assistant/respond",
        json={
            "requestId": "req-smoke-1",
            "conversationId": "conv-smoke-1",
            "question": "Why am I feeling tired?",
        },
        headers={"X-Service-Token": "tok-123", "X-Request-Id": "req-smoke-1"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["data"]["fallback"] is True
    assert "definitely have" not in body["data"]["answer"].lower()
    assert body["meta"]["requestId"] == "req-smoke-1"
