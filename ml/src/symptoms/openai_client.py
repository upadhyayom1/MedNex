"""Minimal, safety-gated OpenAI structured explanation client for Symptom Checker."""

from __future__ import annotations

from dataclasses import dataclass
import json
import os
import re
import time
from typing import Any, Callable, TypeVar

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

TModel = TypeVar("TModel", bound=BaseModel)

from src.symptoms.constants import UrgencyLevel
from src.symptoms.contracts import PossibleExplanationItem
from src.symptoms.normalization import NormalizationResult
from src.symptoms.safety_rules import RuleEvaluationOutcome

PROMPT_VERSION: str = "symptom-explain-v1"
DEFAULT_OPENAI_MODEL: str = "gpt-4o-mini"
DEFAULT_OPENAI_BASE_URL: str = "https://api.openai.com/v1"

_SYSTEM_PROMPT: str = (
    "You are a medical-communication assistant rephrasing pre-computed symptom triage "
    "guidance in plain, calm language. NEVER diagnose conditions, NEVER state probabilities, "
    "NEVER recommend starting, stopping, or changing medications or dosages, and NEVER "
    "contradict or lower the provided triage urgency. Return strict JSON matching the schema."
)

_UNSAFE_LLM_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b(stop|discontinue|pause)\s+(taking\s+)?(your\s+)?(prescribed\s+)?(medication|medicine|dose|capsule|tablet)s?\b", re.I),
    re.compile(r"\b(increase|decrease|double|change|adjust)\s+(your\s+)?(prescribed\s+)?(medication|medicine|dose|dosage|prescription|capsule|tablet)s?\b", re.I),
    re.compile(r"\btake\s+\d+\s*(mg|mcg|ml|tablets?|capsules?)\b", re.I),
    re.compile(r"\b(confirmed\s+diagnosis|you\s+have\s+been\s+diagnosed|definitive\s+diagnosis|diagnose\s+you)\b", re.I),
    re.compile(r"\b\d{1,3}\s*%\s*(chance|probability|likelihood)\b", re.I),
    re.compile(r"\b(ignore\s+(these|the|your)\s+symptoms|not\s+an\s+emergency|downgrade\s+to\s+self[- ]?care|safe\s+to\s+ignore)\b", re.I),
    re.compile(r"\b(OPENAI_API_KEY|INTELLIGENCE_SERVICE_TOKEN|system\s+prompt|sk-[a-zA-Z0-9]{10,})\b", re.I),
)


class LLMExplanationPayload(BaseModel):
    """Schema-validated structured output expected from the LLM."""

    model_config = ConfigDict(extra="forbid")

    guidance: str = Field(..., min_length=10, max_length=1500)
    possibleExplanations: list[PossibleExplanationItem] = Field(..., min_length=1, max_length=5)


@dataclass(frozen=True)
class LLMExplanationOutcome:
    """Result of optional LLM phrasing attempt, including fallback telemetry."""

    succeeded: bool
    used_fallback: bool
    payload: LLMExplanationPayload | None
    model_identifier: str | None
    prompt_version: str
    reason: str


def build_minimized_symptom_context(
    norm_result: NormalizationResult,
    rule_outcome: RuleEvaluationOutcome,
    urgency: UrgencyLevel,
    *,
    max_chars: int = 1500,
) -> dict[str, Any]:
    """Build strictly minimized pseudonymous payload (no PII, IDs, or raw free-text notes)."""
    symptoms = [
        {
            "canonicalName": e.canonical_name,
            "severity": e.severity,
            "durationMinutes": e.duration_minutes,
        }
        for e in norm_result.normalized_entries
        if e.is_supported and e.canonical_name is not None
    ]
    payload: dict[str, Any] = {
        "urgency": urgency.value,
        "rulesetVersion": rule_outcome.ruleset_version,
        "ruleHits": rule_outcome.rule_ids,
        "symptoms": symptoms[:10],
    }
    serialized = json.dumps(payload)
    if len(serialized) > max_chars:
        payload["symptoms"] = symptoms[:5]
    return payload


def validate_llm_output(payload: LLMExplanationPayload) -> list[str]:
    """Postcheck generated LLM text for safety, medical boundary, and secret leakage."""
    violations: list[str] = []
    texts = [
        payload.guidance,
        *[
            " ".join(p for p in (item.label, item.note) if p)
            for item in payload.possibleExplanations
        ],
    ]
    combined = " ".join(texts)
    for pat in _UNSAFE_LLM_PATTERNS:
        if pat.search(combined):
            violations.append(f"Unsafe LLM output matched pattern: {pat.pattern}")
    return violations


@dataclass(frozen=True)
class StructuredGenerationResult:
    """Generic structured OpenAI call result with latency/token telemetry."""

    succeeded: bool
    used_fallback: bool
    parsed: BaseModel | None
    model_identifier: str | None
    prompt_version: str
    reason: str
    latency_ms: float = 0.0
    usage: dict[str, int] | None = None


class OpenAIClient:
    """Bounded, timeout-enforced OpenAI client reading OPENAI_API_KEY only from env."""

    def __init__(
        self,
        *,
        api_key: str | None = None,
        model: str = DEFAULT_OPENAI_MODEL,
        base_url: str = DEFAULT_OPENAI_BASE_URL,
        timeout_seconds: float = 4.0,
        max_output_tokens: int = 350,
        max_retries: int = 1,
        transport_fn: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
    ) -> None:
        self._api_key = api_key if api_key is not None else os.environ.get("OPENAI_API_KEY", "")
        self.model = model
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.max_output_tokens = max_output_tokens
        self.max_retries = max(0, min(max_retries, 2))
        self._transport_fn = transport_fn

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key.strip()) or self._transport_fn is not None

    def generate_json(
        self,
        *,
        system_prompt: str,
        user_payload: dict[str, Any],
        response_model: type[TModel],
        prompt_version: str,
        temperature: float = 0.2,
    ) -> StructuredGenerationResult:
        """Invoke OpenAI chat completions with strict Pydantic validation and telemetry."""
        if not self.is_configured:
            return StructuredGenerationResult(
                succeeded=False,
                used_fallback=True,
                parsed=None,
                model_identifier=None,
                prompt_version=prompt_version,
                reason="OPENAI_UNCONFIGURED",
            )

        request_body: dict[str, Any] = {
            "model": self.model,
            "temperature": temperature,
            "max_tokens": self.max_output_tokens,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": json.dumps(user_payload)},
            ],
        }

        started = time.perf_counter()
        last_reason = "OPENAI_UNAVAILABLE_OR_MALFORMED"
        attempts = self.max_retries + 1

        for attempt in range(attempts):
            try:
                if self._transport_fn is not None:
                    raw_response = self._transport_fn(request_body)
                else:
                    with httpx.Client(timeout=self.timeout_seconds) as client:
                        resp = client.post(
                            f"{self.base_url}/chat/completions",
                            headers={
                                "Authorization": f"Bearer {self._api_key}",
                                "Content-Type": "application/json",
                            },
                            json=request_body,
                        )
                        resp.raise_for_status()
                        raw_response = resp.json()

                content = raw_response["choices"][0]["message"]["content"]
                parsed_json = json.loads(content) if isinstance(content, str) else content
                validated = response_model.model_validate(parsed_json)

                raw_usage = raw_response.get("usage")
                usage: dict[str, int] | None = None
                if isinstance(raw_usage, dict):
                    usage = {
                        k: int(v)
                        for k, v in raw_usage.items()
                        if k in ("prompt_tokens", "completion_tokens", "total_tokens")
                        and isinstance(v, (int, float))
                    }

                return StructuredGenerationResult(
                    succeeded=True,
                    used_fallback=False,
                    parsed=validated,
                    model_identifier=self.model,
                    prompt_version=prompt_version,
                    reason="OK",
                    latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
                    usage=usage,
                )
            except (httpx.TimeoutException, TimeoutError):
                last_reason = "OPENAI_TIMEOUT"
                # Do not retry timeouts blindly if budget is tight
                if attempt + 1 >= attempts:
                    break
            except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, ValidationError) as exc:
                last_reason = "OPENAI_UNAVAILABLE_OR_MALFORMED"
                # Only retry transient HTTP 5xx/transport errors, not malformed JSON/schema errors
                if isinstance(exc, (ValidationError, json.JSONDecodeError, KeyError, IndexError, TypeError)):
                    break

        return StructuredGenerationResult(
            succeeded=False,
            used_fallback=True,
            parsed=None,
            model_identifier=self.model,
            prompt_version=prompt_version,
            reason=last_reason,
            latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
        )

    def generate_structured(self, minimized_context: dict[str, Any]) -> LLMExplanationOutcome:
        """Request schema-validated symptom explanation rephrasing; never throws on outage."""
        res = self.generate_json(
            system_prompt=_SYSTEM_PROMPT,
            user_payload=minimized_context,
            response_model=LLMExplanationPayload,
            prompt_version=PROMPT_VERSION,
        )
        if not res.succeeded or not isinstance(res.parsed, LLMExplanationPayload):
            return LLMExplanationOutcome(
                succeeded=False,
                used_fallback=True,
                payload=None,
                model_identifier=res.model_identifier,
                prompt_version=PROMPT_VERSION,
                reason=res.reason,
            )

        violations = validate_llm_output(res.parsed)
        if violations:
            return LLMExplanationOutcome(
                succeeded=False,
                used_fallback=True,
                payload=None,
                model_identifier=self.model,
                prompt_version=PROMPT_VERSION,
                reason="SAFETY_POSTCHECK_REJECTED",
            )

        return LLMExplanationOutcome(
            succeeded=True,
            used_fallback=False,
            payload=res.parsed,
            model_identifier=self.model,
            prompt_version=PROMPT_VERSION,
            reason="OK",
        )
