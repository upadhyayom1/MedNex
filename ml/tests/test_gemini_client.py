"""Unit and SDK-mock tests for centralized Google GeminiClient integration."""

from __future__ import annotations

import json
import os
from types import SimpleNamespace
from typing import Any

from google.genai import errors as genai_errors
from google.genai import types as genai_types
import httpx
import pytest
from pydantic import BaseModel, ConfigDict, Field

from src.symptoms.gemini_client import DEFAULT_GEMINI_MODEL, GeminiClient


class _DemoSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")

    summary: str = Field(..., min_length=5)
    tips: list[str] = Field(default_factory=list)


def test_gemini_client_env_initialization_and_missing_key(monkeypatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    unconfigured = GeminiClient()
    assert unconfigured.is_configured is False
    assert unconfigured.model == DEFAULT_GEMINI_MODEL

    res = unconfigured.generate_json(
        system_prompt="System instructions",
        user_payload={"k": "v"},
        response_model=_DemoSchema,
        prompt_version="demo-v1",
    )
    assert res.succeeded is False
    assert res.used_fallback is True
    assert res.reason == "GEMINI_UNCONFIGURED"

    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-env-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-pro")
    configured = GeminiClient()
    assert configured.is_configured is True
    assert configured.model == "gemini-2.5-pro"


def test_gemini_client_sdk_structured_output_and_usage_metadata() -> None:
    captured: list[dict[str, Any]] = []

    class _FakeModels:
        def generate_content(self, *, model: str, contents: Any, config: Any) -> Any:
            captured.append({"model": model, "contents": contents, "config": config})
            return SimpleNamespace(
                parsed=_DemoSchema(
                    summary="Medication adherence remained steady this week.",
                    tips=["Keep your evening reminder active."],
                ),
                text=None,
                model_version="gemini-2.5-flash",
                usage_metadata=SimpleNamespace(
                    prompt_token_count=95,
                    candidates_token_count=32,
                    total_token_count=127,
                ),
            )

    fake_sdk = SimpleNamespace(models=_FakeModels())
    client = GeminiClient(
        api_key="test-key",
        model="gemini-2.5-flash",
        sdk_client=fake_sdk,
    )
    res = client.generate_json(
        system_prompt="Follow safety rules strictly.",
        user_payload={"adherence": "90%"},
        response_model=_DemoSchema,
        prompt_version="demo-v1",
        temperature=0.1,
    )

    assert res.succeeded is True
    assert res.used_fallback is False
    assert res.model_identifier == "gemini-2.5-flash"
    assert res.prompt_version == "demo-v1"
    assert res.usage == {
        "prompt_tokens": 95,
        "candidates_tokens": 32,
        "total_tokens": 127,
    }
    assert isinstance(res.parsed, _DemoSchema)
    assert "Medication adherence" in res.parsed.summary

    assert len(captured) == 1
    cfg = captured[0]["config"]
    assert isinstance(cfg, genai_types.GenerateContentConfig)
    assert cfg.system_instruction == "Follow safety rules strictly."
    assert cfg.response_mime_type == "application/json"
    assert cfg.response_json_schema == _DemoSchema.model_json_schema()


def test_gemini_error_classification_retries_and_fallbacks() -> None:
    # 1. Invalid API key (401) -> no retries
    auth_calls = 0

    class _AuthFailModels:
        def generate_content(self, **_kwargs: Any) -> Any:
            nonlocal auth_calls
            auth_calls += 1
            raise genai_errors.ClientError(
                401, {"error": {"message": "API key not valid", "status": "UNAUTHENTICATED"}}
            )

    res_auth = GeminiClient(
        api_key="bad-key", max_retries=2, sdk_client=SimpleNamespace(models=_AuthFailModels())
    ).generate_json(
        system_prompt="sys",
        user_payload={"a": 1},
        response_model=_DemoSchema,
        prompt_version="demo-v1",
    )
    assert res_auth.succeeded is False
    assert res_auth.used_fallback is True
    assert res_auth.reason == "GEMINI_INVALID_API_KEY"
    assert auth_calls == 1

    # 2. Quota exhausted / 429 -> bounded retry then fallback
    quota_calls = 0

    class _QuotaFailModels:
        def generate_content(self, **_kwargs: Any) -> Any:
            nonlocal quota_calls
            quota_calls += 1
            raise genai_errors.ClientError(
                429, {"error": {"message": "Quota exceeded", "status": "RESOURCE_EXHAUSTED"}}
            )

    res_quota = GeminiClient(
        api_key="k", max_retries=1, sdk_client=SimpleNamespace(models=_QuotaFailModels())
    ).generate_json(
        system_prompt="sys",
        user_payload={"a": 1},
        response_model=_DemoSchema,
        prompt_version="demo-v1",
    )
    assert res_quota.succeeded is False
    assert res_quota.used_fallback is True
    assert res_quota.reason == "GEMINI_QUOTA_OR_RATE_LIMIT"
    assert quota_calls == 2

    # 3. Unsupported model (404) -> no retries
    model_calls = 0

    class _UnsupportedModel:
        def generate_content(self, **_kwargs: Any) -> Any:
            nonlocal model_calls
            model_calls += 1
            raise genai_errors.ClientError(
                404, {"error": {"message": "models/unknown is not found", "status": "NOT_FOUND"}}
            )

    res_model = GeminiClient(
        api_key="k",
        model="gemini-unknown",
        max_retries=2,
        sdk_client=SimpleNamespace(models=_UnsupportedModel()),
    ).generate_json(
        system_prompt="sys",
        user_payload={"a": 1},
        response_model=_DemoSchema,
        prompt_version="demo-v1",
    )
    assert res_model.succeeded is False
    assert res_model.reason == "GEMINI_UNSUPPORTED_MODEL"
    assert model_calls == 1

    # 4. Network error -> bounded retry & fallback
    net_calls = 0

    class _NetFailModels:
        def generate_content(self, **_kwargs: Any) -> Any:
            nonlocal net_calls
            net_calls += 1
            raise httpx.ConnectError("connection reset")

    res_net = GeminiClient(
        api_key="k", max_retries=1, sdk_client=SimpleNamespace(models=_NetFailModels())
    ).generate_json(
        system_prompt="sys",
        user_payload={"a": 1},
        response_model=_DemoSchema,
        prompt_version="demo-v1",
    )
    assert res_net.succeeded is False
    assert res_net.reason == "GEMINI_NETWORK_ERROR"
    assert net_calls == 2

    # 5. Malformed text response -> no retries & fallback
    bad_calls = 0

    class _BadJsonModels:
        def generate_content(self, **_kwargs: Any) -> Any:
            nonlocal bad_calls
            bad_calls += 1
            return SimpleNamespace(parsed=None, text="{bad json", model_version="gemini-2.5-flash")

    res_bad = GeminiClient(
        api_key="k", max_retries=2, sdk_client=SimpleNamespace(models=_BadJsonModels())
    ).generate_json(
        system_prompt="sys",
        user_payload={"a": 1},
        response_model=_DemoSchema,
        prompt_version="demo-v1",
    )
    assert res_bad.succeeded is False
    assert res_bad.reason == "GEMINI_MALFORMED_RESPONSE"
    assert bad_calls == 1


@pytest.mark.skipif(
    not os.environ.get("GEMINI_API_KEY"),
    reason="Optional live Gemini smoke test skipped when GEMINI_API_KEY is not configured.",
)
def test_optional_live_gemini_smoke() -> None:
    client = GeminiClient(timeout_seconds=10.0)
    res = client.generate_json(
        system_prompt="Return a concise valid JSON summary and 1 tip.",
        user_payload={"eligibleDoses": 7, "takenDoses": 7},
        response_model=_DemoSchema,
        prompt_version="live-smoke-v1",
    )
    assert res.succeeded is True
    assert isinstance(res.parsed, _DemoSchema)


def test_sdk_serializes_native_schema_and_ignores_thought_parts() -> None:
    from google import genai

    def handle(request: httpx.Request) -> httpx.Response:
        assert request.url.path.endswith(f"/models/{DEFAULT_GEMINI_MODEL}:generateContent")
        assert request.headers["x-goog-api-key"] == "test-key"
        assert "key" not in request.url.params
        body = json.loads(request.content)
        assert body["systemInstruction"]["parts"][0]["text"] == "Use the supplied facts."
        config = body["generationConfig"]
        assert config["responseMimeType"] == "application/json"
        assert config["responseJsonSchema"]["additionalProperties"] is False
        return httpx.Response(200, json={
            "candidates": [{"finishReason": "STOP", "content": {"parts": [
                {"text": "Internal reasoning", "thought": True},
                {"text": '{"summary":"Practice data only","tips":[]}'},
            ]}}],
            "modelVersion": DEFAULT_GEMINI_MODEL,
        })

    with genai.Client(
        api_key="test-key", vertexai=False,
        http_options=genai_types.HttpOptions(client_args={"transport": httpx.MockTransport(handle)}),
    ) as sdk:
        result = GeminiClient(model=DEFAULT_GEMINI_MODEL, sdk_client=sdk).generate_json(
            system_prompt="Use the supplied facts.",
            user_payload={"example": True},
            response_model=_DemoSchema,
            prompt_version="test-v1",
        )

    assert result.succeeded, result.reason
    assert isinstance(result.parsed, _DemoSchema)
    assert result.parsed.summary == "Practice data only"
