# Capsule / Medicine Explanation — Implementation Audit (Phase 0)

## 1. Repository & Reusable Infrastructure Audit

### Existing `ml/` Infrastructure to Reuse (Zero Duplication)
- **FastAPI Entry Point & Router:** `ml/src/api/main.py` (`create_app()`, `_RequestSizeAndIdMiddleware`, `ErrorEnvelope` exception handlers) and `ml/src/api/routes.py` (`/internal/v1` router).
- **Internal Service Auth & Logging:** `ml/src/api/auth.py` (`verify_service_token` via constant-time `hmac.compare_digest` on `X-Service-Token`) and `ml/src/api/logging.py` (`log_internal_event` — metadata-only, zero medicine names/notes/secrets logged).
- **Common Envelopes & Error Codes:** `ResponseMeta`, `ErrorDetail`, `ErrorEnvelope` (`ml/src/symptoms/contracts.py`), `ErrorCode`, `SERVICE_VERSION` (`ml/src/symptoms/constants.py`), and `SymptomServiceError` / `SymptomValidationError` (`ml/src/symptoms/exceptions.py`).
- **Shared OpenAI Client:** `OpenAIClient.generate_json(...)` (`ml/src/symptoms/openai_client.py`) already centralizes `OPENAI_API_KEY`, timeouts, bounded retries, Pydantic validation, and latency/token telemetry.
- **Existing Safety & Emergency Rules:** `SafetyRules` (`ml/src/symptoms/safety_rules.py`), `AnswerabilityService` & `SafetyService` (`ml/src/assistant/{answerability,safety}.py`) for urgent/overdose/allergy detection and medication-change/replacement blocks.

### Express Contract & Caller Audit (Read-Only Reference — Outside `ml/`)
- `apps/api/src/modules/capsules/capsules.service.js` (`CapsuleService.explain`) calls `intelligenceClient.explainCapsule({ requestId, capsule })`.
- `apps/api/src/integrations/intelligence/intelligence.client.js` calls `POST /internal/v1/capsules/explain` and validates:
  - Request: `{ requestId, capsule: { id, name, strength, unit, dosageInstructions, route } }`.
  - Response `data`: requires `plainLanguageExplanation`, `routineTips`, `knownFacts`, `unknownFactsWarning` (and permits additional structured fields).
  - Response `meta`: `{ requestId, serviceVersion?, modelVersion?, promptVersion? }`.
- `packages/contracts/v1/internal-intelligence.examples.json` (`capsulesExplain`) uses `promptVersion: "capsule-explain-v1"` (or `capsule_explanation_v1`).

### Trusted Medicine Knowledge Source Audit
- **Status:** No verified drug monograph, interaction database, or clinical formulary exists in the repository.
- **Policy:** Never treat OpenAI general knowledge as a verified drug source. Clearly separate `userProvidedDetails` from `verifiedDetails` (populated only when an explicit verified source is supplied in the request) and explicitly label missing medicine-specific facts under `unknownDetails` and `unknownFactsWarning`.

## 2. Implementation Plan (Strictly Inside `ml/`)
1. **Phase 1:** Pydantic contracts & schemas (`ml/src/capsules/contracts.py`, `constants.py`) supporting both Express's nested `capsule` payload and partial top-level capsule fields, plus schema tests.
2. **Phase 2:** `CapsuleExplanationService` (`ml/src/capsules/service.py`) normalizing details, separating user-provided vs. verified vs. unknown facts, and deterministic fallback logic.
3. **Phase 3:** Versioned prompt (`ml/src/capsules/prompts.py`, `capsule_explanation_v1`) and shared `OpenAIClient.generate_json()` structured generation (`ml/src/capsules/llm_generator.py`).
4. **Phase 4:** Capsule-specific safety prechecks & postchecks (`ml/src/capsules/safety.py`) reusing `SafetyService` and `SafetyRules`.
5. **Phase 5:** Mount `POST /internal/v1/capsules/explain` in `ml/src/api/routes.py` and `ml/src/api/main.py` with auth, request-ID propagation, privacy-safe logging, and API tests.
6. **Phase 6:** Final documentation (`ml/docs/capsules_guide.md`) and full regression test verification across missed-dose, symptom checker, AI assistant, and capsule explanation.
