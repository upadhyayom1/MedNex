# MedNex mid-evaluation guide

## 1. Run the evaluation

Install Docker with the Compose plugin, start Docker, and open a terminal at the MedNex repository root. The setup commands use Bash and OpenSSL. On Windows, run it in WSL with Docker integration enabled. The first build downloads images and dependencies.

```bash
if [ ! -e .env.evaluation.local ]; then
  (umask 077
   for key in POSTGRES_PASSWORD JWT_ACCESS_SECRET JWT_REFRESH_SECRET ENCRYPTION_KEY INTELLIGENCE_SERVICE_TOKEN EVALUATION_PASSWORD; do
     printf '%s=%s\n' "$key" "$(openssl rand -hex 32)"
   done
   printf 'APP_PORT=8081\nENABLE_EVALUATION_DATA=true\n'
  ) > .env.evaluation.local
fi
docker compose --env-file .env.evaluation.local -p mednex-evaluation up --build -d --wait
sed -n 's/^EVALUATION_PASSWORD=//p' .env.evaluation.local |
  docker compose --env-file .env.evaluation.local -p mednex-evaluation exec -T api node src/seed-evaluation.js
```

Open [MedNex evaluation](http://localhost:8081). Use the value of `EVALUATION_PASSWORD` in the local file `.env.evaluation.local`. This ignored file contains the generated database, authentication, and evaluation credentials.

| Sign-in email | Use during the presentation |
| --- | --- |
| `ranger@mednex.example` | Medication, dose, symptom, appointment, and Care Grant workflows |
| `meera@mednex.example` | Verified sample clinician in Internal Medicine |
| `arjun@mednex.example` | Second verified sample clinician in Family Medicine |
| `isha@mednex.example` | Pending sample clinician for admin verification |
| `admin@mednex.example` | Clinician review, queue health, and audit log |

Use separate browser profiles or a private window to switch between the Ranger and clinician. Leave **Keep this session active** unchecked when using different roles in tabs of the same profile.

The setup generates configuration on the first run and reuses it on later runs. Compose uses its own containers and database volumes under `mednex-evaluation`. It applies migrations, waits for readiness, and seeds the sample accounts via one database transaction. Re-running the setup preserves appointments, records, and verification decisions made during rehearsal. Fictional hospital cards appear under **Nearby Hospitals → Show sample facilities**. This list requires neither a location permission nor an upstream request. Bookings with sample doctors use ordinary database records and the same checks as other bookings.

### Status, stop, and restart

```bash
docker compose --env-file .env.evaluation.local -p mednex-evaluation ps -a
curl -fsS http://localhost:8081/api/v1/health/ready
docker compose --env-file .env.evaluation.local -p mednex-evaluation logs --tail=60 api worker intelligence
docker compose --env-file .env.evaluation.local -p mednex-evaluation stop
docker compose --env-file .env.evaluation.local -p mednex-evaluation up -d --wait
```

Expect the migration container to exit with code 0. The frontend, API, worker, intelligence service, PostgreSQL, and Redis should report healthy. If port 8081 is busy, change `APP_PORT` in `.env.evaluation.local`, rerun Compose, and use the new port in the browser. If Docker reports a connection error, start Docker and wait for its engine. For the standard installation with user-registered accounts and live hospital lookup, follow the [deployment guide](DEPLOYMENT.md). Its default port is 8080.

To show live Gemini generation, configure the evaluation environment and pass the synthetic connectivity probe before presenting. [Gemini setup and verification](DEPLOYMENT.md#enable-gemini-generation)

## 2. Opening explanation

> MedNex is a medication tracking and care coordination application. A Ranger, our patient-side role, records a regimen, tracks scheduled doses, logs symptoms, and books a clinician. The clinician manages availability and sees the health sections the Ranger chooses to share. The Health Admin verifies clinicians and monitors operations. The app uses those records to report adherence and to offer advisory insights.

The core problem is coordination. A medication schedule, a reminder, a recorded dose, and a consultation should all refer to durable records. Sharing access needs to be explicit because a clinician relationship and permission to see a particular health record are separate decisions. The mid-evaluation demonstrates those flows with fictional identities and health entries.

## 3. Live demonstration

| Time | What to do | What to explain |
| --- | --- | --- |
| 0:00–0:45 | Sign in as the Ranger and open the Dashboard. | The app renders recorded activity. A fresh Ranger has empty lists and insufficient data for a wellness score. |
| 0:45–2:00 | Open **Daily Health → Medications**. Add a fictional medication record named “Evaluation medication”. Fill in the required form fields, choose today as the start date and a time a few minutes ahead, then open **Dose Tracker**. Use **Take** when available. | A medication and its recurring schedule are separate from each scheduled occurrence. The action changes the occurrence and creates a history event. The timeline and dashboard are derived from those records. |
| 2:00–2:45 | Open **Symptoms & AI → Symptom Checker**. Enter a low-severity fictional symptom and show the saved assessment and entry. | The service stores what the Ranger reported and assesses urgency with rules and explanatory guidance. The output supports follow-up decisions and is advisory. |
| 2:45–4:15 | Open **Care & Clinics → Find a Doctor**. Select Dr. Meera Shah, pick an available session, and submit a visit request. In another browser session, sign in as Meera and confirm under **Appointments**. Reload the Ranger appointments page. | The API generates open slots from clinician availability. The API stores the booking as Requested and the Ranger interface shows Pending until the clinician confirms it. PostgreSQL guards against overlapping active bookings. |
| 4:15–5:30 | As Ranger, open **Privacy & Alerts → Settings & Care Grants**. Enable Meera’s access and select the scopes to share. In Meera’s session reload **Shared Rangers**. Revoke the scopes and reload again. | The API checks scope and ownership server-side. Medication and symptom sections require their own grants. Revocation changes the result of subsequent requests. |
| 5:30–6:15 | Open **Care & Clinics → Nearby Hospitals → Show sample facilities**. | The sample records are clearly fictional. **Use My Location** uses the separate live OpenStreetMap lookup. Live data and tiles depend on network access, and the emergency label reflects an OSM tag. |
| 6:15–7:15 | Sign in as the admin. Open **Verifications**, find Isha, and approve the sample profile. Refresh the Ranger directory to see it. Then open **Audit Logs** and **System Jobs**. | Public directory inclusion depends on clinician status and verification. Admin operations operate on user and system metadata. The review decision is auditable. |
| 7:15–8:00 | Open the timeline, Health Insights, or AI Health Assistant. Show the selected story and the Swagger UI as time allows. | Reports draw on stored records and consent. New accounts naturally have sparse charts and prediction history. |

For repeated rehearsals, use a different available slot and unique medication name. After Isha has been approved, register a fresh fictional clinician through **Clinician registration** to demonstrate the pending review again. Treat telehealth as an appointment mode. The current app records the visit and its status.

## 4. Architecture and source map

```mermaid
flowchart LR
    User[Browser roles] --> Proxy[Nginx and React SPA]
    Proxy --> API[Express API]
    API --> DB[(PostgreSQL)]
    API --> Redis[(Redis and BullMQ)]
    Redis --> Worker[Node worker]
    Worker --> DB
    API --> Intel[Python FastAPI intelligence]
    Worker --> Intel
    API --> OSM[OpenStreetMap Overpass]
```

| Layer | Responsibility | Where to find it |
| --- | --- | --- |
| React, TypeScript, Vite | Forms, navigation, charts, session restoration, role workspaces | [frontend/src](../frontend/src) |
| React Query and app context | Fetch and cache API results, coordinate account-scoped state and refreshes | [AppDataContext](../frontend/src/context/AppDataContext.tsx), [API client](../frontend/src/services/api/client.ts) |
| Nginx and Compose | Serve the single-page app, forward the same-origin API, wire startup dependencies | [nginx.conf](../frontend/nginx.conf), [compose.yaml](../compose.yaml) |
| Express, Zod, Prisma | Validate requests, enforce authorization, apply business rules, query and transact against PostgreSQL | [API routing](../apps/api/src/app.js), [modules](../apps/api/src/modules), [schema and migrations](../apps/api/prisma) |
| Redis, BullMQ and worker | Schedule asynchronous reminders, finalization, predictions, insights, calendar sync, and retention work | [worker](../apps/api/src/worker.js), [jobs](../apps/api/src/jobs) |
| FastAPI and model pipeline | Service-token authenticated calculations, symptom assessment, explanations, and prediction inference | [FastAPI routes](../ml/src/api/routes.py), [ML project](../ml/README.md) |
| Contracts | JSON response envelope, private intelligence request and response examples | [contracts](../packages/contracts) |

Typical API flow is browser → Nginx → Express routing → input validation → authentication and policy checks → service → Prisma or a dependency → JSON response. The API prefix is `/api/v1`. Responses carry a request ID, and paginated lists expose a cursor. The worker runs separately from request handling so reconciliation and scheduled work can happen in the background. Use [evaluation Swagger UI](http://localhost:8081/api/v1/docs) or [OpenAPI JSON](http://localhost:8081/api/v1/openapi.json) during a code walkthrough.

## 5. Data model and business rules

| Model area | What to explain |
| --- | --- |
| User, profiles, sessions | Every account has a role. Ranger and doctor profiles hold role-specific fields. Refresh sessions are stored and rotated separately from short-lived access tokens. |
| Capsule, DoseSchedule, DoseOccurrence, DoseEvent | A capsule is the medication definition. A versioned schedule captures recurrence and local time. An occurrence is one scheduled dose. Its event history records transitions such as taking, skipping, correction, or automatic missed finalization. The rolling schedule is materialized for up to 30 days. |
| Reminder, Notification, PushSubscription | A reminder refers to the occurrence. The worker checks user preferences and records an in-app notification. Web Push uses subscriptions and configured VAPID credentials. Snoozing requests another reminder after a delay. |
| SymptomEntry and SymptomAssessment | Submitted observations and automated urgency results are stored separately. A configured intelligence outage still allows entry storage with a rules-based emergency check or a pending result. |
| DoctorAvailability and Appointment | Weekly time windows and exceptions combine with existing bookings to generate available slots. A booked slot has start, end, participants, mode, and status. The API controls transitions and PostgreSQL enforces non-overlap. |
| CareGrant and ConsentRecord | Care Grants authorize doctor access to particular sections. Separate Ranger preferences control whether recorded context is included in assistant or prediction workflows. |
| PredictionResult and InsightReport | Outputs are associated with a Ranger, occurrence or report period, and version metadata. |
| AuditLog and IdempotencyRecord | Audit records capture selected sensitive actions and actors. Idempotency helps protect supported writes from duplicate execution after a retry. |

**Time handling.** A medication such as a daily 08:00 schedule is defined in the user’s IANA timezone. Occurrences and appointments store concrete instants. Conversion rules handle daylight-saving changes. The app formats visit times for the Ranger.

**Adherence.** The backend reports `100 × taken / (taken + missed)` for eligible doses. Skipped doses are counted separately and future due times are excluded. A denominator of zero yields an unavailable percentage.

**Wellness.** The versioned product indicator uses adherence (55%), self-reported symptoms (25%), and engagement (20%). The formula renormalizes available components, uses recent adherence with a 30-day fallback, and requires adherence evidence before producing the overall score. Missing symptoms are represented as missing data. The score describes routine activity.

## 6. Intelligence and evaluation limits

- **Missed-dose forecasting.** Express builds recent history for a scheduled dose and requests an estimate from FastAPI. The prediction describes a future missed occurrence, with a risk band and contributing factors when history supports it. An `INSUFFICIENT_DATA` result is expected for fresh accounts. Express can compute its own baseline if the prediction service is unavailable.
- **Model development.** The repository has scripts for dataset inspection, feature engineering, chronological and user-disjoint evaluation, comparison against baselines, calibration, and export. Input features include time of day, calendar patterns, and recent dose or reminder behavior. Discuss AUROC as ranking performance, precision and recall as alert quality and coverage, and Brier score as probability accuracy. Historical features must be calculated from data available at forecast time. The supplied CSV has unverified provenance and lacks reliable as-of timestamps, which limits the claims the offline results support. [ML notes](../ml/README.md)
- **Active evaluation prediction mode.** The checked-in logistic regression manifest is pending review and its model binary is absent from the checkout. Present the running demo as baseline inference. Use the manifest and reports to discuss the experimental model separately. [Model manifest](../ml/artifacts/missed-dose-v1.0.0/manifest.json)
- **Symptom checker.** It normalizes symptom input, checks red flags, and can generate educational explanations. Express has a deterministic emergency fallback and can persist pending assessments. Avoid making diagnosis or treatment claims during the presentation.
- **Assistant and insights.** The backend checks configured safety rules and includes only permitted context. Deterministic summaries and guidance are available with the default stack. Generative enrichment depends on supported features, configuration, and service availability.
- **External integrations.** Live facility search requires geolocation and OpenStreetMap. Google Calendar sync needs OAuth configuration, browser push needs VAPID keys and browser permission, and recovery email needs the configured email sender. The calendar also provides downloadable `.ics` export.

## 7. Privacy and reliability talking points

- The API checks the role and record ownership. A doctor needs an active Care Grant for the relevant shared health section.
- Passwords use scrypt hashes. API access uses short-lived JWTs and rotating refresh sessions. The service token protects the internal FastAPI endpoints. OAuth and web-push secrets handled by the app use application encryption.
- The app records key changes such as clinician review and sharing in audit logs. Avoid real personal information in the evaluation workspace.
- Booking uses availability, idempotency on supported requests, and the database overlap constraint. Reminder work is asynchronous, with in-app delivery and optional push.
- The evaluation directory uses fixtures only in its separate stack. The hospital cards omit coordinates, routing, phone numbers, and emergency claims for fictional facilities.

## 8. Questions to prepare for

| Question | Answer |
| --- | --- |
| Why these three roles? | Each role has a distinct task and access boundary. Ranger records and shares, clinician coordinates care, and admin verifies and monitors. |
| Why two application services? | Express handles accounts, persistence, authorization, and workflow state. FastAPI serves Python rules and prediction code behind an internal contract. |
| Why PostgreSQL and Redis? | PostgreSQL maintains durable relationships and transactional constraints. Redis supports the job queue and short-lived lookup caching. |
| What happens if two users book the same slot? | The booking workflow checks the slot, and the PostgreSQL exclusion constraint resolves overlapping writes even when requests arrive concurrently. |
| Why can the score start empty? | The app requires eligible dose outcomes to calculate overall wellness and keeps a sparse history explicit. |
| How do you avoid training leakage? | Use shared features, grouped and chronological splits, and events already finalized as of the prediction. Treat the supplied CSV limitations as unresolved when reporting results. |
| How are records shared? | The Ranger grants individual scopes, and the next clinician request checks the currently active grants. |
| What would you prioritize after the mid evaluation? | Validate the model with traceable timestamped data, run field tests with consent, exercise integration failure recovery, and measure reminder and booking reliability under load. |

## 9. Verification and repository references

The evaluation build passed the frontend production build and all 51 API tests. A browser rehearsal signed in as a Ranger, opened the fictional hospital list, found a verified doctor and booked an available slot. The live API confirmed the visit as the doctor and returned the pending clinician to the admin. All six services reported healthy, and the intelligence metadata returned `baseline_only`.

The API suite covers contracts, authentication and role checks, dosing, scheduling, reminders, care access, admin operations, and the Ranger-to-doctor workflow. It resets its database between tests. Use a disposable PostgreSQL database and Redis instance when running it. After applying Prisma migrations to the test database, set `TEST_DATABASE_URL`, `TEST_REDIS_URL`, and the required test secrets, then run `npm test`. The frontend check is `npm --prefix frontend run build`, and the JavaScript syntax check is `npm run check` after installing dependencies.

Use these references to answer implementation questions.

- [Feature-to-route and test coverage map](FEATURE_CHECKLIST.md)
- [Normal deployment and configuration](DEPLOYMENT.md)
- [Evaluation account loader](../apps/api/src/seed-evaluation.js)
- [Data model and relationships](../apps/api/prisma/schema.prisma)
- [ML pipeline, data limitations, and training workflow](../ml/README.md)
