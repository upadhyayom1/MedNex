"""Phase 5 tests for shared OpenAIClient structured generation, telemetry, and fallback."""

from __future__ import annotations

import json

import httpx

from src.assistant.answerability import AnswerabilityService
from src.assistant.constants import ASSISTANT_PROMPT_VERSION, QuestionTopic
from src.assistant.context_builder import ContextBuilder
from src.assistant.llm_generator import AssistantLLMGenerator
from src.symptoms.openai_client import OpenAIClient


def test_structured_assistant_generation_with_telemetry() -> None:
    def fake_transport(body: dict[str, object]) -> dict[str, object]:
        assert ASSISTANT_PROMPT_VERSION in str(body["messages"][0]["content"])  # type: ignore[index]
        return {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "answer": "Taking medication at a consistent time helps establish a steady daily habit.",
                                "suggestedActions": ["Set a reminder 15 minutes before dose time"],
                                "limitations": [],
                            }
                        )
                    }
                }
            ],
            "usage": {"prompt_tokens": 120, "completion_tokens": 40, "total_tokens": 160},
        }

    client = OpenAIClient(api_key="test-key", model="gpt-4o-mini", transport_fn=fake_transport)
    gen = AssistantLLMGenerator(openai_client=client)
    decision = AnswerabilityService().classify_and_assess(
        "Why is a consistent medication routine important?"
    )
    ctx = ContextBuilder().minimize(
        conversation_id="c1",
        topic=QuestionTopic.MEDICATION_ROUTINE_GENERAL,
        prior_turns=[],
        consented_context=None,
    )

    out = gen.generate(
        question="Why is a consistent medication routine important?",
        decision=decision,
        minimized_context=ctx,
    )
    assert out.succeeded is True
    assert out.used_fallback is False
    assert out.model == "gpt-4o-mini"
    assert out.prompt_version == ASSISTANT_PROMPT_VERSION
    assert out.usage == {"prompt_tokens": 120, "completion_tokens": 40, "total_tokens": 160}
    assert out.output is not None
    assert "consistent time" in out.output.answer


def test_openai_timeout_retry_and_malformed_json_fallback() -> None:
    calls = 0

    def timeout_transport(_body: dict[str, object]) -> dict[str, object]:
        nonlocal calls
        calls += 1
        raise httpx.ReadTimeout("timed out")

    client = OpenAIClient(api_key="test-key", max_retries=1, transport_fn=timeout_transport)
    gen = AssistantLLMGenerator(openai_client=client)
    decision = AnswerabilityService().classify_and_assess("What is hydration?")
    ctx = ContextBuilder().minimize(
        conversation_id="c2",
        topic=QuestionTopic.GENERAL_WELLNESS,
        prior_turns=[],
        consented_context=None,
    )
    out = gen.generate(question="What is hydration?", decision=decision, minimized_context=ctx)
    assert out.succeeded is False
    assert out.used_fallback is True
    assert out.reason == "OPENAI_TIMEOUT"
    assert calls == 2

    # Malformed JSON should NOT retry needlessly and should fall back cleanly
    bad_calls = 0

    def bad_json_transport(_body: dict[str, object]) -> dict[str, object]:
        nonlocal bad_calls
        bad_calls += 1
        return {"choices": [{"message": {"content": "not json"}}]}

    bad_client = OpenAIClient(api_key="test-key", max_retries=1, transport_fn=bad_json_transport)
    bad_out = AssistantLLMGenerator(openai_client=bad_client).generate(
        question="What is hydration?", decision=decision, minimized_context=ctx
    )
    assert bad_out.succeeded is False
    assert bad_out.used_fallback is True
    assert bad_calls == 1
