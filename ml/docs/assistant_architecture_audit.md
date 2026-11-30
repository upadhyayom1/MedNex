# AI Health Assistant — Repository Audit & Architecture Plan

## 1. Existing Intelligence & Backend Inventory

### Inside `ml/`
- **Missed-Dose Prediction:** `ml/src/{config,validation,features,baseline,model,calibration,explanation,registry,prediction}.py` + `ml/training/*`.
- **Symptom Checker & Safety Engine:** `ml/src/symptoms/{constants,contracts,exceptions,catalog,normalization,safety_rules,explanations_kb,openai_client,triage}.py` + `ml/src/symptoms/data/*.json`.
- **Internal FastAPI Application (`ml/src/api/`):**
  - `main.py`: `create_app()`, `_RequestSizeAndIdMiddleware` (max request bytes + `X-Request-Id`), and `ErrorEnvelope`/`SymptomServiceError` handlers.
  - `auth.py`: `verify_service_token` using constant-time `hmac.compare_digest` against `INTELLIGENCE_SERVICE_TOKEN`.
  - `logging.py`: `log_internal_event` (metadata-only structured logging, zero clinical prose/PII).
  - `routes.py`: `/internal/v1/health/{live,ready}`, `/internal/v1/symptoms/{assess,reassess}`.

### Outside `ml/` (Read-Only Reference — Untouched)
- `apps/api/src/modules/assistant/assistant.service.js`: owns conversations/messages in Neon PostgreSQL via Prisma, computes consented context (`capsules`, `adherence7d`, `recentSymptoms`, `contextEnabled`), sends bounded `priorTurns` (up to 6 turns), and calls `IntelligenceClient.respondAssistant`.
- `apps/api/src/integrations/intelligence/intelligence.client.js`: calls `POST /internal/v1/assistant/respond` with `x-service-token` and `x-request-id`, validating `{ data: { answer, safetyCategory, suggestedActions, disclaimerRequired }, meta: { requestId, modelVersion, promptVersion } }`.
- `packages/contracts/v1/internal-intelligence.examples.json` & `envelope.schema.json`: canonical HTTP contract and error envelope.

## 2. Reusable Components & Integration Gaps Identified

1. **Reusable auth, logging, envelopes & error handling:** `ml/src/api/{auth,logging,config,main}.py` and `ResponseMeta` / `ErrorEnvelope` / `ErrorCode` in `ml/src/symptoms/contracts.py`.
2. **Reusable urgent & red-flag detection:** `SafetyRules` (`ml/src/symptoms/safety_rules.py`) and `SymptomCatalog` (`ml/src/symptoms/catalog.py`) can be invoked directly by the assistant's urgent precheck so chest pain, breathing difficulty, anaphylaxis, stroke signs, crisis/overdose, and severe bleeding escalate immediately.
3. **OpenAI client extension needed:** `ml/src/symptoms/openai_client.py` currently targets the symptom-checker payload (`LLMExplanationPayload`). It will be extended with a generic `generate_json(...)` method (centralizing `OPENAI_API_KEY`, timeouts, limited retries, token limits, and latency/token telemetry) so the assistant reuses `OpenAIClient` without duplicating HTTP calls.
4. **Express payload variance (contract gap handled safely in `ml/`):** `internal-intelligence.examples.json` uses `consentedContext.adherence7dPct`, while `assistant.service.js` sends `consentedContext.contextEnabled`, `adherence7d`, `capsules`, and `recentSymptoms`. The assistant's Pydantic schema will accept both shapes strictly (while rejecting PII such as `email`, `phone`, `name`, or raw user accounts).
5. **External integration note:** Once `/internal/v1/assistant/respond` is mounted on `ml/src/api/routes.py`, Express only needs `INTELLIGENCE_BASE_URL` and matching `INTELLIGENCE_SERVICE_TOKEN` configured; Express already implements `POST /internal/v1/assistant/respond` in `intelligence.client.js` and `assistantRespondResponseSchema` preserves optional new fields (`answerability`, `confidenceLevel`, `requiresProfessional`, `supportingInformation`, `fallback`, `model`, `generatedAt`).

## 3. Phased Implementation Plan (Strictly Inside `ml/`)

1. **Phase 1 (Current):** Repository audit, architecture plan, `ml/src/assistant/__init__.py`.
2. **Phase 2:** Contracts, enums, question classifier, and `AnswerabilityService` (`SAFE_TO_ANSWER`, `ANSWER_WITH_LIMITATIONS`, `NEEDS_VERIFIED_INFORMATION`, `PROFESSIONAL_DECISION_REQUIRED`, `URGENT_OR_EMERGENCY`, `UNSUPPORTED`).
3. **Phase 3:** Deterministic safety prechecks, medicine-replacement & dosage-change refusals, symptom-checker urgency reuse, and deterministic fallback templates.
4. **Phase 4:** Consent-aware `ContextBuilder` (minimization, bounded turns, cross-user isolation, no fabricated history).
5. **Phase 5:** Shared `OpenAIClient` structured assistant generation, versioned prompt (`assistant-v1`), bounded retries/timeouts, and fallback.
6. **Phase 6:** `SafetyService` output post-checks, `AssistantService.respond()` orchestration, and `POST /internal/v1/assistant/respond` route registration.
7. **Phase 7:** Comprehensive unit, API, safety, prompt-injection, outage, and context-isolation tests.
8. **Phase 8:** Complete assistant documentation and final verification across the entire `ml/` suite.
