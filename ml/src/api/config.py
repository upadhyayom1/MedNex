"""Runtime configuration for the internal FastAPI intelligence service."""

from __future__ import annotations

from dataclasses import dataclass
import os

from src.symptoms.constants import MAX_REQUEST_BYTES, SERVICE_VERSION


@dataclass(frozen=True)
class ApiSettings:
    """Environment-backed settings (no hardcoded secrets)."""

    service_version: str = SERVICE_VERSION
    service_token: str = ""
    enable_llm_explanations: bool = False
    max_request_bytes: int = MAX_REQUEST_BYTES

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
        return cls(
            service_version=SERVICE_VERSION,
            service_token=token,
            enable_llm_explanations=llm_flag,
            max_request_bytes=MAX_REQUEST_BYTES,
        )
