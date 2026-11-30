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
# Apply migrations using DIRECT_URL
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

## 5. Verification Commands
```bash
npm run check   # Node JS syntax check across src/ and tests/
npm run test    # Unit, contract, integration, load, and E2E test suites
```
