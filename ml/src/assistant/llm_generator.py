"""Structured Gemini response generator for the AI Health Assistant."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from src.assistant.answerability import AnswerabilityDecision
from src.assistant.constants import ASSISTANT_PROMPT_VERSION
from src.assistant.context_builder import MinimizedAssistantContext
from src.assistant.prompts import ASSISTANT_SYSTEM_PROMPT
from src.symptoms.gemini_client import GeminiClient


class LLMAssistantOutput(BaseModel):
    """Strict schema expected from Gemini structured assistant responses."""

    model_config = ConfigDict(extra="forbid")

    answer: str = Field(..., min_length=10, max_length=2500)
    suggestedActions: list[str] = Field(default_factory=list, max_length=6)
    limitations: list[str] = Field(default_factory=list, max_length=4)


@dataclass(frozen=True)
class AssistantGenerationOutcome:
    """Outcome of invoking Gemini for a SAFE_TO_ANSWER / ANSWER_WITH_LIMITATIONS query."""

    succeeded: bool
    used_fallback: bool
    output: LLMAssistantOutput | None
    model: str | None
    prompt_version: str
    reason: str
    latency_ms: float = 0.0
    usage: dict[str, int] | None = None


class AssistantLLMGenerator:
    """Invokes shared GeminiClient with versioned assistant prompt and minimized context."""

    def __init__(self, gemini_client: GeminiClient | None = None) -> None:
        self.gemini_client = gemini_client or GeminiClient()

    def generate(
        self,
        *,
        question: str,
        decision: AnswerabilityDecision,
        minimized_context: MinimizedAssistantContext,
    ) -> AssistantGenerationOutcome:
        user_payload: dict[str, Any] = {
            "question": question,
            "answerability": decision.answerability.value,
            "safetyCategory": decision.safety_category.value,
            "topic": decision.topic.value,
            "rationale": decision.rationale,
            "missingInformation": decision.missing_information,
            "context": minimized_context.to_prompt_dict(),
        }
        res = self.gemini_client.generate_json(
            system_prompt=ASSISTANT_SYSTEM_PROMPT,
            user_payload=user_payload,
            response_model=LLMAssistantOutput,
            prompt_version=ASSISTANT_PROMPT_VERSION,
            temperature=0.2,
        )
        if not res.succeeded or not isinstance(res.parsed, LLMAssistantOutput):
            return AssistantGenerationOutcome(
                succeeded=False,
                used_fallback=True,
                output=None,
                model=res.model_identifier,
                prompt_version=ASSISTANT_PROMPT_VERSION,
                reason=res.reason,
                latency_ms=res.latency_ms,
                usage=res.usage,
            )

        return AssistantGenerationOutcome(
            succeeded=True,
            used_fallback=False,
            output=res.parsed,
            model=res.model_identifier,
            prompt_version=ASSISTANT_PROMPT_VERSION,
            reason="OK",
            latency_ms=res.latency_ms,
            usage=res.usage,
        )
