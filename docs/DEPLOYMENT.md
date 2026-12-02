# MedNex Deployment Guide

For the presentation stack with fictional clinicians and facilities, see the [mid-evaluation guide](MID_EVALUATION.md).

## Docker Compose

From the repository root, generate a local `.env` once. Keep the file across upgrades so existing tokens and encrypted data keep working.

```sh
if [ ! -e .env ]; then
  (umask 077
   for key in POSTGRES_PASSWORD JWT_ACCESS_SECRET JWT_REFRESH_SECRET ENCRYPTION_KEY INTELLIGENCE_SERVICE_TOKEN; do
     printf '%s=%s\n' "$key" "$(openssl rand -hex 32)"
   done > .env)
fi
docker compose up --build -d --wait
```

Open [MedNex](http://localhost:8080). Nginx serves the frontend and forwards `/api/v1/*` to Express. The API and worker start after a one-time Prisma migration service succeeds. PostgreSQL and Redis use named volumes. The API, worker, intelligence service, PostgreSQL, and Redis communicate on the Compose network.

```sh
docker compose ps -a
curl -f http://localhost:8080/api/v1/health/ready
docker compose logs -f api worker intelligence
docker compose stop
```

Set `APP_PORT` in `.env` to change the host port. Set `APP_ORIGIN` to the browser-facing URL when using an external HTTPS reverse proxy. See the root `.env.example` for Google Calendar, browser push, recovery email, and optional Gemini settings. Rebuild the frontend after changing the VAPID public key.

A new stack starts with an empty database. Rangers and clinicians register through the sign-in page. To provision an administrator, use the command below from Bash. It creates a new account with the supplied credentials and rejects an email already in use.

```bash
read -rp "Administrator email: " admin_email
read -rsp "Administrator password: " admin_password && echo
printf '%s' "$admin_password" | docker compose exec -T api node src/create-admin.js "$admin_email"
unset admin_password
```
Express uses its existing baseline for missed-dose predictions when the intelligence prediction endpoint is unavailable.

`docker compose down` removes the stack containers and network while keeping both data volumes.

## Enable Gemini generation

Create a Google AI Studio API key with access to the Gemini Developer API. Set these variables in the ignored `.env` file, or in `.env.evaluation.local` for the evaluation stack. Keep the key in that file or your deployment's secret store.

```dotenv
ENABLE_LLM_SYMPTOM_EXPLANATIONS=true
GEMINI_API_KEY=your-key
# Optional override for a Gemini model supporting structured output
GEMINI_MODEL=gemini-3.5-flash-lite
```

Compose passes the credential only to FastAPI. The feature flag enables Gemini for the health assistant, capsule and symptom explanations, weekly insights, symptom-risk explanations, and routine tips. Safety rules and consent checks determine which requests can use Gemini. Missed-dose forecasting uses its separate prediction pipeline.

Apply the settings and verify a real schema-constrained call with fictional input.

```bash
docker compose up -d --build --wait
docker compose exec -T intelligence python - < ml/scripts/check_gemini.py
```

For the evaluation stack, add `--env-file .env.evaluation.local -p mednex-evaluation` after `docker compose` in both commands. The probe exits with a reason such as a missing key, denied credentials, unavailable model, quota limit, or timeout. The intelligence service remains healthy in deterministic mode when Gemini is disabled or unconfigured, and it falls back if a request fails.

[Google Gemini API key setup](https://ai.google.dev/gemini-api/docs/api-key) · [Google Gemini models](https://ai.google.dev/gemini-api/docs/models)

## Running services outside Compose

## 1. Architecture
- **API Process (`apps/api/src/server.js`)**: Public HTTP server mounted under `/api/v1` (OpenAPI 3.1 JSON at `/api/v1/openapi.json`, Swagger UI at `/api/v1/docs`).
- **BullMQ Worker Process (`apps/api/src/worker.js`)**: Background Node worker executing reminders, missed-dose finalization, daily 30-day dose window replenishment, retention cleanup, calendar sync, missed-dose prediction refreshes, and weekly insight generation. Does not expose a public HTTP port.
- **Database**: Neon PostgreSQL (`DATABASE_URL` pooled runtime connection, `DIRECT_URL` direct connection for Prisma migrations).
- **Queue & Cache**: Redis (`REDIS_URL`).

## 2. Environment Variables
Copy `apps/api/.env.example` to `apps/api/.env` and configure:
- `DATABASE_URL` (pooled Neon URL with `?sslmode=require`)
- `DIRECT_URL` (direct Neon URL with `?sslmode=require` for `prisma migrate deploy`)
- `REDIS_URL`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (min 32 chars each)
- `ENCRYPTION_KEY` (64 hex chars / 32 bytes for AES-256-GCM encryption of Push & OAuth tokens)
- `CORS_ORIGINS` (comma-separated frontend origins)
- `INTELLIGENCE_BASE_URL`, `INTELLIGENCE_SERVICE_TOKEN` (private Express ↔ FastAPI auth)
- Optional integrations: `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OSM_PROVIDER_URL`, `OSM_USER_AGENT`

## 3. Database Migration
```bash
# Generate the Prisma client and apply migrations using DIRECT_URL
npm run prisma:generate
npm --workspace=@mednex/api run prisma:deploy
```

## 4. Local Infrastructure & Running
```bash
# Start Postgres + Redis locally if not running natively
docker compose -f infra/docker-compose.yml up -d

# Start API server and Worker in separate terminals
npm run dev:api
npm run dev:worker
```

## 5. Frontend configuration

Install frontend dependencies with `npm --prefix frontend ci` and start Vite with `npm --prefix frontend run dev`. Vite sends `/api/v1` to the API on port 3000. For production, route `/api/v1` to Express from the frontend origin or set `VITE_API_BASE_URL` and add the frontend origin to `CORS_ORIGINS`. Serve `index.html` as the fallback for frontend routes.

For Google Calendar, register the frontend `/calendar` URL as the OAuth redirect URI and set `GOOGLE_REDIRECT_URI` to that URL. Start the worker to process queued calendar sync, reminders, predictions, and reports.

For browser push, set `VITE_VAPID_PUBLIC_KEY` to the API's `VAPID_PUBLIC_KEY`. Serve the frontend over HTTPS or localhost. A Ranger can opt in during registration and grant browser notification permission.

For recovery email, set `RESEND_API_KEY`, `PASSWORD_RESET_FROM`, and `PASSWORD_RESET_URL`. Use the frontend's `/forgot-password` URL and a verified sender domain. Reset tokens require Redis 6.2 or later.

## 6. Verification Commands
```bash
npm run check   # Node JS syntax check across src/ and tests/
npm run test    # Unit, contract, integration, load, and E2E test suites
```
