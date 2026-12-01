# MedNex Express API & Worker Deployment Guide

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

## 3. Database Migration & Synthetic Seed
```bash
# Generate the Prisma client and apply migrations using DIRECT_URL
npm run prisma:generate
npm --workspace=@mednex/api run prisma:deploy

# Optional synthetic demo data (never run in production with real data)
npm --workspace=@mednex/api run prisma:seed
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

Install frontend dependencies with `npm --prefix frontend ci` and start Vite with `npm --prefix frontend run dev`. Live mode is the default. Vite sends `/api/v1` to the API on port 3000. For production, route `/api/v1` to Express from the frontend origin or set `VITE_API_BASE_URL` and add the frontend origin to `CORS_ORIGINS`. Serve `index.html` as the fallback for frontend routes. Set `VITE_APP_MODE=demo` to use the isolated sample workspace.

For Google Calendar, register the frontend `/calendar` URL as the OAuth redirect URI and set `GOOGLE_REDIRECT_URI` to that URL. Start the worker to process queued calendar sync, reminders, predictions, and reports.

For browser push, set `VITE_VAPID_PUBLIC_KEY` to the API's `VAPID_PUBLIC_KEY`. Serve the frontend over HTTPS or localhost. A Ranger can opt in during registration and grant browser notification permission.

For recovery email, set `RESEND_API_KEY`, `PASSWORD_RESET_FROM`, and `PASSWORD_RESET_URL`. Use the frontend's `/forgot-password` URL and a verified sender domain. Reset tokens require Redis 6.2 or later.

## 6. Verification Commands
```bash
npm run check   # Node JS syntax check across src/ and tests/
npm run test    # Unit, contract, integration, load, and E2E test suites
```
