# Repository Audit & Symptom Checker Integration Plan

## 1. Repository Audit Findings (Phase 1)

- **Existing Express Backend (`apps/api/`):**
  - Owns user auth, RBAC, Prisma/Neon PostgreSQL persistence (`SymptomEntry`, `SymptomAssessment`, `SymptomRevision`), consent (`CareGrant`), and notifications.
  - Calls the Python intelligence service via `apps/api/src/integrations/intelligence/intelligence.client.js` using `INTELLIGENCE_BASE_URL` (default `http://localhost:8000`), `x-service-token` (`INTELLIGENCE_SERVICE_TOKEN`), and `x-request-id`.
  - Expects `POST /internal/v1/symptoms/assess` to return `{ data: { urgency, possibleExplanations, guidance, ruleHits, disclaimer, seekCareWithin, ... }, meta: { requestId, rulesetVersion, modelVersion, ... } }` per `packages/contracts/v1/envelope.schema.json` and `packages/contracts/v1/internal-intelligence.examples.json`.
  - Includes an Express-side emergency fallback (`apps/api/src/modules/symptoms/red-flags.js`) when FastAPI is unavailable.
- **Existing FastAPI Service:** None existed prior to this audit (`apps/` only contains `apps/api/`).
- **Existing `ml/` Package:** Contains the completed, tested Missed-Dose ML pipeline (`ml/src/`, `ml/training/`, `ml/tests/`, `ml/artifacts/`, `ml/reports/`).

## 2. Boundary & Implementation Structure (All inside `ml/`)

All symptom checker, safety engine, optional LLM integration, and internal FastAPI route modules are implemented strictly inside `ml/` without modifying any files outside `ml/`:

- `ml/src/symptoms/` — constants, contracts, catalog, normalization, red-flag rules, triage service, safe explanations, optional Google Gemini client wrapper (`gemini_client.py`).
- `ml/src/api/` (Phase 7) — FastAPI entry point, `X-Service-Token` authentication, request-ID middleware, envelope error handlers, `/internal/v1/health/*`, `/internal/v1/symptoms/assess`, and `/internal/v1/symptoms/reassess`.
- **Minimal external integration note (for deployment outside `ml/`):** Point `INTELLIGENCE_BASE_URL` in `apps/api/.env` to the running `ml/` FastAPI process (`uvicorn src.api.main:app --app-dir ml`) and set matching `INTELLIGENCE_SERVICE_TOKEN`. Express already implements `POST /internal/v1/symptoms/assess` in `intelligence.client.js`; calling `/internal/v1/symptoms/reassess` on updates can optionally be wired in `apps/api` later without changing our contracts.
