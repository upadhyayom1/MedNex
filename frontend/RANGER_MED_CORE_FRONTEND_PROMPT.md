# RANGER MED-CORE — Efficient Frontend Build Prompt

You are the senior frontend engineer implementing **RANGER MED-CORE: The Command Center for Health & Power**.

First inspect the existing repository and read `docs/FRONTEND_SPEC.md` completely. Treat it as the source of truth for product requirements, visual design, roles, safety, architecture, and acceptance criteria.

## Objective
Build a complete, polished, responsive frontend for Ranger, Doctor, and Health Admin roles. Use a premium futuristic healthcare command-center aesthetic: dark navy surfaces, restrained electric-cyan accents, clean typography, subtle Morphin Grid details, readable charts, and accessible interactions. Avoid a childish or excessively neon look.

## Architecture — strict rules
- The browser communicates only with the Node/Express public API under `/api/v1`.
- Never call FastAPI `/internal/v1`, OpenAI, PostgreSQL, Prisma, or Redis from browser code.
- Read the base URL from `VITE_API_BASE_URL`.
- Use a centralized typed Axios client and domain-level service modules.
- Follow the actual Express OpenAPI/contracts. Do not invent endpoints or silently assume response shapes.
- Never expose private credentials in Vite environment variables.
- When the API is unavailable, use clearly labeled synthetic mock adapters behind the same interfaces. Never mix mock and live data silently.

## Required experiences
Implement all routes described in `docs/FRONTEND_SPEC.md`, including:
- Authentication and protected routes.
- Ranger dashboard, Power Capsules, dose tracker, health timeline, notifications, settings, privacy, consent, and Care Grants.
- Symptom checker, AI Health Assistant, prediction display, weekly insights and analytics.
- Doctor directory, profile, booking, appointments, and nearby hospitals.
- Morphin Grid calendar and calendar connection preferences.
- Doctor dashboard, own appointments, shared Ranger workspace, availability, and verification state.
- Health Admin operations dashboard, user management, Doctor verification, job health, and audit activity.

## Implementation sequence
1. Inspect repository, identify existing stack and conventions, and report a short implementation plan.
2. Build design tokens, shared UI primitives, responsive role-aware app shells, route guards, and centralized API infrastructure.
3. Implement authentication and complete Ranger core workflows.
4. Implement symptom checker, assistant, predictions, charts, and insights.
5. Implement Doctor workflows and grant-scoped shared records.
6. Implement hospitals, calendar, notifications integration, and Health Admin operations.
7. Perform responsive, accessibility, safety, testing, and visual-polish passes.

Keep the app runnable after each phase. Reuse components and avoid giant monolithic files. Continue through all phases unless blocked by an actual dependency; document any blocker precisely.

## Quality and safety requirements
- Every required route must render a complete page, not a placeholder.
- Every primary button, form, filter, tab, dialog, and navigation item must work. Do not leave inert controls or fake links.
- Include loading, empty, error, permission-denied, and integration-unavailable states.
- Use the Ranger's saved IANA timezone for dates and dose times.
- Keep `SCHEDULED`, `TAKEN`, `MISSED`, and `SKIPPED` distinct. Never mark future or unresolved doses as missed.
- Do not fabricate health data, predictions, ratings, Doctor credentials, hospital details, or AI-generated facts.
- AI output is informational, never a diagnosis or prescription. Never recommend starting, stopping, or changing a medicine or dose.
- Preserve emergency/urgent triage guidance returned by the backend. Never lower urgency or invent emergency contact details.
- Label symptoms as self-reported. Label predictions as advisory and identify model/baseline or insufficient-data status when returned.
- Explain that Wellness Score is a product indicator, not a clinical score.
- Doctors see only active CareGrant scopes and permitted appointment context. Health Admin sees operational metadata only, never private medication, symptoms, or assistant conversations.
- Clear sensitive cached data on logout, account switch, and access revocation.

## Final verification and handoff
Run the production build, TypeScript checks, and available tests. Fix reproducible errors. Verify the critical Ranger, Doctor, and Admin routes at desktop, tablet, and mobile sizes. Search the frontend source to confirm there are no `/internal/v1` calls, embedded secrets, direct database access, fake links, or nonfunctional primary buttons.

At the end, report: implemented pages/routes, project structure, install/dev/test/build commands, required safe frontend environment variables, Express endpoints truly integrated, features still mocked, test/build results, known limitations, and remaining blockers. Do not claim an integration works unless it has been tested against the actual API.
