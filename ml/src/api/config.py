"""Runtime configuration for the internal FastAPI intelligence service."""

from __future__ import annotations

from dataclasses import dataclass
import os

from src.symptoms.constants import MAX_REQUEST_BYTES, SERVICE_VERSION
from src.symptoms.gemini_client import DEFAULT_GEMINI_MODEL


@dataclass(frozen=True)
class ApiSettings:
    """Environment-backed settings (no hardcoded secrets)."""

    service_version: str = SERVICE_VERSION
    service_token: str = ""
    enable_llm_explanations: bool = False
    gemini_model: str = DEFAULT_GEMINI_MODEL
    max_request_bytes: int = MAX_REQUEST_BYTES
    rate_limit_max_requests: int = 600
    rate_limit_window_seconds: int = 60

    @classmethod
    def from_env(cls, service_token_override: str | None = None) -> ApiSettings:
        token = (
            service_token_override
            if service_token_override is not None
            else os.environ.get("INTELLIGENCE_SERVICE_TOKEN", "")
        )
        llm_flag = os.environ.get("ENABLE_LLM_SYMPTOM_EXPLANATIONS", "false").lower() in (
            "1",
            "true",
            "yes",
        )
        gemini_model = os.environ.get("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
        rate_max = int(os.environ.get("RATE_LIMIT_MAX_REQUESTS", "600"))
        rate_win = int(os.environ.get("RATE_LIMIT_WINDOW_SECONDS", "60"))
        return cls(
            service_version=SERVICE_VERSION,
            service_token=token,
            enable_llm_explanations=llm_flag,
            gemini_model=gemini_model,
            max_request_bytes=MAX_REQUEST_BYTES,
            rate_limit_max_requests=max(1, rate_max),
            rate_limit_window_seconds=max(1, rate_win),
        )
