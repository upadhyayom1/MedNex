# MedNex Shared Contracts (`packages/contracts`)

Language-neutral, versioned JSON schemas and request/response fixtures shared between `apps/api` (Express) and `apps/intelligence` (FastAPI).

- **Do not add Python or TypeScript runtime imports here.**
- All internal Express ↔ FastAPI contracts live under `v1/` with positive and negative examples so both services can validate against identical fixtures.
