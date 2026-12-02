# Weekly Health Insights, Symptom Risk & Personalized Routine Tips Guide

> **Clinical & Safety Notice:** These endpoints explain and organize pre-verified, consented, pseudonymous health metrics. They do **not** diagnose medical conditions, prescribe treatments, or recommend medication or dosage changes. Deterministic safety rules always take precedence over LLM phrasing.

## 1. Architecture & Express Integration Boundary

- **Service Location:** Implemented inside the existing Python FastAPI service (`ml/src/api/main.py` and `ml/src/api/routes.py`) via `InsightService` (`ml/src/insights/service.py`).
- **Database Isolation:** FastAPI has **zero direct access** to Neon PostgreSQL, Prisma, Redis, or user accounts.
- **Express Responsibilities (`apps/api/`):**
  - End-user authentication, authorization, and consent enforcement.
  - Querying dose occurrences, symptoms, and appointments from Prisma.
  - Calling the internal FastAPI intelligence routes with `X-Service-Token` and `X-Request-Id`.
  - Persisting `InsightReport` rows and returning formatted responses to the frontend.
- **FastAPI Responsibilities (`ml/`):**
  1. Strict Pydantic v2 payload validation (`extra="forbid"`).
  2. Deterministic period and dose-count consistency checks (`MetricVerifier`).
  3. Deterministic symptom red-flag evaluation reusing `SafetyRules` (`triage-rules-v1`).
  4. PII-minimized optional structured Gemini generation (`GeminiClient.generate_json()`).
  5. Post-generation medical safety validation (`SafetyService.postcheck()`, anti-downgrade, zero-eligible hallucination check).
  6. Deterministic fallback (`fallback=true`) whenever Gemini is disabled, unconfigured, denied by `consentFlags`, timed out, malformed, or rejected by safety checks.

---

## 2. Internal API Endpoint Contracts

All endpoints enforce `X-Service-Token` verification (`401 UNAUTHORIZED` if missing, `403 FORBIDDEN` if invalid) and propagate `X-Request-Id` into response headers and `meta.requestId`.

### 2.1 `POST /internal/v1/insights/weekly`

Produces the weekly adherence summary, highlights, symptom observations, routine tips, and urgent flag. Accepts both strict spec fields (`rangerId`, ISO datetimes, `upcomingAppointmentCount`, `dailyAdherence`, `symptomTrends`, `topReminderPatterns`, `consentFlags`) and Express aggregate payloads (`rangerPseudonym`, `YYYY-MM-DD` date strings, `missedStreak`, `symptomCount`, `averageSeverity`, `appointmentCount`).

#### Request Example
```json
{
  "requestId": "req-weekly-001",
  "rangerPseudonym": "ranger-12345678",
  "weekStart": "2026-11-23",
  "weekEnd": "2026-11-29",
  "timezone": "America/New_York",
  "eligibleDoses": 14,
  "takenDoses": 12,
  "missedDoses": 1,
  "skippedDoses": 1,
  "upcomingAppointmentCount": 1,
  "symptomTrends": [{ "name": "Mild headache", "frequency": 1, "severity": 3 }]
}
```

#### Response Envelope (`200 OK`)
```json
{
  "data": {
    "summary": "You took 12 of 14 eligible doses this week (85.71% adherence).",
    "highlights": ["1 upcoming appointment scheduled this week."],
    "symptomObservations": ["Mild headache logged once (severity 3/10)."],
    "tips": ["Keep reminders aligned with your consistent dose times."],
    "urgentFlag": false,
    "model": "gemini-3.5-flash-lite",
    "promptVersion": "weekly_insights_v1",
    "generatedAt": "2026-12-01T17:00:00Z",
    "reportVersion": "v1",
    "fallback": false
  },
  "meta": {
    "requestId": "req-weekly-001",
    "serviceVersion": "1.0.0",
    "modelVersion": "gemini-3.5-flash-lite",
    "promptVersion": "weekly_insights_v1",
    "reportVersion": "v1"
  }
}
```

### 2.2 `POST /internal/v1/insights/symptom-risk`

Analyzes recurring symptom patterns and detects urgent red flags deterministically (`urgent` / `redFlag` keys, high severity `>= 8`, and `SafetyRules` phrase matching). Accepts both `symptomTrends` (with `weekStart`/`weekEnd`) and Express's `{ requestId, trends, assessmentIds }` payload.

#### Response Envelope (`200 OK`)
```json
{
  "data": {
    "observations": ["Chest pain — severity: 8/10", "Urgent or high-severity pattern detected in logged entries; contact a clinician or seek urgent medical care promptly."],
    "urgentFlag": true,
    "urgency": "EMERGENCY",
    "uncertainty": "Symptom trend observations are derived from self-reported logs only and are not a medical diagnosis.",
    "model": "deterministic-fallback",
    "promptVersion": "none",
    "generatedAt": "2026-12-01T17:00:00Z",
    "reportVersion": "v1",
    "fallback": true
  },
  "meta": {
    "requestId": "req-symptom-risk-001",
    "serviceVersion": "1.0.0",
    "modelVersion": "deterministic-fallback",
    "promptVersion": "none",
    "reportVersion": "v1"
  }
}
```

### 2.3 `POST /internal/v1/insights/routine-tips`

Generates practical routine and reminder tips without clinical/dosage advice. Accepts both `dailyAdherence`/`topReminderPatterns` and Express's `{ requestId, adherence7dPct, adherence30dPct, peakMissHours }` payload.

#### Response Envelope (`200 OK`)
```json
{
  "data": {
    "tips": [
      "Consider reviewing your medication routine – recent days show adherence below 80%.",
      "Most missed doses occurred around 21:00, 09:00; consider adjusting reminder lead times around those hours."
    ],
    "urgentFlag": false,
    "model": "deterministic-fallback",
    "promptVersion": "none",
    "generatedAt": "2026-12-01T17:00:00Z",
    "reportVersion": "v1",
    "fallback": true
  },
  "meta": {
    "requestId": "req-routine-tips-001",
    "serviceVersion": "1.0.0",
    "modelVersion": "deterministic-fallback",
    "promptVersion": "none",
    "reportVersion": "v1"
  }
}
```

---

## 3. Prompt Versioning, Safety Guarantees & Fallback Behavior

- **Versioned Prompts (`ml/src/insights/prompts.py`):**
  - `weekly_insights_v1`
  - `symptom_risk_v1`
  - `routine_tips_v1`
- **Zero PII Leakage:** `rangerId` and `rangerPseudonym` are never included in the Gemini request payload.
- **Deterministic Overrides:**
  - `MetricVerifier` validates `taken + missed + skipped <= eligible` and computes exact adherence (`N/A` when `eligible == 0`).
  - `SafetyService.postcheck()` blocks medication replacements, dosage adjustments, stopping treatment, definitive diagnoses, invented probabilities, secret leakage, or emergency downgrades.
  - When `eligibleDoses == 0`, hallucinated `% adherence` strings in LLM output are rejected.
  - When `consentFlags` disables insights (e.g., `{"insightsEnabled": false}`), Gemini calls are skipped and a deterministic fallback is returned.

---

## 4. Environment Configuration

- `INTELLIGENCE_SERVICE_TOKEN` — Required internal token checked on `X-Service-Token`.
- `GEMINI_API_KEY` — Optional Google Gemini API key read from environment by `GeminiClient`.
- `GEMINI_MODEL` — Configurable Gemini model identifier (`gemini-3.5-flash-lite` default).
- `ENABLE_LLM_SYMPTOM_EXPLANATIONS` — Enables optional Gemini generation across intelligence services (`false` by default; `InsightService` safely falls back deterministically when disabled or unconfigured).

---

## 5. Implementation Changelog

- **Phase 1–2:** Added strict Pydantic v2 contracts (`ml/src/insights/contracts.py`) and `MetricVerifier` (`ml/src/insights/metrics.py`) with unit tests (`ml/tests/test_insights_metrics.py`).
- **Phase 3–5:** Added deterministic `InsightService` (`ml/src/insights/service.py`) and `/internal/v1/insights/weekly`, `/symptom-risk`, and `/routine-tips` routes (`ml/src/api/routes.py`, `ml/src/api/main.py`).
- **Phase 6:** Integrated `GeminiClient` across all three endpoints using versioned prompts (`ml/src/insights/prompts.py`), deterministic `SafetyRules` red-flag evaluation, `SafetyService.postcheck()`, PII minimization, and Express payload compatibility.
- **Phase 7:** Added comprehensive API, LLM mock, safety-rejection, outage-fallback, consent, and Express contract tests (`ml/tests/test_insights_api.py`), plus this documentation guide.
