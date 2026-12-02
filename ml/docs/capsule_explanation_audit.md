# Capsule / Medicine Explanation Architecture Audit

## 1. Reused Existing Infrastructure (`ml/src/`)
1. **FastAPI App & Router:** [ml/src/api/main.py](../src/api/main.py) (`create_app`) and [ml/src/api/routes.py](../src/api/routes.py) (`router` prefixed `/internal/v1`).
2. **Authentication & Request Tracing:** `verify_service_token` ([ml/src/api/auth.py](../src/api/auth.py)) with constant-time `X-Service-Token` check, `_RequestSizeAndIdMiddleware`, and `_resolve_request_id`.
3. **Privacy-Safe Logging:** `log_internal_event` ([ml/src/api/logging.py](../src/api/logging.py)) — logs only request ID, endpoint, status code, latency, and model/ruleset versions (never medicine names or dosage prose).
4. **Shared Gemini Client:** `GeminiClient.generate_json()` ([ml/src/symptoms/gemini_client.py](../src/symptoms/gemini_client.py)) with bounded timeouts, retries, usage telemetry, and `GEMINI_API_KEY` / `GEMINI_MODEL` env loading.
5. **Safety Postcheck & Response Envelopes:** `SafetyService.postcheck()` ([ml/src/assistant/safety.py](../src/assistant/safety.py)), `ResponseMeta` ([ml/src/symptoms/contracts.py](../src/symptoms/contracts.py)), and `ErrorEnvelope`.
6. **Configuration:** `ApiSettings.from_env()` ([ml/src/api/config.py](../src/api/config.py)).

## 2. Express Integration Contract (`POST /internal/v1/capsules/explain`)
Verified against [apps/api/src/integrations/intelligence/intelligence.client.js](../../apps/api/src/integrations/intelligence/intelligence.client.js) (`explainCapsule`) and [packages/contracts/v1/internal-intelligence.examples.json](../../packages/contracts/v1/internal-intelligence.examples.json):

- **Request:**
  - Header `X-Service-Token` (required) + `X-Request-Id`
  - Body: `{ "requestId"?: string, "capsule": { "id"?: string, "name": string, "strength"?: string, "unit"?: string, "dosageInstructions"?: string, "route"?: string, "scheduleSummary"?: string, "timing"?: string, "purpose"?: string, "verifiedFacts"?: string[] }, "locale"?: string }`
- **Response (`200 OK`):**
  - `data`: `plainLanguageExplanation`, `routineTips`, `knownFacts`, `unknownFactsWarning`, plus structured `userEnteredFields`, `verifiedFacts`, `unknownFacts`, `cautions`, `disclaimerRequired`, `fallback`, `model`, `promptVersion`, `generatedAt`
  - `meta`: `requestId`, `serviceVersion`, `modelVersion`, `promptVersion`
