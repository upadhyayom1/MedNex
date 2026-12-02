"""Verify Gemini credentials and schema generation with a synthetic prompt."""

from pydantic import BaseModel, ConfigDict

from src.api.config import ApiSettings
from src.symptoms.gemini_client import GeminiClient


class ProbeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str


settings = ApiSettings.from_env()
if not settings.enable_llm_explanations:
    raise SystemExit("Set ENABLE_LLM_SYMPTOM_EXPLANATIONS=true and recreate the intelligence container.")

client = GeminiClient(model=settings.gemini_model)
result = client.generate_json(
    system_prompt="Return a JSON object with a short acknowledgment of the test.",
    user_payload={"test": "MedNex connectivity check with synthetic input"},
    response_model=ProbeResult,
    prompt_version="gemini-connectivity-v1",
)
if not result.succeeded or not isinstance(result.parsed, ProbeResult):
    raise SystemExit(f"Gemini connectivity check failed: {result.reason} (model: {client.model}).")

print(f"Gemini structured generation succeeded ({result.model_identifier}).")
