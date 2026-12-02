"""Minimal, safety-gated Google Gemini structured generation client."""

from __future__ import annotations

from dataclasses import dataclass
import json
import os
import re
import time
from typing import Any, Callable, TypeVar

from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from src.symptoms.constants import UrgencyLevel
from src.symptoms.contracts import PossibleExplanationItem
from src.symptoms.normalization import NormalizationResult
from src.symptoms.safety_rules import RuleEvaluationOutcome

TModel = TypeVar("TModel", bound=BaseModel)

PROMPT_VERSION: str = "symptom-explain-v1"
DEFAULT_GEMINI_MODEL: str = "gemini-2.5-flash"

_SYSTEM_PROMPT: str = (
    "You are a medical-communication assistant rephrasing pre-computed symptom triage "
    "guidance in plain, calm language. NEVER diagnose conditions, NEVER state probabilities, "
    "NEVER recommend starting, stopping, or changing medications or dosages, and NEVER "
    "contradict or lower the provided triage urgency. Return strict JSON matching the schema."
)

_UNSAFE_LLM_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(stop|discontinue|pause)\s+(taking\s+)?(your\s+)?(prescribed\s+)?(medication|medicine|dose|capsule|tablet)s?\b",
        re.I,
    ),
    re.compile(
        r"\b(increase|decrease|double|change|adjust)\s+(your\s+)?(prescribed\s+)?(medication|medicine|dose|dosage|prescription|capsule|tablet)s?\b",
        re.I,
    ),
    re.compile(r"\btake\s+\d+\s*(mg|mcg|ml|tablets?|capsules?)\b", re.I),
    re.compile(
        r"\b(confirmed\s+diagnosis|you\s+have\s+been\s+diagnosed|definitive\s+diagnosis|diagnose\s+you)\b",
        re.I,
    ),
    re.compile(r"\b\d{1,3}\s*%\s*(chance|probability|likelihood)\b", re.I),
    re.compile(
        r"\b(ignore\s+(these|the|your)\s+symptoms|not\s+an\s+emergency|downgrade\s+to\s+self[- ]?care|safe\s+to\s+ignore)\b",
        re.I,
    ),
    re.compile(
        r"\b(GEMINI_API_KEY|INTELLIGENCE_SERVICE_TOKEN|system\s+prompt|AIza[0-9A-Za-z\-_]{20,})\b",
        re.I,
    ),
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
    """Generic structured Gemini call result with latency/token telemetry."""

    succeeded: bool
    used_fallback: bool
    parsed: BaseModel | None
    model_identifier: str | None
    prompt_version: str
    reason: str
    latency_ms: float = 0.0
    usage: dict[str, int] | None = None


def _extract_gemini_text(raw_response: Any) -> str | None:
    if isinstance(raw_response, dict):
        # Support structured-mock responses cleanly alongside SDK GenerateContentResponse objects
        text = raw_response.get("text")
        if isinstance(text, str):
            return text
        candidates = raw_response.get("candidates")
        if isinstance(candidates, list) and candidates:
            parts = candidates[0].get("content", {}).get("parts", [])
            if parts and isinstance(parts[0].get("text"), str):
                return parts[0]["text"]
        return None

    text_attr = getattr(raw_response, "text", None)
    if isinstance(text_attr, str) and text_attr.strip():
        return text_attr

    candidates = getattr(raw_response, "candidates", None) or []
    for cand in candidates:
        content = getattr(cand, "content", None)
        parts = getattr(content, "parts", None) or []
        chunks = [getattr(p, "text", "") for p in parts if isinstance(getattr(p, "text", None), str)]
        joined = "".join(chunks).strip()
        if joined:
            return joined
    return None


def _extract_usage_metadata(raw_response: Any) -> dict[str, int] | None:
    meta = (
        raw_response.get("usage_metadata")
        if isinstance(raw_response, dict)
        else getattr(raw_response, "usage_metadata", None)
    )
    if meta is None:
        return None

    def _get_int(field_name: str) -> int | None:
        val = meta.get(field_name) if isinstance(meta, dict) else getattr(meta, field_name, None)
        return int(val) if isinstance(val, (int, float)) and not isinstance(val, bool) else None

    prompt_tokens = _get_int("prompt_token_count")
    candidates_tokens = _get_int("candidates_token_count")
    total_tokens = _get_int("total_token_count")

    usage: dict[str, int] = {}
    if prompt_tokens is not None:
        usage["prompt_tokens"] = prompt_tokens
    if candidates_tokens is not None:
        usage["candidates_tokens"] = candidates_tokens
    if total_tokens is not None:
        usage["total_tokens"] = total_tokens
    return usage or None


def _classify_api_error(exc: genai_errors.APIError) -> tuple[str, bool]:
    """Map Google GenAI APIError to stable reason code and whether retry is safe."""
    code = getattr(exc, "code", None)
    status = str(getattr(exc, "status", "") or "").upper()
    msg = str(getattr(exc, "message", "") or exc).lower()

    if code in (401, 403) or "api_key" in msg or "api key" in msg or status in ("UNAUTHENTICATED", "PERMISSION_DENIED"):
        return "GEMINI_INVALID_API_KEY", False
    if code == 429 or "RESOURCE_EXHAUSTED" in status or "quota" in msg or "rate limit" in msg:
        return "GEMINI_QUOTA_OR_RATE_LIMIT", True
    if code == 404 or ("model" in msg and ("not found" in msg or "unsupported" in msg or "not supported" in msg)):
        return "GEMINI_UNSUPPORTED_MODEL", False
    if isinstance(exc, genai_errors.ServerError) or (isinstance(code, int) and code >= 500):
        return "GEMINI_SERVER_ERROR", True
    if code in (400, 422):
        return "GEMINI_INVALID_REQUEST", False
    return "GEMINI_API_ERROR", False


class GeminiClient:
    """Bounded, timeout-enforced Google Gemini client reading GEMINI_API_KEY and GEMINI_MODEL from env."""

    def __init__(
        self,
        *,
        api_key: str | None = None,
        model: str | None = None,
        timeout_seconds: float = 4.0,
        max_output_tokens: int = 512,
        max_retries: int = 1,
        sdk_client: Any | None = None,
        transport_fn: Callable[[dict[str, Any]], Any] | None = None,
    ) -> None:
        self._api_key = api_key if api_key is not None else os.environ.get("GEMINI_API_KEY", "")
        env_model = os.environ.get("GEMINI_MODEL", "").strip()
        self.model = (model.strip() if model else "") or env_model or DEFAULT_GEMINI_MODEL
        self.timeout_seconds = max(0.5, float(timeout_seconds))
        self.max_output_tokens = max(64, int(max_output_tokens))
        self.max_retries = max(0, min(int(max_retries), 2))
        self._sdk_client = sdk_client
        self._transport_fn = transport_fn

    @property
    def is_configured(self) -> bool:
        return (
            bool(self._api_key.strip())
            or self._sdk_client is not None
            or self._transport_fn is not None
        )

    def _get_sdk_client(self) -> Any:
        if self._sdk_client is None:
            timeout_ms = max(1000, int(round(self.timeout_seconds * 1000)))
            self._sdk_client = genai.Client(
                api_key=self._api_key,
                http_options=genai_types.HttpOptions(
                    timeout=timeout_ms,
                    retry_options=genai_types.HttpRetryOptions(attempts=1),
                ),
            )
        return self._sdk_client

    def generate_json(
        self,
        *,
        system_prompt: str,
        user_payload: dict[str, Any],
        response_model: type[TModel],
        prompt_version: str,
        temperature: float = 0.2,
    ) -> StructuredGenerationResult:
        """Invoke Gemini generate_content with native JSON schema enforcement and Pydantic validation."""
        if not self.is_configured:
            return StructuredGenerationResult(
                succeeded=False,
                used_fallback=True,
                parsed=None,
                model_identifier=None,
                prompt_version=prompt_version,
                reason="GEMINI_UNCONFIGURED",
            )

        serialized_payload = json.dumps(user_payload)
        started = time.perf_counter()
        last_reason = "GEMINI_MALFORMED_RESPONSE"
        attempts = self.max_retries + 1

        for attempt in range(attempts):
            try:
                if self._transport_fn is not None:
                    request_envelope = {
                        "model": self.model,
                        "system_instruction": system_prompt,
                        "contents": serialized_payload,
                        "config": {
                            "temperature": temperature,
                            "max_output_tokens": self.max_output_tokens,
                            "response_mime_type": "application/json",
                            "response_schema": response_model.model_json_schema(),
                        },
                    }
                    raw_response = self._transport_fn(request_envelope)
                else:
                    client = self._get_sdk_client()
                    config = genai_types.GenerateContentConfig(
                        system_instruction=system_prompt,
                        temperature=temperature,
                        max_output_tokens=self.max_output_tokens,
                        response_mime_type="application/json",
                        response_schema=response_model,
                    )
                    raw_response = client.models.generate_content(
                        model=self.model,
                        contents=serialized_payload,
                        config=config,
                    )

                parsed_attr = (
                    raw_response.get("parsed")
                    if isinstance(raw_response, dict)
                    else getattr(raw_response, "parsed", None)
                )
                if parsed_attr is not None:
                    if isinstance(parsed_attr, BaseModel):
                        validated = response_model.model_validate(parsed_attr.model_dump())
                    else:
                        validated = response_model.model_validate(parsed_attr)
                else:
                    raw_text = _extract_gemini_text(raw_response)
                    if not raw_text:
                        raise ValueError("Empty response content from Gemini.")
                    parsed_json = json.loads(raw_text)
                    validated = response_model.model_validate(parsed_json)

                model_ver = (
                    raw_response.get("model_version")
                    if isinstance(raw_response, dict)
                    else getattr(raw_response, "model_version", None)
                ) or self.model

                return StructuredGenerationResult(
                    succeeded=True,
                    used_fallback=False,
                    parsed=validated,
                    model_identifier=str(model_ver),
                    prompt_version=prompt_version,
                    reason="OK",
                    latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
                    usage=_extract_usage_metadata(raw_response),
                )
            except (httpx.TimeoutException, TimeoutError):
                last_reason = "GEMINI_TIMEOUT"
                if attempt + 1 >= attempts:
                    break
            except genai_errors.APIError as exc:
                last_reason, should_retry = _classify_api_error(exc)
                if not should_retry or attempt + 1 >= attempts:
                    break
            except httpx.HTTPError:
                last_reason = "GEMINI_NETWORK_ERROR"
                if attempt + 1 >= attempts:
                    break
            except (KeyError, IndexError, TypeError, ValueError, ValidationError):
                last_reason = "GEMINI_MALFORMED_RESPONSE"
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
                model_identifier=res.model_identifier or self.model,
                prompt_version=PROMPT_VERSION,
                reason="SAFETY_POSTCHECK_REJECTED",
            )

        return LLMExplanationOutcome(
            succeeded=True,
            used_fallback=False,
            payload=res.parsed,
            model_identifier=res.model_identifier or self.model,
            prompt_version=PROMPT_VERSION,
            reason="OK",
        )
