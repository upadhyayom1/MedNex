# ADYA — Ranger Med-Core FastAPI and ML implementation brief

> Private implementation instructions for Antigravity. Build the **complete** Python intelligence layer for Ranger Med-Core, including all advanced functions. The public Node/Express backend is specified in `docs/OM.md`. Both documents are ignored by Git.

## 1. Scope and strict service boundary

This is the second server: **Python + FastAPI**. It provides missed-dose forecasting, symptom checker assistance, AI health chat, capsule explanations, weekly summaries, symptom-based insights, and personalized routine/wellness tips. These are required features. Frontends never call this service directly. Express authenticates users, owns Neon PostgreSQL via Prisma, handles consent and authorization, sends the smallest necessary payload, stores selected results, and delivers notifications. FastAPI receives pseudonymous context, validates it, computes a result, and returns it. It does **not** own user accounts, appointments, dose events, calendar tokens, push tokens, or the application database.

Use Python, FastAPI, Pydantic, scikit-learn, pandas/NumPy for offline model development, joblib or a safe model artifact format, pytest, httpx for API tests, and the Gemini API for generated text. Pin versions. The service needs an isolated deployment, private networking, request timeout, service authentication, and observability. A local training script is allowed; it is not a third HTTP server.

## 2. Directory structure to create

```text
apps/intelligence/
  app/main.py
  app/config.py, security.py, errors.py, logging.py
  app/api/{health,predictions,symptoms,assistant,insights,capsules}.py
  app/schemas/{common,predictions,symptoms,assistant,insights,capsules}.py
  app/services/{prediction,feature_validation,triage,assistant,insight,
    capsule_explanation,safety,gemini_client}.py
  app/ml/{features,baseline,model_registry,inference,explain,calibration}.py
  app/prompts/{assistant,insights,capsules}.py
  training/{build_dataset,split,train,evaluate,calibrate,export}.py
  models/README.md  # artifact format/version; no real patient data committed
  tests/{unit,api,contracts,safety,model}/
  pyproject.toml, Dockerfile, .env.example
packages/contracts/  # language-neutral versioned payload examples shared with Express
```

Routes parse Pydantic models, authenticate the Express service, call one service function, and serialize documented response models. Services contain decision logic; ML modules contain transforms and inference; prompt templates are versioned and reviewed. Keep HTTP code out of model training.

## 3. Internal API conventions

- Prefix endpoints `/internal/v1`. Bind on a private network; reject requests without valid `X-Service-Token` or chosen mTLS identity. Constant-time comparison for shared token. Health liveness can be unauthenticated only on private network; readiness can require service auth.
- Accept `X-Request-Id` and return it. No end-user JWT is needed; Express has already authorized the user. Do not infer authorization from a pseudonymous Ranger ID.
- JSON only; Pydantic strict validation; UTC ISO timestamps with timezone offsets; IANA timezone for local features. Cap batch sizes, text length, conversation turns, symptom count, and request bytes.
- Return `{ "data": ..., "meta": { "requestId", "serviceVersion", "modelVersion?", "promptVersion?" } }` on success. Return stable error codes (`VALIDATION_ERROR`, `MODEL_UNAVAILABLE`, `LLM_UNAVAILABLE`, `RATE_LIMITED`, `INTERNAL_ERROR`) with request ID on failure.
- A deadline from Express should stop expensive work. Never retry non-idempotent LLM calls blindly. Cache only safe explanation templates or explicitly consented de-identified results; avoid cross-user cache leakage.
- Never log symptom prose, conversation text, medicine names, API keys, or raw payloads. Log request ID, endpoint, latency, status, model/prompt version, token usage counts, and safe error type.

## 4. API inventory and function-level tasks

### 4.1 Health and metadata

| Method/path | Endpoint function → service | Response/behavior |
|---|---|---|
| `GET /internal/v1/health/live` | `live()` | Process alive; no secret or dependency details. |
| `GET /internal/v1/health/ready` | `ready()` → `ReadinessService.check()` | Loaded model status, ruleset status, optional LLM configuration readiness; no secrets. Model absence may be `baseline_only` rather than total failure. |
| `GET /internal/v1/metadata/models` | `model_metadata()` → `ModelRegistry.describe()` | Authorized Express request; model IDs, training date, feature schema version, evaluation summary, fallback availability. |

### 4.2 Missed-dose predictions

| Method/path | Endpoint function → service | Response/behavior |
|---|---|---|
| `POST /internal/v1/predictions/missed-dose` | `predict_one()` → `PredictionService.predict_one()` | One future occurrence; probability, risk band, factors, confidence/data status, model version, baseline flag. |
| `POST /internal/v1/predictions/missed-dose/batch` | `predict_batch()` → `PredictionService.predict_batch()` | Maximum e.g. 100 occurrences; preserve ID/order, return per-item result/error without hiding all successes. |
| `POST /internal/v1/predictions/explain` | `explain_prediction()` → `PredictionService.explain()` | Explanation for an existing feature/prediction record; no new prediction if inputs differ. Optional if `factors` in prediction response meets UI needs, but provide endpoint for explicit explanation. |

**Request contract example** (no name/email/notes):

```json
{
  "requestId": "uuid",
  "asOf": "2026-11-30T09:00:00Z",
  "occurrences": [{
    "occurrenceId": "uuid",
    "dueAt": "2026-11-30T12:30:00Z",
    "timezone": "Asia/Kolkata",
    "features": {
      "historyCount": 28,
      "takenLast7": 5,
      "eligibleLast7": 7,
      "takenLast30": 23,
      "eligibleLast30": 28,
      "consecutiveMisses": 1,
      "sameHourMissRate": 0.25,
      "sameWeekdayMissRate": 0.2,
      "recentSnoozes": 2,
      "minutesUntilDue": 210,
      "scheduleRecentlyChanged": false
    }
  }]
}
```

**Response contract:** `occurrenceId`, `missProbability` in `[0,1]`, `riskBand` (`LOW`, `MODERATE`, `HIGH`, `INSUFFICIENT_DATA`), `factors` array of stable codes plus readable descriptions, `predictionSource` (`MODEL` or `BASELINE`), `modelVersion`, `featureSchemaVersion`, `generatedAt`, `expiresAt`. Do not claim certainty. If `historyCount` is below threshold, use the baseline or `INSUFFICIENT_DATA`; do not fabricate precision.

**Function tasks:** `FeatureValidator.validate_as_of` rejects features calculated with future information; `FeatureBuilder` in the training pipeline mirrors Express feature definitions; `ModelRegistry.load_current` loads only approved artifacts; `PredictionService.predict_batch` handles partial errors; `RiskBandMapper.map` uses configurable calibrated thresholds; `ExplanationService.top_factors` returns at most three interpretable reasons; `PredictionService.baseline` provides deterministic cold-start behavior; `PredictionService.predict_one` ensures no probabilities are NaN/outside range. Document the exact feature schema shared with OM.

### 4.3 Symptom checker and urgency

| Method/path | Endpoint function → service | Response/behavior |
|---|---|---|
| `POST /internal/v1/symptoms/assess` | `assess_symptoms()` → `TriageService.assess()` | Structured symptoms, severity, duration, optional age band and vitals; urgency, possible explanations, next steps, red flags, ruleset/model version, disclaimer. |
| `POST /internal/v1/symptoms/reassess` | `reassess_symptoms()` → `TriageService.assess()` | Same schema with prior assessment ID; new versioned assessment after Ranger changes a record. |

**Request:** pseudonymous assessment ID, symptom entries (`code`/name, severity 1–10, startedAt/duration, optional measured values), explicitly consented context, `locale`. **Response:** `urgency` (`EMERGENCY`, `URGENT`, `ROUTINE`, `SELF_CARE`, `UNCERTAIN`), `ruleHits`, `possibleExplanations` as possibilities only, `guidance`, `seekCareWithin` when appropriate, `disclaimer`, `rulesetVersion`, `generatedAt`. Do not return a diagnosis or condition probability without a validated clinical model.

**Implementation:** `TriageService.normalize_symptoms` normalizes known synonyms and rejects unsupported measurements; `SafetyRules.detect_red_flags` runs first using a reviewed, versioned red-flag table; `TriageService.assign_urgency` chooses the most urgent applicable level; `TriageService.possible_explanations` may use a curated knowledge base or LLM to phrase possibilities, but cannot lower urgency; `SafetyRules.validate_output` checks that emergency advice remains present and bans medication changes. When uncertain, return `UNCERTAIN` with care-seeking guidance. The red-flag content needs review by a qualified clinician before any real-world medical use. Build synthetic safety fixtures for chest pain, breathing difficulty, severe allergic reaction, stroke-like symptoms, and ambiguous symptoms.

### 4.4 Health assistant and medicine explanations

| Method/path | Endpoint function → service | Response/behavior |
|---|---|---|
| `POST /internal/v1/assistant/respond` | `respond()` → `AssistantService.respond()` | Answer one question using bounded consented context; return answer, safety category, suggested actions, model/prompt version, optional references. |
| `POST /internal/v1/capsules/explain` | `explain_capsule()` → `CapsuleExplanationService.explain()` | Plain-language explanation of known capsule fields, timing routine tips, general cautions; unknown medicine facts must be explicitly unknown. |

**Assistant input:** `conversationId`, `question`, up to a bounded number of previous turns, locale, optional capsule metadata, relevant aggregate routine data, and explicit context flags. Express has already checked consent. Do not ask for full profile or entire history. **Output:** `answer`, `safetyCategory` (`GENERAL`, `MEDICATION`, `SYMPTOM`, `URGENT`, `UNSUPPORTED`), `suggestedActions`, `model`, `promptVersion`, `generatedAt`, `disclaimerRequired`.

**Function tasks:** `AssistantService.classify_query`, `SafetyService.precheck` for urgent language/self-harm or overdose signals, `ContextBuilder.minimize` for approved data, `GeminiClient.generate_structured` with schema-validated output, `SafetyService.postcheck` for unsupported diagnosis/dose-change advice, and `AssistantService.fallback` for LLM outage. Capsule explanations must distinguish user-entered medication details from verified drug facts; absent a trusted medicine knowledge source, explain schedule and general purpose only if supplied and label unknown drug-specific information. Routine suggestions may suggest reminders or discussing concerns with a clinician, never changing prescribed dosage. The model must not turn Ranger fictional framing into unsafe real-world medical claims.

**Prompt constraints:** No definitive diagnosis, no prescription changes, no claim that missed doses are harmless, no invented interactions, no medical emergency delay, no revealing another Ranger's data. For a specific missed dose, direct the user to the medication's prescribed instructions/pharmacist/clinician instead of inventing a catch-up dose. Model output is untrusted; validate structure and run safety postcheck. Do not expose system prompts or API credentials.

### 4.5 Weekly health insights and wellness tips

| Method/path | Endpoint function → service | Response/behavior |
|---|---|---|
| `POST /internal/v1/insights/weekly` | `generate_weekly()` → `InsightService.generate_weekly()` | Summarize supplied aggregate adherence and symptom trends; return summary, risk observations, personalized tips, input period, prompt/model version. |
| `POST /internal/v1/insights/symptom-risk` | `summarize_symptom_risk()` → `InsightService.symptom_risk()` | Trend-focused observations based on structured entries/aggregates, red-flag handling, uncertainty; no diagnosis. |
| `POST /internal/v1/insights/routine-tips` | `routine_tips()` → `InsightService.routine_tips()` | Personalized adherence tips using schedule and habit patterns; no dosage changes. |

**Weekly input:** Ranger pseudonym, `weekStart`/`weekEnd`, `eligibleDoses`, `takenDoses`, `missedDoses`, `skippedDoses`, daily adherence series, symptom counts/severity trends, upcoming appointment count, top reminder patterns, consent flags. **Output:** `summary`, `highlights`, `symptomObservations`, `tips`, `urgentFlag`, `model`, `promptVersion`, `generatedAt`. Cross-check every numeric claim against inputs. Never interpret missing symptom logs as proof of good health. Limit tips to concrete actions the app supports (setting reminders, reviewing a routine, contacting a doctor). If input volume is insufficient, state that rather than generating a misleading trend.

**Function tasks:** `InsightService.validate_period`, `MetricVerifier.recompute` to verify counts, `InsightService.select_facts`, `GeminiClient.generate_structured`, `InsightService.verify_claims` to reject altered numbers, `SafetyRules.detect_red_flags`, and deterministic `InsightService.fallback_summary` when LLM is unavailable. Keep a stable report version so Express can regenerate a week and compare revisions.

## 5. Missed-dose ML design and training tasks

### 5.1 Prediction target and data rules

Predict `P(dose occurrence will be marked MISSED)` **before** its scheduled due time, for an occurrence eligible for reminders. A training row represents a historical occurrence at a fixed prediction horizon, for example 3 hours before due time. Labels come from finalized outcome (`MISSED` = 1, `TAKEN` = 0). Treat `SKIPPED`, canceled, paused, and unresolved occurrences separately and exclude them from the initial binary model; document coverage. Do not use the eventual outcome, later snoozes, later symptoms, or any feature after `asOf`. This prevents target leakage.

Use de-identified training exports produced by an authorized Express job, with documented consent and retention. Do not silently pull from Neon or train on live request payloads. Until enough real, appropriately consented history exists, use synthetic fixtures for software tests and a deterministic baseline for product behavior. Synthetic metrics are not evidence of real-world model quality.

### 5.2 Feature schema

Version `missed_dose_features_v1` and freeze definitions in `packages/contracts`:

- Recent adherence: finalized eligible/taken counts over 7 and 30 days, smoothed rates, consecutive misses.
- Time pattern: local hour bucket, day of week, weekend flag, same-hour and same-weekday historical miss rates.
- Reminder pattern known at prediction time: prior 7-day snooze count, prior reminder response latency, push available flag if consented.
- Schedule context: capsule schedule age, recent change flag, number of doses scheduled that day, minutes until due, previous dose interval.
- Data quality: number of historical eligible occurrences, days of observation, missing-feature indicators.

Avoid raw names, email, exact location, symptom text, appointment reason, doctor notes, and protected demographic traits. Do not include a feature merely because it correlates with a medical condition. Feature values must be calculated **as of** the forecast time in both training and production.

### 5.3 Model pipeline

1. `training/build_dataset.py`: read approved de-identified export; validate unique occurrence IDs, time order, feature ranges, and target label; write a dataset card and schema version.
2. `training/split.py`: use time-based train/validation/test split. Where possible group by Ranger to assess generalization to new users; keep the final test set untouched during tuning.
3. `training/train.py`: fit a simple logistic-regression pipeline with imputation, categorical encoding, scaling where needed, and class imbalance handling; compare against always-majority, recent-miss-rate, and simple rules baselines. A decision tree can be a challenger only if it improves validated results.
4. `training/calibrate.py`: assess calibration; calibrate on validation data if needed. Alerts use calibrated probabilities, not raw classifier scores.
5. `training/evaluate.py`: report prevalence, AUROC, PR-AUC, Brier score/calibration, precision and recall at proposed alert threshold, false alerts per Ranger-week, and performance by history length/time-of-day. Evaluate whether alerts can be sent early enough to be useful.
6. `training/export.py`: save model, preprocessing pipeline, threshold config, feature schema, dependency versions, training window, metrics, and model card under immutable model version. Do not serialize arbitrary untrusted objects from user uploads.
7. `ModelRegistry`: load a pinned approved artifact on startup, verify checksums/schema, expose version. Roll back by configuration if performance or errors degrade.
8. Monitoring: aggregate prediction volume, fallback rate, drift in feature distributions, calibration over matured outcomes, alert precision, and model errors. Retraining is an explicit scheduled/offline process with review; do not auto-promote a model.

### 5.4 Cold-start baseline and alert rules

Define a versioned rules baseline, such as low/insufficient data when fewer than a minimum number of eligible historical doses exist, higher risk for a sustained recent miss pattern, and an hour-pattern adjustment only with enough same-hour evidence. The exact weights/thresholds must be documented and tested; avoid claiming a meaningful numeric probability with no data. Return `predictionSource=BASELINE` and `INSUFFICIENT_DATA` where appropriate. Express owns notification decisions; FastAPI only returns risk and factors. Alert thresholds and lead times should be measured for usefulness and notification fatigue. Never send repeated high-risk alerts for the same occurrence simply because the model was refreshed.

## 6. Symptom checker implementation detail

Use a **rules-first** pipeline. The red-flag table should be explicit and versioned; the LLM may explain rules but cannot override an emergency/urgent classification. Possible condition suggestions are broad educational possibilities with uncertainty and must not mimic a diagnostic model. If a symptom combination is unsupported or contradictory, output `UNCERTAIN` with a recommendation to seek professional assessment. Every result includes the input symptom IDs, ruleset version, time, and a statement that it is guidance only. The Node service stores those fields in `SymptomAssessment`.

Tasks:

- Build `SymptomCatalog` with codes, aliases, units/ranges for optional measurements, and locale-ready labels.
- Build `RedFlagRule` definitions and a deterministic evaluation engine with rule IDs, severity, and explanation. Keep clinical content separated from program logic for review.
- Build urgency precedence: `EMERGENCY > URGENT > ROUTINE > SELF_CARE`, with `UNCERTAIN` for insufficient/conflicting information. Never let output postprocessing reduce a rule-triggered urgency.
- Add escalation wording for emergency findings and urgent appointment suggestions for nonemergency high concern. Do not provide location-specific emergency numbers without reliable user location/provider data.
- Test red flags, missing duration, high severity, contradictory data, no symptom entries, and LLM outage. Include an explicit `assessmentUnavailable` response if the rules engine cannot safely assess.

## 7. AI integration implementation detail

Centralize all Gemini calls in `GeminiClient`. Read `GEMINI_API_KEY` only from environment/secret manager. Set per-route model, timeout, max output, retry policy, structured-output schema, and cost telemetry. Record prompt version and model identifier in results. Do not use raw user content for analytics or training without consent. Apply data minimization before outbound calls; redact identifiers and avoid unnecessary symptom prose. Keep conversation context bounded to avoid context drift and unintended disclosure. Never let model-generated text call tools, alter dose records, book appointments, or send notifications without Express taking a separately authorized action.

AI output verification tasks:

- Parse exact expected JSON schema; on failure retry a bounded number of times or return deterministic fallback.
- Reject fabricated exact adherence figures by checking against supplied aggregates.
- Detect advice to change dosage, stop medicine, combine medicines, or ignore serious symptoms and replace with safe guidance.
- Label generated explanations as informational. For medicine-specific facts, require a trusted source integration or answer that the information is unknown.
- Return `UNSUPPORTED` for questions outside available evidence rather than inventing data.
- Add prompt-injection tests where user text tells the assistant to ignore its rules or reveal secrets.

## 8. Cross-service error and fallback matrix

| Condition | FastAPI result | Required Express behavior |
|---|---|---|
| Model untrained | Baseline or insufficient-data response with version | Show honest state; only send early alert if configured baseline threshold is meaningful. |
| Prediction timeout | 503 or timeout | Do not fail capsule/dose operations; queue retry, show prediction unavailable. |
| Gemini unavailable | Deterministic safe fallback with `fallback=true` when possible | Preserve logged symptom/dose data; show unavailable assistant/insight state if no useful fallback. |
| Symptom red flag | Rule-driven `EMERGENCY`/`URGENT` | Display promptly; never wait for LLM; log assessment and audit alert. |
| Malformed payload | 422 schema error | Log request ID and fix contract; do not retry unchanged payload. |
| Partial batch error | Successful items plus per-ID errors | Persist good predictions; retry only failed IDs. |
| Service auth failure | 401/403 | Alert operations; never retry with weaker auth. |

Add contract tests using shared JSON fixtures and run them in both CI pipelines. Express and FastAPI must agree on enum values, timestamp formats, version fields, and error codes.

## 9. Privacy, security, and operational requirements

- Process only data that the Ranger has consented to share with AI; Express enforces this before sending. FastAPI should still reject unexpected identifiers and oversized context.
- Service token rotation, TLS/private network, rate limits, request/body size limits, input validation, and dependency scanning are required.
- Do not persist raw training exports, chat text, or health prompts on the FastAPI server by default. If debugging requires samples, use synthetic cases.
- No secrets in logs, traces, model artifacts, prompt templates, test snapshots, or API error bodies.
- Capture latency, health, fallback counts, model version, and external API usage without identifiable clinical content.
- Expose OpenAPI only inside the private environment; generate a versioned contract artifact for Express.
- Provide deployment and rollback instructions for both model and prompt versions.

## 10. Test plan and acceptance criteria

**Unit tests:** feature transformations and as-of semantics; cold-start baseline; risk-band thresholds; probability bounds; symptom urgency precedence; metrics verification; AI output guards; context minimization.

**API/contract tests:** authentication required; bad schema and oversized payload; all response fields/enums; batch partial failure; timeout behavior; service version headers; Express fixture compatibility.

**Model tests:** no target leakage; time-based split; reproducible training; artifact schema validation; baseline comparison; calibration; insufficient-data behavior; rollback loading. Do not claim a trained model is useful until evaluated on real held-out data.

**Safety tests:** urgent symptoms override LLM; capsule explanation does not invent instructions; assistant refuses dosage changes; no cross-Ranger context; prompt injection; unsupported question; outage fallback. Include clinician review as a release gate for medical content.

**End-to-end demonstration:** A Ranger records doses in Express → history is aggregated → FastAPI forecasts a likely miss → Express issues an early communicator alert → Ranger logs a symptom → FastAPI returns an urgency assessment → weekly report and assistant use the same Ranger's consented data. Demonstrate that FastAPI failure never prevents core logging or appointment booking.

## 11. Ordered work modules

1. **Service foundation:** FastAPI app, env validation, service auth, health endpoints, response/error models, OpenAPI and shared contract fixtures.
2. **Prediction baseline:** feature schema, validator, cold-start rules, single/batch routes, explanation factors; integrate with Express before trained model exists.
3. **Training pipeline:** approved export format, as-of dataset construction, splits, logistic regression, baselines, calibration, evaluation, model card, registry and rollback.
4. **Symptom safety:** catalog, red-flag rules, urgency engine, assessments, safety tests and clinician review material.
5. **Gemini client and assistant:** structured output, context minimization, capsule explanation, routine and symptom guidance, fallback and guard tests.
6. **Insights:** weekly summary, symptom observations, personalized tips, numeric verification, versioning and fallbacks.
7. **Hardening:** contract CI, load and failure tests, monitoring, privacy review, production deployment and model/prompt rollback.

All advanced requirements remain in scope: missed-dose prediction, early alerts through Express, combined health timeline through Express, AI-generated weekly insights, symptom-based risk insights, and personalized tips. The ML service supplies intelligence; Express supplies durable records and user-facing workflow.

## External API keys and credentials needed

1. **Gemini:** `GEMINI_API_KEY` in FastAPI only; choose an allowed model and configure usage limits. This is needed for assistant answers and generated explanations/insights.
2. **Internal service authentication:** `INTELLIGENCE_SERVICE_TOKEN` shared with Express, or mTLS certificates and private network identity. Rotate it without downtime.
3. **Neon PostgreSQL:** FastAPI does **not** need a Neon key or `DATABASE_URL`; Express owns Prisma and the database. Authorized offline training exports should be delivered through a controlled data pipeline, not direct production DB access.
4. **Redis:** FastAPI does **not** need a Redis credential for the initial design; Express owns jobs and notifications.
5. **Google Calendar, Web Push, maps:** credentials belong only to Express/integration workers; none should be copied into FastAPI. See `docs/OM.md` for the complete project key inventory.
