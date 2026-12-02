"""End-to-end AI Health Assistant orchestration service."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Mapping

from src.assistant.constants import (
    ASSISTANT_FALLBACK_VERSION,
    ASSISTANT_PROMPT_VERSION,
    Answerability,
)
from src.assistant.context_builder import ContextBuilder
from src.assistant.contracts import (
    AssistantRespondEnvelope,
    AssistantRespondRequest,
    AssistantResponseData,
)
from src.assistant.llm_generator import AssistantLLMGenerator
from src.assistant.safety import SafetyService, build_deterministic_response
from src.symptoms.constants import DEFAULT_RULESET_VERSION, SERVICE_VERSION
from src.symptoms.contracts import ResponseMeta
from src.symptoms.gemini_client import GeminiClient


class AssistantService:
    """Confidence-first, safety-gated AI Health Assistant service."""

    def __init__(
        self,
        *,
        safety_service: SafetyService | None = None,
        context_builder: ContextBuilder | None = None,
        llm_generator: AssistantLLMGenerator | None = None,
        gemini_client: GeminiClient | None = None,
        enable_llm: bool = True,
    ) -> None:
        self.safety_service = safety_service or SafetyService()
        self.context_builder = context_builder or ContextBuilder()
        if llm_generator is not None:
            self.llm_generator = llm_generator
        else:
            self.llm_generator = AssistantLLMGenerator(gemini_client=gemini_client)
        self.enable_llm = enable_llm

    def respond(
        self,
        request: AssistantRespondRequest | Mapping[str, Any],
        *,
        now_utc: datetime | None = None,
    ) -> AssistantRespondEnvelope:
        """Classify, gate, minimize context, optionally generate via Gemini, and post-check."""
        req = (
            request
            if isinstance(request, AssistantRespondRequest)
            else AssistantRespondRequest.model_validate(dict(request))
        )
        generated_at = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)

        # 1. Deterministic precheck & answerability gate
        precheck = self.safety_service.precheck(
            req.question,
            consented_context=req.consentedContext,
            now_utc=generated_at,
        )
        decision = precheck.decision

        if not precheck.should_invoke_llm and precheck.short_circuit_response is not None:
            data = precheck.short_circuit_response
            meta = ResponseMeta(
                requestId=req.requestId,
                serviceVersion=SERVICE_VERSION,
                rulesetVersion=DEFAULT_RULESET_VERSION,
                modelVersion=data.model,
                promptVersion=data.promptVersion,
            )
            return AssistantRespondEnvelope(data=data, meta=meta)

        # 2. Build consent-gated, minimized context
        minimized_ctx = self.context_builder.minimize(
            conversation_id=req.conversationId,
            topic=decision.topic,
            prior_turns=req.priorTurns,
            consented_context=req.consentedContext,
        )

        # 3. Optional structured Gemini generation + postcheck
        response_data: AssistantResponseData | None = None
        if self.enable_llm and self.llm_generator.gemini_client.is_configured:
            gen = self.llm_generator.generate(
                question=req.question,
                decision=decision,
                minimized_context=minimized_ctx,
            )
            if gen.succeeded and gen.output is not None:
                postcheck = self.safety_service.postcheck(
                    gen.output.answer,
                    suggested_actions=gen.output.suggestedActions,
                    decision=decision,
                    consented_context=req.consentedContext,
                )
                if postcheck.is_safe:
                    response_data = AssistantResponseData(
                        answer=gen.output.answer,
                        answerability=decision.answerability,
                        safetyCategory=decision.safety_category,
                        confidenceLevel=decision.confidence_level,
                        requiresProfessional=decision.requires_professional,
                        suggestedActions=gen.output.suggestedActions,
                        supportingInformation=[
                            s.title for s in decision.verified_sources_used
                        ],
                        disclaimerRequired=decision.disclaimer_required,
                        fallback=False,
                        model=gen.model,
                        promptVersion=gen.prompt_version,
                        generatedAt=generated_at,
                    )

        # 4. Deterministic fallback whenever LLM is unconfigured, unavailable, or rejected
        if response_data is None:
            response_data = build_deterministic_response(
                decision,
                question=req.question,
                consented_context=req.consentedContext,
                fallback=True,
                model_name=ASSISTANT_FALLBACK_VERSION,
                now_utc=generated_at,
            )

        meta = ResponseMeta(
            requestId=req.requestId,
            serviceVersion=SERVICE_VERSION,
            rulesetVersion=DEFAULT_RULESET_VERSION,
            modelVersion=response_data.model,
            promptVersion=response_data.promptVersion or ASSISTANT_PROMPT_VERSION,
        )
        return AssistantRespondEnvelope(data=response_data, meta=meta)
