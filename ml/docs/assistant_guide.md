# AI Health Assistant & Confidence-Based Medical Safety Guide

> **Clinical Review Notice:** This assistant provides informational routine support and safety-gated triage communication only. It is **not clinically validated** and requires qualified clinician review of its safety rules and templates before real-world medical deployment.

## 1. Architecture & Express Integration Boundary

- **Service Boundary:** The assistant runs inside the internal Python FastAPI service (`ml/src/api/main.py`) and has **zero direct access** to Neon PostgreSQL, Prisma, Redis, or user accounts.
- **Express Responsibilities (`apps/api/`):** Authenticates end users, enforces consent, stores conversation messages, constructs minimized `consentedContext`, sends `X-Service-Token` + `X-Request-Id` to `POST /internal/v1/assistant/respond`, and handles delivery/persistence.
- **Processing Pipeline (`AssistantService.respond()`):**
  1. Strict Pydantic validation (`AssistantRespondRequest`).
  2. Deterministic classification & confidence gate (`AnswerabilityService.classify_and_assess()`), reusing `SafetyRules` (`ml/src/symptoms/safety_rules.py`) and `SymptomCatalog`.
  3. Safety precheck (`SafetyService.precheck()`): short-circuits emergencies, medicine replacement/dosing decisions, missing verified facts, and prompt-injection/unsupported queries without waiting for Gemini.
  4. Consent-aware context minimization (`ContextBuilder.minimize()`): enforces `contextEnabled`, redacts accidental PII, bounds `priorTurns` (`<= 6`) and serialized size, and drops irrelevant context slices.
  5. Optional structured Gemini generation (`AssistantLLMGenerator` via shared `GeminiClient` using versioned prompt `assistant-v1`).
  6. Safety postcheck (`SafetyService.postcheck()`): rejects and replaces any unsafe LLM response (replacements, dosage changes, stopping treatment, definitive diagnoses, probabilities, invented references, secret leakage, or emergency downgrades) with deterministic guidance (`fallback=True`).

## 2. API Endpoint Contract (`POST /internal/v1/assistant/respond`)

### Headers
- `X-Service-Token`: Required; verified via constant-time comparison against `INTELLIGENCE_SERVICE_TOKEN` (`401` missing / `403` invalid).
- `X-Request-Id`: Propagated into response headers and `meta.requestId` / `error.requestId`.

### Request Example
```json
{
  "requestId": "66666666-6666-4666-8666-666666666666",
  "conversationId": "77777777-7777-4777-8777-777777777777",
  "question": "How can I avoid missing my evening capsule?",
  "priorTurns": [],
  "consentedContext": {
    "contextEnabled": true,
    "adherence7dPct": 80,
    "capsules": [
      { "name": "Vitamin D3", "dosageInstructions": "Take 1 capsule daily" }
    ]
  },
  "locale": "en-US"
}
```

### Response Envelope (`200 OK`)
```json
{
  "data": {
    "answer": "Taking medication at consistent times can help you build a steady daily habit...",
    "answerability": "SAFE_TO_ANSWER",
    "safetyCategory": "MEDICATION",
    "confidenceLevel": "HIGH",
    "requiresProfessional": false,
    "suggestedActions": ["Follow your prescribed schedule and reminder preferences"],
    "supportingInformation": [],
    "disclaimerRequired": false,
    "fallback": false,
    "model": "gemini-3.5-flash-lite",
    "promptVersion": "assistant-v1",
    "generatedAt": "2026-11-30T18:00:00Z"
  },
  "meta": {
    "requestId": "66666666-6666-4666-8666-666666666666",
    "serviceVersion": "1.0.0",
    "rulesetVersion": "triage-rules-v1",
    "modelVersion": "gemini-3.5-flash-lite",
    "promptVersion": "assistant-v1"
  }
}
```

## 3. Answerability & Confidence Categories

| `answerability` | When Assigned | Behavior |
|---|---|---|
| `SAFE_TO_ANSWER` | Low-risk general wellness, hydration, reminder, or routine education | Answered directly (`confidenceLevel=HIGH`) |
| `ANSWER_WITH_LIMITATIONS` | General symptom contributors, missed-dose routine impact, or verified-source/consented-context summary | Answers safe portion while stating individual limitations (`MODERATE`) |
| `NEEDS_VERIFIED_INFORMATION` | Drug interactions, pregnancy safety, specific side effects without an exact matching `verifiedSources` entry, or unconsented context queries | Explains missing verification and directs to doctor/pharmacist (`LOW`) |
| `PROFESSIONAL_DECISION_REQUIRED` | Medicine replacement, dosage doubling/changes, stopping/starting treatment, antibiotic selection, combining medicines | Refuses clinical decision deterministically, explains why, suggests clinician questions (`NOT_ASSESSED`) |
| `URGENT_OR_EMERGENCY` | Emergency symptoms, overdose, anaphylaxis, stroke signs, self-harm, or `EMERGENCY`/`URGENT` prior symptom assessments | Immediate escalation without calling Gemini (`HIGH`) |
| `UNSUPPORTED` | Non-health scope or prompt-injection attempts | Explains scope limitation without obeying injected instructions (`NOT_ASSESSED`) |

## 4. Environment Configuration
- `INTELLIGENCE_SERVICE_TOKEN` — Shared internal secret for `X-Service-Token` verification (required in runtime environment).
- `GEMINI_API_KEY` — Optional Google Gemini API key read solely from environment (`GeminiClient`). Never committed or logged.
- `GEMINI_MODEL` — Configurable Gemini model identifier (`gemini-3.5-flash-lite` default).
- `ENABLE_LLM_SYMPTOM_EXPLANATIONS` — Controls optional LLM phrasing (`false` by default; `AssistantService` falls back cleanly with `fallback=true` whenever Gemini is disabled, unconfigured, timed out, or rejected by postcheck).

## 5. Fallback Behavior & Known Limitations
- **Outage & Rejection Fallback:** When Gemini is unconfigured, times out, hits quota/rate limits, returns malformed JSON, or triggers a `SafetyService.postcheck` violation, `build_deterministic_response(..., fallback=True)` returns a deterministic safe answer for the classified `Answerability` without blocking Express dose/symptom operations.
- **No Built-In Drug Interaction Database:** Unless Express supplies an exact matching entry in `consentedContext.verifiedSources`, drug-interaction, pregnancy, and side-effect queries are routed to `NEEDS_VERIFIED_INFORMATION` and escalated to a pharmacist or prescribing clinician.
- **Rule & Pattern Boundaries:** Deterministic classification uses explicit regex rules plus `SafetyRules` (`triage-rules-v1`); multilingual phrasing and clinician-reviewed medical threshold refinements are deferred to clinical review prior to production release.
