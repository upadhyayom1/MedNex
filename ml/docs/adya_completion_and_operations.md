# Ranger Med-Core Intelligence Layer — ADYA Operations, Monitoring & Completion Guide

> **Clinical & Data Boundary Notice:** FastAPI operates purely as a stateless intelligence service inside `ml/`. It does **not** connect to Neon PostgreSQL, Prisma, Redis, or external user accounts.

## 1. Complete Internal API Inventory (`/internal/v1`)

| Method & Path | Service Method | Auth (`X-Service-Token`) | Notes |
|---|---|---|---|
| `GET /internal/v1/health/live` | `live()` | Unauthenticated | Process health only; zero secrets |
| `GET /internal/v1/health/ready` | `ready()` | Required | Reports `modelStatus` (`loaded` / `baseline_only`), `rulesetVersion`, `catalogVersion`, `llmConfigured` |
| `GET /internal/v1/metadata/models` | `PredictionApiService.describe_models()` | Required | Active & approved model versions, `feature_schema_version`, baseline fallback availability |
| `GET /internal/v1/metadata/metrics` | `IntelligenceMetricsTracker.snapshot()` | Required | Aggregate volume, fallback rate, risk-band counts, mean predicted probability (zero PII/prose) |
| `POST /internal/v1/predictions/missed-dose` | `PredictionApiService.predict_one()` | Required | Single occurrence forecast with strict `asOf` leakage check |
| `POST /internal/v1/predictions/missed-dose/batch` | `PredictionApiService.predict_batch()` | Required | Up to 100 occurrences; order-preserving with per-item `ERROR` isolation |
| `POST /internal/v1/predictions/explain` | `PredictionApiService.explain_prediction()` | Required | Top-3 interpretable factors; preserves `storedPrediction` values if provided |
| `POST /internal/v1/symptoms/assess` | `TriageService.assess()` | Required | Rules-first red-flag triage + optional Gemini explanation |
| `POST /internal/v1/symptoms/reassess` | `TriageService.assess()` | Required | Stateless reassessment referencing `priorAssessmentId` |
| `POST /internal/v1/assistant/respond` | `AssistantService.respond()` | Required | Confidence/answerability gate, consent context minimization, pre/postcheck |
| `POST /internal/v1/capsules/explain` | `CapsuleExplanationService.explain()` | Required | Separates user-entered capsule fields from verified/unknown clinical facts |
| `POST /internal/v1/insights/weekly` | `InsightService.generate_weekly()` | Required | Metric-verified weekly summary with consent gate & deterministic fallback |
| `POST /internal/v1/insights/symptom-risk` | `InsightService.symptom_risk()` | Required | Red-flag-gated symptom trend analysis & uncertainty statement |
| `POST /internal/v1/insights/routine-tips` | `InsightService.routine_tips()` | Required | Practical reminder/schedule tips without clinical or dosage advice |

---

## 2. Monitoring & Drift Checks (`ml/src/monitoring.py`)

- **Runtime Metrics (`GET /internal/v1/metadata/metrics`):** Tracks request counts, error counts, fallback rate per endpoint, risk band distribution, model version usage, and mean predicted miss probability.
- **Feature Drift (`compute_feature_drift_psi`):** Computes Population Stability Index (PSI) between reference training features and recent consented batches (`PSI < 0.1` stable, `0.1–0.25` moderate shift, `> 0.25` investigate).
- **Matured Outcome Calibration (`evaluate_matured_calibration`):** Computes Brier score, observed positive rate, and precision/recall at alert threshold (`0.45`) once finalized outcomes arrive from Express exports.

---

## 3. Deployment & Rollback Runbook

### 3.1 OpenAPI Contract Generation
Run from repository root:
```powershell
python ml/scripts/export_openapi.py
```
Outputs private contract specification to `ml/docs/openapi.internal.v1.json`.

### 3.2 ML Model Promotion & Rollback
- All exported artifacts start as `approval_status = "PENDING_REVIEW"` (`ml/artifacts/missed-dose-v1.0.0/manifest.json`). While unapproved, `PredictionApiService` runs safely in `baseline_only` mode (`DeterministicRulesBaseline`, `BASELINE_VERSION = "missed-dose-baseline-v1"`).
- **Promote an evaluated artifact:**
  ```python
  from src.registry import ModelRegistry
  reg = ModelRegistry()
  reg.approve_version("missed-dose-v1.0.0", set_active=True)
  ```
- **Roll back to a prior approved artifact** (or clear `active_version` in `registry_index.json` to revert immediately to deterministic `baseline_only`):
  ```python
  reg.rollback("missed-dose-v1.0.0")
  ```

### 3.3 Prompt Version Rollback
- Prompt versions are explicitly pinned in code (`symptom-explain-v1`, `assistant-v1`, `capsule-explain-v1`, `weekly_insights_v1`, `symptom_risk_v1`, `routine_tips_v1`).
- Setting `ENABLE_LLM_SYMPTOM_EXPLANATIONS=false` in the FastAPI environment immediately disables all Google Gemini calls across Symptom, Assistant, Capsule, and Insights endpoints and serves deterministic fallbacks (`fallback=true`) with zero downtime.

---

## 4. Human Release Gates (Pre-Production)
1. **Clinician Review:** Qualified clinical review and sign-off on `ml/docs/clinician_review_symptom_rules.md` and `ml/src/symptoms/data/red_flag_rules_v1.json`.
2. **Real Consented Evaluation Data:** Offline dataset `ml/data/raw/missed_dose.csv` has unverified provenance; evaluate and calibrate on real de-identified Express exports before promoting any ML artifact to `APPROVED` in production.
