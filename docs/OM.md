# OM — Ranger Med-Core Express backend implementation brief

> Private implementation instructions for Antigravity. Build the **complete** Ranger Med-Core backend described here, including basic and advanced features. This file covers the Node.js/Express server. `docs/ADYA.md` covers the separate Python/FastAPI intelligence server. Both files are intentionally ignored by Git.

## 1. Product scope and ownership

Rangers manage Power Capsules (medicines), scheduled doses, reminders, adherence, symptoms, doctor appointments, calendar events, nearby hospitals, and a combined health timeline. Doctors see only Rangers who have explicitly granted access. A Health Admin role may manage operational data but must not automatically read private clinical notes. The dashboard shows today's doses, adherence, missed streaks, symptom trends, wellness score, predictions, and weekly insights. Advanced features are required, not stretch goals.

**Server boundary:** Frontends call Express under `/api/v1`. Express owns authentication, authorization, writes, PostgreSQL, jobs, integrations, and the public contract. Express calls FastAPI over a private authenticated HTTP channel for predictions, symptom triage support, assistant answers, and weekly insights. FastAPI must not write to the application database. Do not expose FastAPI directly to browsers. A BullMQ worker is a Node process in this backend deployment, not another public HTTP server.

**Stack:** Node.js, TypeScript, Express, Prisma ORM, Neon PostgreSQL, Zod validation, Redis + BullMQ, Web Push, OpenAPI, Vitest/Supertest, Docker Compose for local infrastructure. Use Prisma migrations with Neon `DIRECT_URL` for migration commands and pooled `DATABASE_URL` for normal runtime as supported by the selected Prisma/Neon versions. Pin compatible stable versions when implementing. Store all timestamps as UTC and each Ranger's IANA timezone separately.

## 2. Repository layout to create

```text
apps/api/
  src/app.ts, server.ts, worker.ts
  src/config/{env,logger,prisma,redis}.ts
  src/common/{errors,response,pagination,auth,rbac,ownership,idempotency}.ts
  src/modules/{auth,users,doctors,capsules,doses,reminders,notifications,
    symptoms,appointments,dashboard,timeline,predictions,insights,assistant,
    calendar,hospitals,admin,consents}/
  src/integrations/{intelligence,web-push,google-calendar,openstreetmap}/
  src/jobs/{dose-materialization,reminders,missed-finalizer,predictions,
    weekly-insights,calendar-sync}/
  prisma/schema.prisma, prisma/migrations/, prisma/seed.ts
  tests/{unit,integration,contract}/
apps/intelligence/  # implemented from ADYA.md
packages/contracts/  # versioned shared JSON schemas/OpenAPI examples, no Python imports
infra/docker-compose.yml
```

Each Express module should have `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts` where persistence is substantial, `*.schema.ts`, and focused tests. Controllers parse authenticated context and validated input, call services, and map results to HTTP. Services own transactions and business rules. Repositories hold Prisma queries. Jobs invoke services rather than reimplementing rules.

## 3. Public API rules

- Prefix all routes with `/api/v1`; JSON request/response; UUID identifiers; ISO-8601 timestamps with offsets; all list endpoints support `limit` (default 20, max 100) and cursor pagination.
- Success envelope: `{ "data": ..., "meta": { "requestId": "..." } }`; paged responses add `nextCursor`. Error envelope: `{ "error": { "code", "message", "details?" }, "requestId" }`.
- Validate params, query, and body with Zod before controller execution. Return 400 for malformed requests, 401 unauthenticated, 403 forbidden, 404 invisible or missing resource, 409 state conflict, 422 semantically invalid input, 429 rate limit, 502/503 unavailable integration.
- `requireAuth`, `requireRole`, `requireRangerOwner`, `requireDoctorGrant`, and `requireAdminScope` middleware enforce access on every private route. Never trust `userId` in a body when the authenticated user is the owner.
- Use an `Idempotency-Key` header for dose logging, booking, reminder snooze, and external event creation. Record key + actor + route + response hash with expiry to prevent duplicate effects.
- Changes to schedule, appointments, calendar links, consents, and notes must be audit logged with actor, object, action, timestamp, and safe metadata. Do not log tokens, symptom prose, or LLM prompts.
- Document all public endpoints in OpenAPI. Contract examples and error cases must match implementation.

## 4. Prisma data model and invariants

Create migrations and indexes for these logical models (names may be idiomatic Prisma, but preserve fields and relationships):

| Model | Essential fields and rules |
|---|---|
| `User` | `id`, unique email, password hash or external identity, `role` (`RANGER`, `DOCTOR`, `HEALTH_ADMIN`), status, created/updated timestamps. Never return password hash. |
| `RangerProfile` | `userId` unique, display name, IANA timezone, notification preferences, optional birth year, consent flags. |
| `DoctorProfile` | `userId` unique, name, specialization, license identifier, clinic, verification status, appointment settings. |
| `CareGrant` | Ranger ID, doctor ID, scope (`SUMMARY`, `SYMPTOMS`, `MEDICATIONS`, `APPOINTMENTS`), grant/revoke timestamps. Unique active grant per pair/scope. |
| `Capsule` | Owner Ranger, name, strength, unit, dosage instructions, route, notes, start/end local dates, status, prescribing doctor optional, created/updated/deleted timestamps. Soft delete only. |
| `DoseSchedule` | Capsule ID, timezone, local times, recurrence rule/day set or interval, quantity per dose, effective from/to, version. A changed schedule closes old version and creates a new one. |
| `DoseOccurrence` | Capsule ID, schedule version, due UTC, local date, status (`SCHEDULED`, `TAKEN`, `MISSED`, `SKIPPED`), taken UTC optional, finalization UTC. Unique `(scheduleId, dueAt)`; keep history after changes. |
| `DoseEvent` | Occurrence ID, actor, action (`TAKEN`, `UNDO_TAKEN`, `SKIPPED`, `AUTO_MISSED`, `CORRECTED`, `SNOOZED`), recorded UTC, optional reason. Append-only audit trail. |
| `Reminder` | Occurrence ID, type, planned/delivered UTC, state, snooze count, channel, dedupe key; unique logical reminder/due slot. |
| `Notification` | Recipient, category, title/body, payload with resource ID, read UTC, delivery state. Avoid revealing medication names in push body unless opted in. |
| `PushSubscription` | User ID, encrypted endpoint/keys, browser metadata, created/last-used timestamps, revocation status. |
| `SymptomEntry` | Ranger ID, symptom name/structured codes, severity 1–10, started/ended UTC, notes, measured values optional, created UTC; immutable edits via revision or audited update. |
| `SymptomAssessment` | Entry/group ID, urgency, possible explanations, guidance, rule hits, model version, generated UTC; explicitly not a diagnosis. |
| `DoctorAvailability` | Doctor ID, timezone, recurring slots and exception dates. |
| `Appointment` | Ranger, Doctor, start/end UTC, reason, status (`REQUESTED`, `CONFIRMED`, `CANCELLED`, `COMPLETED`, `NO_SHOW`), cancellation metadata, linked calendar IDs. Prevent overlapping active appointments. |
| `CalendarConnection` | Owner, provider, encrypted OAuth refresh token, scopes, sync token, status, connected UTC. |
| `CalendarEventLink` | Owner, provider event ID, internal type (`DOSE`, `APPOINTMENT`), internal ID, last synced version, sync state; unique provider/event ID. |
| `PredictionResult` | Ranger, occurrence, probability, risk band, feature snapshot excluding prose, model version, predicted UTC, expiry UTC. |
| `InsightReport` | Ranger, week start/end, summary, adherence metrics, symptom insights, tips, generator/model version, generated UTC. Unique Ranger/week. |
| `AssistantConversation` / `AssistantMessage` | Ranger, role, content, safety category, created UTC, retention/deletion fields; limit stored sensitive content. |
| `ConsentRecord`, `AuditLog`, `IdempotencyRecord` | Versioned consent and operational evidence. |

Indexes: occurrences by `(ranger/capsule, dueAt, status)` via capsule relationship or denormalized owner; appointments by `(doctorId,startAt)` and `(rangerId,startAt)`; symptoms by `(rangerId,createdAt)`; notifications by `(recipientId,createdAt)`; predictions by `(occurrenceId,predictedAt)`; timeline query indexes on event times. Use DB transactions for state transitions. Never calculate adherence from reminders; use finalized occurrences. Avoid treating future occurrences as missed.

## 5. Module A — identity, roles, profiles, and consent

**Routes**

| Method/path | Access | Controller function | Service function and behavior |
|---|---|---|---|
| `POST /auth/register` | Public | `register` | `AuthService.registerRanger`: validate unique email/password, hash password, create User + RangerProfile transactionally, return safe user and tokens. Doctor accounts require separate verified onboarding or admin action. |
| `POST /auth/register-doctor` | Public | `registerDoctor` | `AuthService.registerDoctor`: create an unverified Doctor account/profile after validation and rate limiting; no doctor-only clinical access until Admin verification. |
| `POST /auth/login` | Public | `login` | `AuthService.login`: verify credentials/status, issue short access token and rotating refresh token. Rate limit by IP/account. |
| `POST /auth/refresh` | Refresh token | `refresh` | `AuthService.rotateRefreshToken`: revoke prior token, detect reuse, issue new pair. |
| `POST /auth/logout` | User | `logout` | `AuthService.logout`: revoke current session/refresh token and clear cookie if used. |
| `GET /users/me` | User | `getMe` | `UserService.getMe`: safe role-specific profile and preference fields. |
| `PATCH /users/me` | User | `updateMe` | `UserService.updateProfile`: allowlisted name, timezone, notification preferences; timezone change triggers future occurrence/reminder recalculation without rewriting history. |
| `GET /users/me/sessions` | User | `listSessions` | `AuthService.listSessions`: device/session metadata only. |
| `DELETE /users/me/sessions/:id` | Owner | `revokeSession` | `AuthService.revokeSession`. |
| `POST /care-grants` | Ranger | `grantDoctorAccess` | `ConsentService.grant`: doctor must be verified; store explicit scopes; audit. |
| `GET /care-grants` | Ranger | `listGrants` | `ConsentService.listForRanger`. |
| `DELETE /care-grants/:id` | Ranger | `revokeGrant` | `ConsentService.revoke`: immediate access removal; audit. |

**Authorization:** Ranger reads/writes own records. Doctor reads only granted scopes and appointments involving them; may add an appointment note or recommendation, but cannot silently edit Ranger dose history. Admin manages accounts and service operation, with clinical access only through an explicit break-glass workflow if implemented and audited. Add `GET /health/live` and `GET /health/ready` for deployment; readiness checks database/Redis but never leaks credentials.

## 6. Module B — capsules, schedules, and dose history

**Capsule routes**

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `POST /capsules` | `createCapsule` → `CapsuleService.create` | Validate name, strength, unit, quantity, timezone-aware schedule, start/end. Create capsule + schedule version in transaction; materialize near-term occurrences and queue reminders. Return capsule and next doses. |
| `GET /capsules` | `listCapsules` → `CapsuleService.list` | Filter status, search name, cursor pagination; Ranger owns data. |
| `GET /capsules/:id` | `getCapsule` → `CapsuleService.get` | Include current schedule and next occurrences. |
| `PATCH /capsules/:id` | `updateCapsule` → `CapsuleService.update` | Patch only allowed metadata; medication schedule edits use dedicated route. Audit. |
| `PUT /capsules/:id/schedule` | `replaceSchedule` → `DoseScheduleService.replace` | Validate recurrence/timezone and effective date; version schedule, cancel/rebuild only future unfinalized occurrences/jobs, preserve past history and taken future doses. Handle DST. |
| `POST /capsules/:id/pause` | `pauseCapsule` → `CapsuleService.pause` | Pause future doses/reminders from effective time. |
| `POST /capsules/:id/resume` | `resumeCapsule` → `CapsuleService.resume` | Resume and rematerialize future doses. |
| `DELETE /capsules/:id` | `archiveCapsule` → `CapsuleService.archive` | Soft delete; retain event history, cancel pending jobs/calendar dose events. |
| `GET /capsules/:id/explanation` | `getCapsuleExplanation` → `CapsuleService.explain` | Call FastAPI capsule explanation with consented fields, cache by capsule version, return explanation source/version and unknown-facts warning; no fabricated drug information. |

**Dose routes**

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `GET /doses/today` | `getTodayDoses` → `DoseService.today` | Ranger-local day boundaries; group overdue, upcoming, taken, missed. Include capsule name, scheduled time, status, and current risk if available. |
| `GET /doses` | `listDoses` → `DoseService.list` | Filters `from`, `to`, status, capsule ID; cursor pagination; default bounded range. |
| `GET /doses/:id` | `getDose` → `DoseService.get` | Occurrence plus append-only events and reminder state. |
| `POST /doses/:id/take` | `markTaken` → `DoseService.markTaken` | Idempotent transaction; store actual taken time (validated window), append event, update occurrence, cancel outstanding alerts, refresh metrics/prediction. Reject conflicting final state or use explicit correction route. |
| `POST /doses/:id/skip` | `skipDose` → `DoseService.skip` | Record deliberate skip and reason; never present skip as a medical recommendation; preserve distinct status from missed. |
| `POST /doses/:id/correct` | `correctDose` → `DoseService.correct` | Audited correction of wrong taken/missed status with reason; authorized owner or verified clinician with explicit scope, according to policy. |
| `GET /capsules/:id/history` | `getCapsuleHistory` → `DoseService.history` | Chronological occurrences/events; time filter and pagination. |

**Scheduling implementation:** `DoseScheduleService.validateRule`, `calculateOccurrences`, `materializeWindow`, `replace`, `cancelFutureJobs`. Generate a rolling 30-day occurrence window, replenished daily; avoid unbounded rows for indefinite prescriptions. Convert local times to UTC using IANA timezone; define DST gap/duplicate policy and test it. A missed-finalizer job marks a due occurrence `MISSED` after a configurable grace period only if still `SCHEDULED`; marking taken concurrently must be transaction-safe. Snooze does **not** change the original dose due time or adherence denominator.

## 7. Module C — reminders and communicator notifications

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `GET /notifications` | `listNotifications` → `NotificationService.list` | Filter unread/category, paginate. |
| `PATCH /notifications/:id/read` | `markRead` → `NotificationService.markRead` | Owner only. |
| `POST /notifications/read-all` | `markAllRead` → `NotificationService.markAllRead` | Owner only. |
| `POST /push-subscriptions` | `subscribePush` → `PushService.upsert` | Store encrypted browser push subscription for user/device. |
| `DELETE /push-subscriptions/:id` | `unsubscribePush` → `PushService.remove` | Owner only. |
| `POST /doses/:id/snooze` | `snoozeReminder` → `ReminderService.snooze` | Accept bounded minutes and reason optional; cap snooze count and never snooze beyond safety/next-dose rule; replace queued alert, persist event. |
| `GET /reminder-settings` | `getReminderSettings` → `ReminderService.getSettings` | Lead times, quiet hours, allowed channels, privacy preference. |
| `PUT /reminder-settings` | `updateReminderSettings` → `ReminderService.updateSettings` | Validate and reschedule future reminders. |

**Jobs:** `queueUpcomingReminder`, `sendUpcomingReminder`, `sendMissedReminder`, `sendHighRiskEarlyAlert`, `finalizeMissedDose`, `retryDelivery`. Workers re-read current occurrence and schedule version before sending, so stale delayed jobs cannot alert for edited/deleted doses. Use stable dedupe job IDs, retry with backoff, dead-letter/failed-job monitoring, and a daily reconciliation job. Store an in-app notification even when Web Push is unavailable. Quiet hours must not suppress high urgency care notices; state the policy explicitly. Do not include sensitive capsule/symptom text on a lock screen unless the Ranger opts in.

## 8. Module D — symptoms and symptom checker

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `POST /symptoms` | `createSymptom` → `SymptomService.create` | Validate structured symptom, severity, duration, optional notes/measurements; save first, then request FastAPI assessment; return entry and assessment or `assessmentStatus=PENDING` if unavailable. |
| `GET /symptoms` | `listSymptoms` → `SymptomService.list` | Owner/authorized doctor; date and symptom filters, pagination. |
| `GET /symptoms/:id` | `getSymptom` → `SymptomService.get` | Entry, revisions, assessments. |
| `PATCH /symptoms/:id` | `updateSymptom` → `SymptomService.update` | Audited correction; rerun assessment when clinically relevant fields change. |
| `DELETE /symptoms/:id` | `deleteSymptom` → `SymptomService.softDelete` | Retention policy and audit. |
| `POST /symptoms/check` | `checkSymptoms` → `SymptomService.assess` | Accept one or more logged entry IDs; call `POST /internal/v1/symptoms/assess`, persist urgency and rule/model version, return possible explanations and next step. |
| `GET /symptoms/assessments/:id` | `getAssessment` → `SymptomService.getAssessment` | Owner/authorized doctor. |

Never present possible conditions as a confirmed diagnosis. FastAPI owns triage logic; Express enforces a deterministic emergency fallback for known red flags when FastAPI is down, returns an explicit service-unavailable state for nonurgent assessment, and makes no invented clinical claim.

## 9. Module E — doctors and appointments

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `GET /doctors` | `searchDoctors` → `DoctorService.search` | Verified doctors, specialty/location filters, pagination. |
| `GET /doctors/:id` | `getDoctor` → `DoctorService.getPublicProfile` | Public safe fields and booking policy. |
| `POST /doctors/onboarding` | `submitDoctorOnboarding` → `DoctorService.submitOnboarding` | Authenticated Doctor submits profile/license metadata for verification; never self-verify. |
| `PATCH /doctors/me` | `updateDoctorProfile` → `DoctorService.updateProfile` | Doctor updates allowlisted public profile fields; verification-sensitive changes reset verification if required. |
| `GET /doctors/:id/availability` | `getAvailability` → `AppointmentService.availableSlots` | Compute slots in requested timezone, remove exceptions/overlaps. |
| `PUT /doctors/me/availability` | `setAvailability` → `DoctorService.setAvailability` | Doctor only; recurrence, slot length, exceptions. |
| `POST /doctors/me/availability/exceptions` | `addAvailabilityException` → `DoctorService.addException` | Block a date/time or add an exceptional slot; reject conflicts with confirmed bookings. |
| `DELETE /doctors/me/availability/exceptions/:id` | `removeAvailabilityException` → `DoctorService.removeException` | Doctor only; recalculate available slots. |
| `POST /appointments` | `bookAppointment` → `AppointmentService.book` | Ranger chooses verified doctor and available slot; transaction/locking or DB constraint prevents double booking; create notifications and calendar jobs. |
| `GET /appointments` | `listAppointments` → `AppointmentService.list` | Ranger sees own; doctor sees their appointments; status/date filters. |
| `GET /appointments/:id` | `getAppointment` → `AppointmentService.get` | Participant only; notes scope enforced. |
| `PATCH /appointments/:id` | `rescheduleAppointment` → `AppointmentService.reschedule` | Participant and state rules; recheck slot, reschedule notifications/calendar, audit. |
| `POST /appointments/:id/confirm` | `confirmAppointment` → `AppointmentService.confirm` | Doctor only; state transition, notify Ranger. |
| `POST /appointments/:id/cancel` | `cancelAppointment` → `AppointmentService.cancel` | Participant only; cancellation reason/time policy; cancel calendar event and reminders. |
| `POST /appointments/:id/complete` | `completeAppointment` → `AppointmentService.complete` | Doctor only after start; audit. |
| `POST /appointments/:id/notes` | `addAppointmentNote` → `AppointmentService.addNote` | Participating Doctor only; store scoped clinical note, audit access, never reveal to Admin by default. |
| `GET /doctors/me/rangers/:rangerId/summary` | `getSharedRangerSummary` → `DoctorService.getSharedSummary` | Enforce active CareGrant scopes for every section; no broad Ranger directory. |

Doctor registration/verification and availability exception CRUD must be included. Store doctor notes separately with scoped access and audit if implemented. Appointment times must be UTC in storage and localized at the edge.

## 10. Module F — dashboard, health timeline, and insights

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `GET /dashboard/today` | `getTodayDashboard` → `DashboardService.today` | Today's doses, adherence rolling 7/30 days, missed streak, latest symptoms/trend, next appointment, current high-risk alerts, overall wellness score and score components. |
| `GET /dashboard/adherence` | `getAdherence` → `DashboardService.adherence` | Date range and granularity; numerator = taken occurrences, denominator = finalized eligible occurrences; report skipped separately. |
| `GET /dashboard/symptom-trends` | `getSymptomTrends` → `DashboardService.symptomTrends` | Counts and average reported severity by day/week; label as self-reported data. |
| `GET /timeline` | `getTimeline` → `TimelineService.list` | Merge dose events, symptoms, assessments, appointments, alerts, insights in timestamp order; cursor uses `(timestamp,id,type)`. Filter event types and dates. |
| `GET /insights/weekly` | `listWeeklyInsights` → `InsightService.list` | Saved reports, date filters. |
| `GET /insights/weekly/:weekStart` | `getWeeklyInsight` → `InsightService.getOrGenerate` | Return existing report or queue generation with pending state. |
| `POST /insights/weekly/:weekStart/regenerate` | `regenerateWeeklyInsight` → `InsightService.regenerate` | Owner, rate limited; audit and model version. |
| `GET /insights/symptom-risk` | `getSymptomRiskInsight` → `InsightService.symptomRisk` | Fetch/generate bounded symptom trend observation from FastAPI; show urgency and uncertainty, never diagnosis. |
| `GET /insights/routine-tips` | `getRoutineTips` → `InsightService.routineTips` | Fetch/generate personalized adherence tips from FastAPI; filter unsafe dose-change advice. |

**Metric definitions:** Missed streak = consecutive finalized `MISSED` occurrences ordered by due time; a `TAKEN` occurrence resets it, `SKIPPED` is separately reported. Adherence score = rounded taken/eligible finalized doses for a stated window, with `null`/insufficient-data when denominator is zero. Wellness score is a transparent **product indicator**, never a clinical assessment: specify weights for adherence, self-reported symptoms, and engagement; show components and `insufficientData`; do not infer health from no symptom entries. Make the formula a pure versioned function with tests. Weekly summaries use aggregates; never send unnecessary personal notes to FastAPI.

## 11. Module G — predictions and early alerts

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `GET /predictions/upcoming` | `listUpcomingPredictions` → `PredictionService.list` | Ranger's upcoming predicted dose risks; probability, band, factors, model version, generated/expiry time. |
| `POST /predictions/refresh` | `refreshPredictions` → `PredictionService.enqueueRefresh` | Rate limited; returns job status/accepted response. |
| `GET /predictions/:occurrenceId` | `getPrediction` → `PredictionService.getLatest` | Owner only, fresh result or unavailable state. |

**Worker flow:** At schedule creation/change, daily window refresh, and meaningful dose-history change, `PredictionService.buildFeatures` computes bounded, non-sensitive features and calls FastAPI `POST /internal/v1/predictions/missed-dose/batch`. Persist model version/probability/factors. Queue early alert only for risk above configured threshold and sufficiently before due time; dedupe per occurrence/model window. If model is untrained or unavailable, use ADYA's explicitly labeled rule-based baseline. Prediction must never alter dose status or medical instructions.

## 12. Module H — AI health assistant

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `POST /assistant/conversations` | `createConversation` → `AssistantService.createConversation` | Ranger-owned conversation with retention/consent settings. |
| `GET /assistant/conversations` | `listConversations` → `AssistantService.list` | Owner only, paginated. |
| `GET /assistant/conversations/:id/messages` | `listMessages` → `AssistantService.listMessages` | Owner only, paginated. |
| `POST /assistant/conversations/:id/messages` | `sendMessage` → `AssistantService.respond` | Validate length, retrieve only consented capsule/context data, call FastAPI `POST /internal/v1/assistant/respond`, persist user/assistant messages and safety metadata; timeout/fallback. |
| `DELETE /assistant/conversations/:id` | `deleteConversation` → `AssistantService.delete` | Owner only; enforce retention/deletion policy. |

Assistant covers capsule explanations, routine suggestions, symptom guidance, and quick health questions. It must not invent medication dosing or advise stopping/changing medicine. For urgent symptom text, return urgent-care direction even if model unavailable. Rate-limit and track external API failures without exposing health text in logs.

## 13. Module I — calendar sync and hospital finder

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `GET /calendar/providers` | `listProviders` → `CalendarService.providers` | Supported providers/capabilities. |
| `GET /calendar/connect/:provider` | `startOAuth` → `CalendarService.startOAuth` | CSRF `state`, PKCE where appropriate, least-privilege scopes. |
| `GET /calendar/callback/:provider` | `completeOAuth` → `CalendarService.completeOAuth` | Validate state, exchange code, encrypt refresh token, start initial sync. |
| `GET /calendar/connection` | `getConnection` → `CalendarService.getConnection` | Safe status/scopes, never tokens. |
| `DELETE /calendar/connection` | `disconnectCalendar` → `CalendarService.disconnect` | Revoke/delete token and stop jobs; define whether created external events are kept or removed. |
| `PUT /calendar/preferences` | `updateCalendarPreferences` → `CalendarService.setPreferences` | Dose/appointment sync choices, title privacy, calendar ID. |
| `POST /calendar/sync` | `syncCalendar` → `CalendarService.enqueueSync` | Queue idempotent sync and return status. |
| `GET /calendar/export.ics` | `exportIcs` → `CalendarService.exportIcs` | Current future doses/appointments with stable UIDs; authenticated bounded export. |
| `GET /hospitals/nearby` | `nearbyHospitals` → `HospitalService.findNearby` | Validate lat/lon/radius, query OpenStreetMap provider, normalize name/address/coordinates/distance, cache briefly, limit results; never store location without consent. |

`CalendarService.upsertEvent`, `removeEvent`, `syncChangedEvents`, `handleProviderCallback`, `reconcile` must cover editing and cancellation. Maintain stable event links and external IDs; only sync future dose occurrences within a bounded window, not endless recurrence expansion. Google Calendar is the first two-way provider; `.ics` is a useful first deliverable but does not replace the required sync. Handle revoked credentials, provider rate limits, conflict policy, and incremental sync tokens. Appointment cancel/update must propagate to calendar. Maps should have a provider adapter so the UI can use Leaflet while backend supplies data.

## 14. Module J — Health Admin and operations

| Method/path | Controller → service | Required behavior |
|---|---|---|
| `GET /admin/users` | `listUsers` → `AdminService.listUsers` | Admin only; safe operational fields, pagination. |
| `PATCH /admin/users/:id/status` | `setUserStatus` → `AdminService.setStatus` | Suspend/reactivate, revoke sessions, audit. |
| `POST /admin/doctors/:id/verify` | `verifyDoctor` → `AdminService.verifyDoctor` | Verification status and evidence metadata; audit. |
| `GET /admin/jobs/health` | `getJobHealth` → `AdminService.jobHealth` | Queue lag/failure counts, no clinical content. |
| `GET /admin/audit` | `listAudit` → `AdminService.listAudit` | Restricted operational audit with filters and retention. |

Admin must not receive general access to symptoms/chat/medications. Add monitoring for failed reminders, calendar sync failures, FastAPI errors, database latency, and expired push subscriptions.

## 15. Express ↔ FastAPI internal contract

Use `X-Service-Token` or mutually authenticated private networking, `X-Request-Id`, timeout, retry only when safe, and versioned endpoints. Validate all FastAPI responses at the boundary. Shared contract examples belong in `packages/contracts` and are tested from both services.

| FastAPI route | Express caller | Minimal payload | Expected output |
|---|---|---|---|
| `POST /internal/v1/predictions/missed-dose/batch` | Prediction worker | `requestId`, `asOf`, array of occurrence IDs/due times/timezone and numeric habit features | Per occurrence probability, band, factors, model version, fallback flag |
| `POST /internal/v1/symptoms/assess` | Symptom service | Assessment ID, age band if consented, structured symptoms/severity/duration/red flags | Urgency, possible explanations, next step, rules/model version, disclaimer |
| `POST /internal/v1/assistant/respond` | Assistant service | Conversation ID, current question, bounded prior turns, consented context | Answer, safety category, suggested actions, model/version |
| `POST /internal/v1/insights/weekly` | Insights worker | Week boundaries, aggregate adherence, missed streak, symptom trend, appointment counts | Summary, risk observations, tips, model/version |
| `POST /internal/v1/insights/symptom-risk` | Insight service | Bounded structured symptom trend and assessment IDs | Risk observations, urgency, uncertainty, rules/prompt version |
| `POST /internal/v1/insights/routine-tips` | Insight service | Schedule pattern and adherence aggregates | Safe routine tips and prompt/model version |
| `POST /internal/v1/capsules/explain` | Capsule service | Consented capsule fields, instructions already entered by Ranger | Plain-language explanation, known/unknown facts, prompt/model version |
| `GET /internal/v1/health/ready` | Health monitor | None | Component/model readiness, no secrets |

Use pseudonymous IDs; FastAPI must not require full identity, email, push tokens, or OAuth credentials. Define request/response fixtures and negative cases (bad schema, timeout, service unavailable, model untrained). Express must never block dose logging on FastAPI availability.

## 16. Delivery plan and acceptance gates

1. **Foundation:** Scaffold both services and Compose; Neon configuration, Prisma schema/migrations, auth/RBAC, OpenAPI, request ID/errors. Gate: Ranger and Doctor permissions tested; secrets absent from logs.
2. **Capsule core:** CRUD, versioned schedules, occurrence generation, take/skip/correct, history. Gate: timezone/DST, duplicate take, concurrent missed finalization, and schedule edits tested.
3. **Communicator:** Redis/BullMQ, push registration, reminders, snooze, reconciliation. Gate: stale jobs do not send, retry/dedupe works, in-app fallback exists.
4. **Health recording and views:** Symptoms, checker integration, dashboard, timeline, wellness formula. Gate: no future dose counted missed; every timeline item is permission-filtered.
5. **Care and maps:** Doctor onboarding/verification/grants, appointments, nearby hospitals. Gate: no double booking and revoked grant immediately removes access.
6. **Calendar:** OAuth, event links, dose/appointment sync, edits/cancellations, `.ics`. Gate: replayed sync creates no duplicates; disconnected account stops syncing.
7. **Advanced intelligence:** Batch prediction and early alerts, chatbot, weekly insights. Gate: baseline fallback, model versions, urgent symptom safety, no data leak to ML service.
8. **Release:** Integration/contract tests, migrations against Neon staging, load checks for reminders, audit/retention, monitoring, deployment docs. Gate: all problem statement features demonstrated end to end.

Write meaningful unit tests for pure schedule/score/state functions, integration tests against a test PostgreSQL/Redis stack, contract tests for FastAPI schemas, and end-to-end tests for Ranger and Doctor workflows. Seed only synthetic data. Keep a feature checklist mapping every problem-statement item to routes, tests, and demo steps.

## External API keys and credentials needed

1. **Neon PostgreSQL:** pooled `DATABASE_URL`, direct migration `DIRECT_URL`; keep SSL enabled and secrets server-side.
2. **Redis:** `REDIS_URL` (managed service credential in deployment; local Redis in Compose).
3. **Web Push:** VAPID public/private key pair and contact subject; public key may be exposed to frontend, private key never.
4. **Google Calendar:** OAuth client ID, client secret, redirect URI, authorized scopes; encrypt user refresh tokens. Needed for two-way sync.
5. **OpenAI:** `OPENAI_API_KEY` lives only on FastAPI; Express never receives it.
6. **OpenStreetMap data provider:** plain public OSM data may not need a key, but production geocoding/POI provider may require its own token and usage agreement. Choose a provider and record its credentials before deployment.
7. **Internal service authentication:** long random `INTELLIGENCE_SERVICE_TOKEN` shared by Express/FastAPI, or private mTLS credentials.
8. **Application secrets:** access/refresh token signing keys, encryption key for calendar/push credentials, and allowed frontend origins. These are generated secrets, not third-party API keys.
