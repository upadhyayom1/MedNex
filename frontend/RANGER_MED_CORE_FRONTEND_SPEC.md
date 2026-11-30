# RANGER MED-CORE — Frontend Design & Implementation Specification

> **Product:** RANGER MED-CORE — The Command Center for Health & Power  
> **Document type:** Frontend product, UX, visual design, architecture, and implementation brief  
> **Audience:** Frontend developers and AI coding agents (Antigravity, Cursor, Windsurf, etc.)  
> **Status:** Build specification  

---

## 1. Product vision

RANGER MED-CORE is a healthcare management command center for three user roles: **Ranger**, **Doctor**, and **Health Admin**. It helps Rangers manage medicines (called **Power Capsules** in the product interface), scheduled doses, reminders, health records, symptom assessments, appointments, and health insights. Doctors can view only the Ranger information that has been explicitly shared with them. Health Admin users manage platform operations and verification without gaining unrestricted access to private medical information.

The interface should feel like a polished, futuristic healthcare product—not a game UI. Use the Power Ranger / Morphin Grid concept as a subtle visual identity: energy lines, grid patterns, capsule terminology, and a refined sci-fi command-center aesthetic. Keep the product calm, credible, readable, and appropriate for a real health application.

### Core experience goals

1. Let a Ranger immediately understand what needs attention today.
2. Make it easy to record a dose as taken, skipped, or corrected without confusion.
3. Make schedules, reminders, and time zones understandable and trustworthy.
4. Present symptom guidance and AI-generated content safely, with clear uncertainty and escalation language.
5. Make health history and trends understandable without implying a diagnosis.
6. Make consent and role-based access visible and controllable.
7. Give Doctors and Health Admins focused dashboards for their actual permissions.
8. Work cleanly on desktop, tablet, and mobile.

---

## 2. Non-negotiable architecture and integration rules

The frontend is a client application. It must not become a second backend.

### 2.1 System boundary

```text
React Frontend
      |
      | HTTPS / JSON — public API only
      v
Node.js + Express API (/api/v1)
      |                 |
      |                 +--> Neon PostgreSQL through Prisma
      |                 +--> Redis / BullMQ jobs and notifications
      |                 +--> Google Calendar / Web Push / hospital provider
      |
      | private authenticated service request
      v
Python + FastAPI Intelligence Service (/internal/v1)
```

**Frontend rules:**

- The browser communicates only with the Node/Express public API under `/api/v1`.
- Never call FastAPI `/internal/v1` endpoints from the browser.
- Never connect directly to Neon, PostgreSQL, Prisma, or Redis from the frontend.
- Never expose service tokens, OpenAI keys, database credentials, OAuth client secrets, encryption keys, or VAPID private keys in frontend code.
- Do not implement business-critical scheduling, prediction, triage, authorization, or adherence calculations only in the UI. The frontend displays and validates user input; the backend owns authoritative rules and persisted state.
- Keep API calls behind typed service modules. Do not scatter raw `fetch` or Axios calls throughout components.
- Use synthetic mock data only for local/demo mode. Clearly separate mock adapters from real API adapters.

### 2.2 Public API contract

- Base path: `/api/v1`.
- Success shape: `{ "data": ..., "meta": { "requestId": "..." } }`.
- Paged responses include `nextCursor` in metadata or the documented response shape.
- Error shape: `{ "error": { "code": "...", "message": "...", "details": ... }, "requestId": "..." }`.
- Use UUID IDs and ISO-8601 timestamps with offsets at the API boundary.
- Store/display all instants as UTC values converted for the user's saved IANA timezone. Do not assume the browser timezone is the user's configured timezone.
- List requests should use cursor pagination and a bounded page size (default 20, maximum 100) where the endpoint supports it.
- Respect `401`, `403`, `404`, `409`, `422`, `429`, `502`, and `503` responses. Show user-friendly messages without hiding the underlying state conflict or permission denial.
- Send an `Idempotency-Key` for state-changing actions when required by the API, especially dose logging, booking, reminder snooze, and external event creation.
- Include the request ID in support/debug details when available, but do not show raw stack traces.

### 2.3 Role and permission model

| Role | Frontend experience | Access boundaries |
|---|---|---|
| Ranger | Personal health command center | Own capsules, doses, reminders, symptoms, assessments, timeline, insights, assistant, appointments, care grants, settings, and own calendar connection. |
| Doctor | Clinical workspace | Only verified Doctor accounts. Can see only Rangers who have granted the exact required CareGrant scopes. Can manage own profile, availability, relevant appointments, and allowed notes. |
| Health Admin | Platform operations console | User status, Doctor verification, queue/job health, and restricted audit metadata. No default access to symptoms, medication details, AI conversations, or private clinical notes. |

**Permission requirements:**

- Hide inaccessible UI actions, but never rely on hidden controls for security. Express enforces every permission.
- If access is absent or revoked, immediately stop rendering the previously shared clinical data and show a neutral access-revoked state.
- Doctors must not see a general unscoped Ranger directory or another Doctor's records.
- A Doctor's shared summary must reflect active CareGrant scopes (`SUMMARY`, `SYMPTOMS`, `MEDICATIONS`, `APPOINTMENTS`).
- Health Admin views must use operational summaries only. Do not make clinical data accessible through search, analytics, detail drawers, exports, or notifications.

---

## 3. Recommended frontend technology

Use the existing repository's conventions where sensible. If the frontend has not yet been scaffolded, use:

| Area | Recommended choice |
|---|---|
| Framework | React + Vite |
| Language | TypeScript with strict mode |
| Styling | Tailwind CSS, with design tokens and reusable component variants |
| Routing | React Router |
| Icons | Lucide React |
| Charts | Recharts |
| Motion | Framer Motion, used sparingly |
| Forms | React Hook Form + Zod |
| Server state | TanStack Query (preferred) or a consistent existing query layer |
| HTTP | Axios with a centralized client and interceptors |
| Notifications/toasts | Sonner or the project's existing toast system |
| Maps | React Leaflet + OpenStreetMap tiles/provider adapter |
| Date/time | A timezone-aware date library such as date-fns + a timezone plugin, or Luxon |
| Tests | Vitest + React Testing Library; Playwright for end-to-end flows if available |

Do not add libraries that duplicate an existing project capability. Pin compatible versions and verify installation/build commands before using a library.

### Suggested project structure

```text
src/
  app/
    App.tsx
    router.tsx
    providers.tsx
    queryClient.ts
  assets/
  components/
    ui/                 # Button, Input, Select, Dialog, Drawer, Tabs, Badge, etc.
    layout/             # AppShell, Sidebar, Topbar, MobileNavigation
    data-display/       # StatCard, StatusBadge, EmptyState, DataTable
    feedback/           # Toast, ErrorState, LoadingState, ConfirmDialog
    charts/             # AdherenceChart, SymptomTrendChart
    health/             # DoseCard, CapsuleCard, TimelineItem, SafetyNotice
  features/
    auth/
    dashboard/
    capsules/
    doses/
    reminders/
    symptoms/
    assistant/
    timeline/
    doctors/
    appointments/
    hospitals/
    calendar/
    insights/
    notifications/
    care-grants/
    doctor-workspace/
    admin/
    settings/
  hooks/
  lib/
    apiClient.ts
    dateTime.ts
    permissions.ts
    formatters.ts
    validation.ts
  services/             # Typed endpoint wrappers grouped by domain
  types/                # API and domain types
  mocks/                # Synthetic fixtures and mock service adapters only
  styles/
    globals.css
    tokens.css
  tests/
```

Feature folders should contain related pages, components, hooks, schemas, and tests. Keep shared visual primitives in `components/ui`; do not turn the project into one giant page component.

---

## 4. Visual design system

### 4.1 Visual direction

**Design keywords:** futuristic healthcare, premium command center, dark navy canvas, crisp data visualization, electric cyan accents, subtle energy-grid details, high trust, low clutter.

The interface should look like a real SaaS healthcare dashboard with a recognizable Ranger identity. Avoid a childish comic-book appearance, overuse of neon, excessive glow, or decorative sci-fi elements that reduce readability.

### 4.2 Color tokens

Use CSS variables so the palette can be adjusted consistently. Suggested starting values:

| Token | Suggested value | Usage |
|---|---|---|
| `--color-bg` | `#07111F` | Main application background |
| `--color-surface` | `#0D1B2A` | Sidebar and large panels |
| `--color-card` | `#112338` | Cards and secondary surfaces |
| `--color-card-elevated` | `#162C43` | Menus, hover panels, dialogs |
| `--color-border` | `#213B52` | Subtle borders and separators |
| `--color-text` | `#F4F8FC` | Primary text |
| `--color-muted` | `#9CB0C4` | Secondary text and labels |
| `--color-primary` | `#35D6F2` | Primary actions and highlights |
| `--color-primary-strong` | `#14B8D4` | Active states and focus accents |
| `--color-success` | `#35C98A` | Taken/complete/success states |
| `--color-warning` | `#F4B84A` | Upcoming/caution states |
| `--color-danger` | `#F06B75` | Missed/error/urgent states |
| `--color-info` | `#7EA8FF` | Informational states |

These are design starting points, not fixed requirements. Confirm contrast for text, icons, focus rings, chart labels, and status badges. Do not use color alone to communicate dose or urgency status; always pair color with text/icon/shape.

### 4.3 Typography

- Use a clean sans-serif such as Inter, Geist, or the repository's existing font.
- Page titles: 24–32 px desktop; 22–26 px mobile.
- Section headings: 16–20 px.
- Body: 14–16 px with comfortable line height.
- Metadata: 12–13 px, but never too small for critical information.
- Use tabular numerals for counts, times, dates, and percentages when helpful.
- Keep labels short and sentence case. Avoid all-caps labels for long content.

### 4.4 Layout and spacing

- Desktop app shell: fixed/collapsible left navigation, top bar, scrollable page content.
- Sidebar width: approximately 248–272 px expanded, 72–80 px collapsed.
- Topbar height: approximately 64–72 px.
- Main content maximum width: approximately 1440 px; keep dense tables usable on wider displays.
- Use a consistent 4/8 px spacing scale.
- Cards: 14–20 px radius, 1 px low-contrast border, restrained shadow.
- Maintain predictable page gutters (24–32 px desktop, 16–20 px tablet, 12–16 px mobile).
- Avoid overly large empty hero sections. Put useful information above the fold.

### 4.5 Surface and visual effects

- Use gradients only for emphasis, such as a Ranger greeting panel or a selected metric.
- Add subtle grid/energy-line backgrounds at very low opacity in selected hero areas only.
- Use a restrained cyan glow for focus/active states. Do not place glow around every card.
- Use separators and whitespace to organize dense content.
- Use skeletons that match the final layout rather than generic spinners for every page.

### 4.6 Theme behavior

- Implement the dark theme as the primary product theme.
- A light theme may be added if time allows, but all components must be built from tokens so the theme can be introduced consistently.
- Persist user theme preference through the backend when supported, otherwise local preference is acceptable. Do not store health data or authentication secrets in local storage.

---

## 5. Global application shell and navigation

### 5.1 Ranger shell

**Sidebar navigation:**

- Overview
- Power Capsules
- Dose Tracker
- Health Timeline
- Symptom Checker
- AI Health Assistant
- Doctors & Appointments
- Nearby Hospitals
- Morphin Grid Calendar
- Health Insights
- Notifications
- Settings

**Topbar elements:**

- Current page title or breadcrumb
- Search only for the current user's accessible records, with permission-aware results
- Notification bell with unread count
- Current date/time context where helpful
- User avatar and profile menu
- Optional sidebar collapse control

### 5.2 Doctor shell

- Doctor Overview
- My Appointments
- My Rangers / Shared Care (only active grants)
- Availability
- Profile & Verification
- Notifications
- Settings

Avoid a broad “all patients” directory. A Doctor should see only Rangers connected through a valid grant or appointment context allowed by policy.

### 5.3 Health Admin shell

- Operations Overview
- User Management
- Doctor Verification
- Background Jobs & Integrations
- Audit Activity
- Settings

Do not include clinical record navigation in the Admin shell.

### 5.4 Responsive navigation

- Desktop: persistent sidebar.
- Tablet: collapsible sidebar or overlay drawer.
- Mobile: compact topbar and bottom navigation for the most important Ranger areas (Overview, Doses, Capsules, Assistant, More). Put remaining destinations in a “More” sheet/drawer.
- Keep primary actions reachable with one hand on mobile.
- Ensure menus, drawers, and dialogs fit within the viewport and support keyboard interaction.

---

## 6. Required pages and page-level design instructions

All pages must have: a descriptive title, clear primary action, loading state, empty state, error state, permission-denied state where relevant, and responsive behavior. Do not create static screenshots disguised as a functioning product. Every important control must work.

### 6.1 Authentication

**Routes:** `/login`, `/register`, `/forgot-password`, optional `/reset-password`.

**Login page:**
- Product wordmark: `RANGER MED-CORE`.
- Short line: “Your health. Your command center.”
- Email and password fields, show/hide password, remember-device option only if supported, forgot-password link, submit button.
- Clear validation and server error states.
- Do not show an admin/doctor role selector that can grant privileged access. Role comes from the authenticated account and backend authorization.

**Ranger registration:**
- Display name, email, password, confirm password, timezone selection, required consent disclosures.
- Provide links to terms/privacy documents if available.

**Doctor registration/onboarding:**
- Separate route and flow if supported.
- Show verification-pending status. Never imply that a new Doctor account has clinical access before verification.

**Acceptance:** users can submit forms, see validation, handle loading/errors, and land on the correct role dashboard after authentication.

### 6.2 Ranger command center dashboard

**Route:** `/app/dashboard` or `/app`.

This is the most important Ranger page. The first viewport should answer: “What should I do today?”

**Recommended layout:**

1. **Greeting header:** “Good morning, Ranger” with current date localized to the saved timezone. Avoid excessive greeting graphics.
2. **Today overview strip:** doses taken / total eligible today, next dose time, adherence percentage for a labeled period, upcoming appointment.
3. **Today's Power Capsules:** compact dose cards grouped into Overdue, Upcoming, Taken, and Missed. Each card shows capsule label, scheduled time, status, and the allowed actions.
4. **Quick actions:** Add Power Capsule, Log Symptom, Ask Health Assistant, Find a Doctor.
5. **Adherence visualization:** 7-day or 30-day chart with clear labels and denominator context.
6. **Health trend preview:** self-reported symptom trend, with a visible “Based on your logged entries” label.
7. **Missed-dose prediction panel:** show risk band and up to three understandable factors only when a valid prediction exists. Show “Not enough history yet” for insufficient data.
8. **Weekly insight preview:** concise summary and link to full report.
9. **Upcoming appointment card** and recent timeline activity.

**Dashboard rules:**
- “Wellness score” is a product indicator, not a clinical measurement. Label it clearly and show its components or an info tooltip explaining the formula.
- Never imply that no symptom logs means the user is symptom-free.
- Keep all metrics period-labeled (e.g., “Last 7 days”).
- Do not display fake “live” readings, fabricated health metrics, or invented AI predictions.
- Missing/insufficient data should have a deliberate empty state, not a fabricated percentage.

### 6.3 Power Capsule management

**Routes:** `/app/capsules`, `/app/capsules/new`, `/app/capsules/:id`, `/app/capsules/:id/edit`.

**Capsule list page:**
- Page heading and prominent “Add Power Capsule” action.
- Search and filters: Active, Paused, Archived; optional route/frequency filters if supported.
- Card or table layout with capsule name, strength, route, schedule summary, next dose, and status.
- Empty state: explain how to add the first capsule.

**Add/edit flow:**
- Use a clear multi-section form or stepper: Basic details → Schedule → Reminder preferences → Review.
- Fields should match backend schema and available data: name, strength, unit, route, instructions, notes (optional), start/end dates, recurrence, local times, days/interval, quantity per dose, timezone.
- Clearly distinguish medicine instructions entered by the user/clinician from generated explanation text.
- Validate schedule conflicts and invalid dates; do not infer or auto-fill a dose from an AI suggestion.
- Explain that the product does not prescribe or change a medication.

**Details page:**
- Capsule overview and current schedule version.
- Next scheduled doses.
- History and events.
- Actions: Edit details, Change schedule, Pause, Resume, Archive.
- Confirmation dialog for pause/archive/schedule replacement, explaining that past dose history remains preserved.
- “Explain this capsule” action can show the FastAPI-generated explanation returned by Express. Display source/unknown-facts notice when supplied. Never present unverified medicine facts as authoritative.

### 6.4 Dose tracker

**Routes:** `/app/doses`, `/app/doses/:id`.

**Purpose:** let a Ranger quickly understand and record dose outcomes.

**Page layout:**
- Date selector with Today shortcut and previous/next day controls.
- Tabs or filters: All, Upcoming, Overdue, Taken, Missed, Skipped.
- Timeline/list grouped by local time of day.
- Each dose card: capsule name, strength if available, scheduled time, local timezone context, status badge, and permitted action.
- Quick action buttons: Mark as Taken, Skip, Snooze (where supported), View Details.
- Dose detail drawer/page: due time, current status, event history, reminder information, correction action where authorized.

**Critical status language:**
- `SCHEDULED`: Upcoming or Due.
- `TAKEN`: Taken at [time].
- `MISSED`: Missed (finalized by the system or confirmed according to API state).
- `SKIPPED`: Skipped (user action); never merge with missed.
- If the backend has not finalized an occurrence, do not show it as missed merely because its scheduled time has passed.

**Interaction rules:**
- Mark Taken should update optimistically only when the query layer can safely roll back; otherwise show a pending state until confirmed.
- Disable repeated submissions while a mutation is in flight.
- Use idempotency keys for dose state mutations.
- Handle `409` conflict by refreshing the occurrence and showing its latest status.
- Correction must require an explicit confirmation and reason if the API requires it.
- Snoozing a reminder must not visually change the original scheduled dose time or imply the dose was taken.

### 6.5 Health timeline

**Route:** `/app/timeline`.

**Purpose:** one chronological view of relevant events.

**Event types:** dose taken/missed/skipped/corrected, symptom entries, symptom assessments, appointments, alerts, and weekly insights.

**Design:**
- Vertical timeline with date grouping.
- Event-type filters and date range.
- Each event shows timestamp in user's timezone, type, concise summary, and link to the relevant detail page.
- Infinite/cursor pagination with a “Load more” fallback.
- Make self-reported events visually distinct from system-generated events.
- Do not reveal event details that the current role cannot access.

### 6.6 Symptom checker

**Routes:** `/app/symptom-checker`, `/app/symptoms`, `/app/symptoms/:id`.

**Input flow:**
- Allow a Ranger to choose structured symptoms from a searchable catalog.
- Capture severity (1–10), onset/duration, optional notes, and supported optional measurements.
- Show review step before submission.
- Make it clear what will be saved and used for assessment.
- Respect consent requirements; do not silently send symptom details to an external AI service.

**Results page/panel:**
- Prominent urgency state: Emergency, Urgent, Routine, Self-care, or Uncertain, exactly as returned by the API.
- Show red-flag guidance first and never bury it below AI prose.
- List possible explanations only as possibilities, with explicit uncertainty.
- Show recommended next steps and “seek care within” timing only if the API returns it.
- Persistent statement: “This is guidance, not a diagnosis.”
- Provide actions such as View symptom log, Find a doctor, or Contact emergency services according to the returned urgency and configured reliable region data.

**Safety rules:**
- Never generate a diagnosis in the frontend.
- Never downgrade an emergency or urgent status.
- Never invent a local emergency number or claim a provider is open/available without verified data.
- If the assessment service is unavailable, show an honest unavailable/pending state and the backend-provided fallback guidance. Do not substitute a fabricated AI answer.
- Emergency guidance must remain visually prominent on mobile and desktop.

### 6.7 AI Health Assistant

**Route:** `/app/assistant`.

**Layout:**
- Left conversation list or compact conversation switcher.
- Main chat stream with user and assistant messages.
- Suggested prompt chips for safe common tasks (e.g., “Explain my reminder schedule”, “Summarize this week's adherence”, “Help me prepare questions for my doctor”).
- Input area with send button, loading indicator, and clear disabled/error state.
- Optional context controls describing what information may be included, based on consent and backend capabilities.

**Behavior:**
- Use Express conversation endpoints; never call OpenAI or FastAPI from the browser.
- Render assistant response, safety category, suggested actions, and disclaimer metadata returned by the API.
- Provide a visible notice that the assistant is informational and not a substitute for a clinician.
- If answer is marked urgent, show the urgent guidance in a persistent notice above the message.
- Handle service timeout with a retry affordance; do not send duplicate messages unintentionally.
- Support conversation history and deletion only where the backend allows it.

**Do not:**
- Present generated text as a prescription.
- Recommend starting, stopping, or changing a medication or dosage.
- Invent interactions, side effects, or catch-up instructions for a missed dose.
- Claim to diagnose a condition.
- Include another user's information in chat context.

### 6.8 Doctors directory and profiles

**Routes:** `/app/doctors`, `/app/doctors/:id`.

- Search verified Doctors only.
- Filters may include specialty, service area, and available appointment slots where the API supports them.
- Doctor cards: name, specialty, verification badge, clinic/location, concise profile, available appointment action.
- Profile page: verified public details, practice information, availability, and booking entry point.
- Clearly distinguish verified status from user reviews or claims. Do not invent ratings or credentials.
- If no verified Doctors are returned, show a useful empty state.

### 6.9 Appointments

**Routes:** `/app/appointments`, `/app/appointments/new`, `/app/appointments/:id`.

- Show upcoming/past appointments with status filters.
- Booking flow: choose verified Doctor → select available slot → review timezone and details → confirm booking.
- Show the Doctor's timezone and the Ranger's localized time when they differ.
- Appointment detail: provider, date/time, status, permitted notes, cancellation/rescheduling actions.
- Reschedule/cancel flows require confirmation and handle unavailable slots or state conflicts.
- Doctor view includes only that Doctor's appointments.
- Use server-validated availability and never present a slot as bookable merely because it was visible in a stale client cache.

### 6.10 Nearby hospitals

**Route:** `/app/hospitals`.

- Map plus accessible list view of nearby hospitals/healthcare facilities.
- Request location permission only after the user chooses to use nearby search.
- Explain why location is requested; allow manual location entry when supported.
- Display only backend/provider-returned locations, coordinates, names, addresses, and distance.
- Include map markers, selected-result card, list/map toggle, and “Open directions” external link where a trustworthy URL is supplied.
- Do not store precise location in client persistence or send it to the AI service.
- Add an explicit note that directory information may be incomplete and the map is not an emergency dispatch service.

### 6.11 Morphin Grid Calendar

**Route:** `/app/calendar`.

- Calendar with month/week/day views, responsive agenda view on mobile.
- Show medication reminders and appointments as different event types.
- Provide filter toggles for doses and appointments.
- Use the Ranger's saved timezone.
- Event click opens a detail drawer; actions follow backend permissions.
- Calendar provider connection status, sync progress, last-synced time, and error/reconnect state.
- Settings for which event types sync and title privacy where supported.
- Google Calendar connection must use the Express OAuth start/callback flow; do not put OAuth secrets in the frontend.
- Provide `.ics` export only through the documented backend route.
- Avoid creating duplicate-looking events when sync is pending or retrying.

### 6.12 Health insights and analytics

**Route:** `/app/insights`.

**Sections:**
- Weekly summary with week range and generated timestamp.
- Adherence trend chart with explicit taken/eligible denominator.
- Dose breakdown: taken, missed, skipped, and unresolved if returned.
- Symptom trend chart labeled “Self-reported symptoms”.
- Routine recommendations grounded in available data.
- Prediction summary and model/baseline label where supplied.
- “Data not sufficient” state when history is sparse.

**Metric requirements:**
- Adherence = taken occurrences divided by finalized eligible occurrences for the stated period, as supplied by the API.
- Show skipped separately. Do not count future or unresolved doses as missed.
- Missed streak must be the backend's finalized consecutive missed sequence.
- Wellness score is not a diagnosis or clinical risk score. Explain the product formula and components when shown.
- Do not claim that an absence of logged symptoms means good health.
- AI summaries must not introduce counts or trends that disagree with displayed source metrics.

### 6.13 Notifications center

**Route:** `/app/notifications` and topbar notification popover.

- Categories: dose reminders, missed-dose notices, appointment updates, insights, account/security.
- Unread styling and unread count.
- Mark one read and mark all read.
- Deep-link notification to the relevant dose, appointment, insight, or setting.
- Show timestamps localized to user timezone.
- Do not expose sensitive medication/symptom text in notification preview unless privacy preferences explicitly allow it.
- Push subscription setup must explain browser permission and support denial/unsubscribe gracefully.

### 6.14 Profile, settings, privacy, and consent

**Route:** `/app/settings` with sections or nested routes.

Include:
- Profile details and saved IANA timezone.
- Appearance/theme preference.
- Reminder lead time, quiet hours, channels, and privacy preferences.
- Push notification permission/subscription state.
- Calendar connection and sync preferences.
- Doctor access grants: list granted Doctors and exact scopes, grant access, revoke access.
- AI/health-data consent preferences, with clear description of what is shared and why.
- Active sessions and sign out/revoke session controls where supported.
- Data retention/deletion information where supported.

**Consent UI:**
- No preselected optional consent.
- Explain data purpose in plain language.
- Provide separate controls for distinct purposes if the backend models them separately.
- Show current state and effective date/version where returned.
- Revocation must be easy to find and must immediately refresh relevant access-controlled data.

### 6.15 Doctor dashboard and workspace

**Routes:** `/doctor/dashboard`, `/doctor/appointments`, `/doctor/rangers/:rangerId`, `/doctor/availability`, `/doctor/profile`.

**Doctor overview:**
- Today's appointments, pending appointment requests, upcoming schedule, profile verification state, availability summary.
- No global patient health feed.

**Appointments:**
- List/calendar view of the Doctor's own appointments.
- Confirm, reschedule, cancel, and complete actions based on allowed status transitions.
- Show only the information the Doctor is permitted to see.

**Shared Ranger workspace:**
- Show the Ranger only when a valid appointment or active CareGrant permits access.
- Display an access summary such as “Shared with you: Summary + Symptoms” based on active grants.
- Sections are individually permission-gated: summary, symptoms, medications, appointments.
- Show source dates and “self-reported” labels.
- Allow scoped clinical notes only if the API supports them; clearly distinguish a Doctor note from a Ranger-entered record.
- On revoked grant, clear cached data and show an access-revoked state.

**Availability:**
- Weekly recurring slots, timezone, slot length, exceptions/blocked dates.
- Conflict feedback and confirmation for changes that affect existing appointments.

**Verification:**
- Show pending/verified/rejected state and required next step.
- Never let a Doctor self-approve.

### 6.16 Health Admin operations console

**Routes:** `/admin/dashboard`, `/admin/users`, `/admin/doctors`, `/admin/jobs`, `/admin/audit`.

**Admin dashboard:**
- User counts by role/status, Doctor verification queue count, background job health, integration availability, failure counts, service status.
- Operational metrics only. No symptom counts by individual, medicine names, assistant conversation content, clinical notes, or medication lists.

**User management:**
- Search/paginate safe account metadata.
- Suspend/reactivate actions with confirmation and audit note where supported.

**Doctor verification:**
- Queue of unverified Doctor applications.
- Show only verification evidence and fields required for verification.
- Approve/reject with explicit confirmation and reason if required.

**Jobs and integrations:**
- Queue health, reminder failures, calendar sync failures, FastAPI error counts, database latency, push subscription delivery health.
- Avoid exposing secrets or raw user payloads.

**Audit activity:**
- Filter by actor/action/object/time using safe metadata.
- Do not display protected clinical content.

---

## 7. Reusable component requirements

Build and reuse the following components with consistent variants and accessible behavior:

### Layout and navigation
- `AppShell`
- `RangerSidebar`, `DoctorSidebar`, `AdminSidebar`
- `Topbar`
- `MobileBottomNav`
- `PageHeader` with title, description, breadcrumbs, and primary action

### Form and interaction
- `Button` (primary, secondary, ghost, danger, loading)
- `Input`, `PasswordInput`, `Textarea`, `Select`, `Combobox`
- `DatePicker`, `TimePicker`, `TimezoneSelect`
- `Checkbox`, `Switch`, `RadioGroup`
- `FormField` with label, help text, and error
- `Dialog`, `Drawer`, `Popover`, `DropdownMenu`, `Tabs`
- `ConfirmActionDialog`

### Health domain
- `CapsuleCard`
- `DoseCard`
- `DoseStatusBadge`
- `UrgencyBanner`
- `SafetyNotice`
- `PredictionCard`
- `AdherenceStatCard`
- `TimelineItem`
- `AppointmentCard`
- `DoctorCard`
- `CareGrantScopeList`

### Data and feedback
- `StatCard`
- `ChartCard`
- `DataTable`
- `FilterBar`
- `PaginationControls` or cursor-based `LoadMore`
- `SkeletonCard`, `PageSkeleton`
- `EmptyState`
- `ErrorState` with retry
- `PermissionDeniedState`
- `ServiceUnavailableState`
- `Toast` / inline mutation feedback

Components must support loading, disabled, error, focus, and responsive states. Avoid duplicate component variants with slightly different behavior across pages.

---

## 8. Frontend data and state architecture

### 8.1 API client

Create one configured HTTP client:

- Base URL from `VITE_API_BASE_URL`.
- Default JSON headers and request ID propagation where appropriate.
- Central response/error normalization.
- Access-token handling consistent with the backend's chosen cookie/token approach. Prefer secure, HttpOnly cookies if the backend implements them; do not invent a token storage strategy that conflicts with the API.
- Refresh handling must prevent concurrent refresh storms and safely handle refresh failure/logout.
- Add request cancellation for search/filter changes and unmounted pages.
- Never print health payloads, symptoms, chat text, medicine names, or credentials to console logs.

### 8.2 Typed domain services

Create typed functions grouped by domain, for example:

```ts
// Illustrative structure only; match the actual API contract.
export const doseService = {
  getToday: () => api.get('/doses/today'),
  list: (params: DoseListParams) => api.get('/doses', { params }),
  markTaken: (id: string, payload: MarkTakenInput, key: string) =>
    api.post(`/doses/${id}/take`, payload, {
      headers: { 'Idempotency-Key': key },
    }),
};
```

Create services for auth, user/profile, capsules, schedules, doses, reminders, notifications, symptoms, assessments, doctors, appointments, dashboard, timeline, predictions, insights, assistant, calendar, hospitals, care grants, and admin operations.

### 8.3 Server state

- Use TanStack Query or the existing project equivalent for loading, caching, invalidation, pagination, retries, and mutations.
- Define stable query keys by domain and filters.
- Invalidate dependent queries after successful mutations (e.g., marking a dose taken updates today's doses, adherence, timeline, dashboard, and possibly prediction state).
- Avoid stale role/permission data after login, logout, or CareGrant revocation.
- Use conservative cache times for sensitive or permission-dependent data.
- Clear user-specific caches on logout and account switch.

### 8.4 Local state

Use local component state for open dialogs, active tabs, form drafts, and transient UI state. Do not copy the entire server data model into a global state store without need.

### 8.5 Mock mode

- Provide a `VITE_USE_MOCKS` or equivalent development-only mode if needed.
- Use realistic but clearly synthetic users and records.
- Never mix mocked and real data in the same UI without an explicit indicator.
- Keep mock services behind the same TypeScript interfaces as real services so swapping adapters is straightforward.
- Mock mode must not silently activate in production.

---

## 9. Public API areas the frontend is expected to consume

The exact request/response types must be taken from the backend OpenAPI/contracts. The following is a frontend integration checklist based on the backend brief; do not invent endpoints where the actual implementation differs.

| Frontend feature | Express API area (under `/api/v1`) |
|---|---|
| Auth | `/auth/register`, `/auth/register-doctor`, `/auth/login`, `/auth/refresh`, `/auth/logout` |
| Current user/profile | `/users/me`, `/users/me/sessions` |
| Care grants | `/care-grants` |
| Capsules | `/capsules`, `/capsules/:id`, `/capsules/:id/schedule`, pause/resume/archive, `/capsules/:id/explanation` |
| Doses | `/doses/today`, `/doses`, `/doses/:id`, take/skip/correct/snooze actions, capsule history |
| Reminders | `/reminder-settings` |
| Notifications | `/notifications`, read/read-all, `/push-subscriptions` |
| Symptoms | `/symptoms`, `/symptoms/check`, `/symptoms/assessments/:id` |
| Doctors | `/doctors`, `/doctors/:id`, Doctor onboarding/profile/availability endpoints |
| Appointments | `/appointments`, `/appointments/:id`, confirm/cancel/complete, Doctor notes where authorized |
| Dashboard | `/dashboard/today`, `/dashboard/adherence`, `/dashboard/symptom-trends` |
| Timeline | `/timeline` |
| Predictions | `/predictions/upcoming`, `/predictions/refresh`, `/predictions/:occurrenceId` |
| Insights | `/insights/weekly`, `/insights/weekly/:weekStart`, symptom-risk and routine tips |
| AI assistant | `/assistant/conversations`, conversation messages, delete conversation |
| Calendar | `/calendar/providers`, connect/callback/connection/preferences/sync, `/calendar/export.ics` |
| Hospitals | `/hospitals/nearby` |
| Health Admin | `/admin/users`, user status, Doctor verification, `/admin/jobs/health`, `/admin/audit` |

**Important:** FastAPI endpoints such as `/internal/v1/assistant/respond`, `/internal/v1/symptoms/assess`, and `/internal/v1/predictions/missed-dose` are service-to-service APIs. They must never appear in frontend service files.

---

## 10. Data visualization rules

- Use Recharts with responsive containers and accessible chart labels/tooltips.
- Prefer a small number of meaningful charts over a wall of graphs.
- Every chart must have a title, period, unit/definition, and empty state.
- Adherence charts must use backend-provided counts and clearly communicate denominator and skipped/unresolved exclusions.
- Symptom charts must say “Self-reported” and must not imply clinical diagnosis.
- Prediction risk should use text labels (Low/Moderate/High/Insufficient data), not a decorative gauge that implies precision unsupported by the model.
- Do not show more decimal places than the data justifies.
- Use chart patterns/labels in addition to colors so status remains understandable for color-blind users.
- Provide a compact textual summary for key chart takeaways.

---

## 11. Accessibility and usability requirements

Target WCAG 2.2 AA where practical.

- Semantic HTML and correct heading hierarchy.
- Keyboard-accessible navigation, menus, forms, dialogs, calendars, and maps/list alternatives.
- Visible focus rings with sufficient contrast.
- Labels for all inputs; errors associated with the relevant fields.
- Dialog focus trap, Escape handling, and focus restoration.
- Accessible status announcements for async dose actions and form submission.
- Respect `prefers-reduced-motion`; motion must never be required to understand a state.
- Do not communicate urgency or success by color alone.
- Minimum comfortable touch targets around 44 × 44 px for primary mobile actions.
- Support zoom/reflow and avoid horizontal overflow at narrow widths.
- Ensure chart information is available in text form.
- Use plain language. Avoid unexplained medical abbreviations.

---

## 12. Security, privacy, and safety requirements in the UI

- Treat all frontend data as potentially sensitive. Do not log it, place it in analytics events, or add it to URLs unless explicitly necessary and approved.
- Avoid placing symptoms, medicine names, appointment reasons, or assistant text in query strings.
- Do not store health data or tokens in `localStorage` by default. Follow the backend's secure authentication design.
- Clear sensitive caches on logout, account switch, and access revocation.
- Do not include private health details in push/notification previews unless the user explicitly opts in and the backend supports it.
- Show consent and permission boundaries in understandable language.
- Keep admin UI free of clinical content.
- Render AI/ML results as advisory and versioned metadata when the API supplies it. Never turn prediction into a medical instruction.
- The frontend must not make clinical decisions, calculate emergency triage, infer diagnosis, or recommend medication changes.
- If a backend returns an emergency/urgent assessment, display it immediately and prominently; do not wait for animation or nonessential data.
- If a dependency is unavailable, say so clearly. Do not fabricate substitute medical guidance.

---

## 13. Motion and interaction design

Use Framer Motion only for small enhancements:

- Sidebar collapse/expand.
- Drawer/dialog entrance and exit.
- Subtle card hover/press feedback.
- Tab underline or route transition if it does not delay content.
- Small chart reveal only when reduced motion is not requested.

Avoid:
- Full-screen animated intros.
- Continuous pulsing/glowing medical alerts.
- Excessive parallax or scrolling effects.
- Motion that delays access to emergency content or primary actions.

---

## 14. Responsive behavior matrix

| Area | Desktop | Tablet | Mobile |
|---|---|---|---|
| Navigation | Persistent sidebar | Collapsible/sidebar drawer | Topbar + bottom nav + More sheet |
| Dashboard | Multi-column cards | Two-column or stacked | Single-column priority order |
| Tables | Full table | Condensed table | Card list or horizontally scrollable only when necessary |
| Calendar | Month/week/day | Agenda + week | Agenda/list default |
| Map | Map + result list | Map with collapsible results | List-first with map toggle |
| Assistant | Conversation list + chat | Compact conversation switcher | Chat-first with conversation drawer |
| Forms | Two-column sections where appropriate | Mostly single column | Single column, full-width controls |
| Charts | Full responsive chart | Compact | Simplified chart + text summary |

Do not merely shrink desktop layouts. Reprioritize information and interaction patterns for small screens.

---

## 15. Error, loading, empty, and offline states

Every page and high-value component must handle the following:

### Loading
- Use skeletons matching the target component.
- Disable duplicate submissions while a mutation is pending.
- Preserve user-entered form values after recoverable failures.

### Empty
- Explain what belongs here.
- Provide a relevant next action when permitted.
- Distinguish “no records” from “not enough data yet”.

### Error
- Show a concise message and retry action when safe.
- For validation errors, connect the error to the relevant field.
- For `409`, refresh state and explain the conflict.
- For `403`, show permission messaging rather than pretending the item does not exist.
- For `429`, show a retry-later message.
- For `502/503`, distinguish integration unavailable from saved data unavailable.

### Offline/connection loss
- Show a persistent connection state.
- Do not queue sensitive or safety-critical mutations unless the backend explicitly supports it.
- Do not imply a dose was recorded while the request is pending or failed.
- Retry only safe/idempotent operations automatically.

---

## 16. Development phases and build order

Build in the following order so the product becomes usable early and integration risk stays manageable.

### Phase 1 — Foundation and design system

- Inspect the existing repository before changing it.
- Confirm Vite/React/TypeScript setup and package manager.
- Install only necessary dependencies.
- Configure global tokens, typography, responsive layout, routes, role-aware shells, API client, and shared UI primitives.
- Create authentication pages and protected route handling.

**Exit gate:** app builds; navigation works; role layouts render; forms and dialogs are reusable.

### Phase 2 — Ranger health core

- Dashboard.
- Power Capsule list/create/edit/details.
- Dose tracker and dose action flows.
- Notifications center and reminder preferences.
- Health timeline.

**Exit gate:** main Ranger workflows work using mock adapters or Express API; status labels are correct; mutation errors are handled.

### Phase 3 — Health guidance and insights

- Symptom logging/checker/results.
- AI Health Assistant.
- Health insights/charts.
- Missed-dose prediction presentation.

**Exit gate:** safety language and uncertainty are consistent; no direct FastAPI calls; insufficient-data behavior is present.

### Phase 4 — Care workflows

- Doctor directory and profile.
- Appointment booking and management.
- Care Grants and consent settings.
- Doctor dashboard, shared Ranger workspace, availability, and verification state.

**Exit gate:** frontend routes and controls respect the role model and active grant scopes.

### Phase 5 — Integrations and operations

- Hospital finder/map.
- Morphin Grid Calendar and Google Calendar connection flow.
- Health Admin console.
- Push notification preferences and session management.

**Exit gate:** map/calendar/notification errors are graceful; Admin has no clinical-data UI.

### Phase 6 — QA and polish

- Responsive and accessibility pass.
- Unit/component and end-to-end tests.
- Remove dead links and placeholder buttons.
- Verify all routes, forms, filters, charts, drawers, dialogs, and role redirects.
- Verify production build and document environment variables.

---

## 17. Acceptance checklist

### Product completeness
- [ ] Ranger, Doctor, and Health Admin have separate role-aware experiences.
- [ ] Every required page and route exists.
- [ ] Sidebar/topbar/mobile navigation work and show active route state.
- [ ] All primary buttons and form submissions perform a meaningful action.
- [ ] No fake links, nonfunctional controls, or placeholder-only pages remain.

### Ranger workflows
- [ ] Ranger can register/login and land on the correct dashboard.
- [ ] Ranger can create, view, edit, pause, resume, and archive a Power Capsule as supported by the API.
- [ ] Ranger can view doses by date/status and mark taken, skip, snooze, or correct where allowed.
- [ ] Taken, missed, skipped, scheduled, and unresolved states remain distinct.
- [ ] Ranger can log symptoms and view the returned assessment safely.
- [ ] Ranger can use the AI assistant through Express.
- [ ] Ranger can view timeline, insights, predictions, notifications, appointments, and calendar.
- [ ] Ranger can manage Doctor grants and consent.

### Doctor workflows
- [ ] Doctor onboarding/verification state is visible.
- [ ] Unverified Doctors do not see protected clinical workspaces.
- [ ] Doctor sees only own appointments and active granted Ranger sections.
- [ ] Revoking access clears previously cached shared data.
- [ ] Doctor can manage availability and supported appointment transitions.

### Admin workflows
- [ ] Admin can manage safe account status and Doctor verification.
- [ ] Admin can inspect operational queue/integration health and restricted audit metadata.
- [ ] Admin cannot browse private medication, symptom, or AI conversation data.

### Architecture and privacy
- [ ] Frontend calls only `/api/v1`.
- [ ] No direct FastAPI `/internal/v1` calls exist in browser code.
- [ ] No secrets are bundled into Vite output.
- [ ] No direct database access exists in frontend code.
- [ ] Sensitive values are not logged or exposed in URLs.
- [ ] User-specific caches clear on logout and permission revocation.

### Quality
- [ ] Responsive at mobile, tablet, and desktop widths.
- [ ] Keyboard navigation and visible focus work.
- [ ] Empty/loading/error/permission states exist.
- [ ] Charts include units/periods and text summaries.
- [ ] Production build passes without TypeScript errors.
- [ ] Tests cover critical forms, role guards, dose actions, safety banners, and access boundaries.

---

## 18. Required handoff from the coding agent

At completion, provide:

1. A brief summary of what was implemented.
2. The final route/page inventory by role.
3. The project folder structure created or modified.
4. Exact install, development, test, and build commands.
5. Required frontend environment variables, with example values only (never real secrets).
6. A list of public Express API endpoints integrated and endpoints still mocked/pending.
7. Any backend contract assumptions or blockers.
8. Test/build results and known limitations.
9. A list of remaining TODOs, clearly separated from completed features.

Do not claim an integration works unless it has been verified against the actual API.

---

# Appendix A — Ready-to-use efficient implementation prompt

Use the following prompt with your AI coding agent after saving this file as `docs/FRONTEND_SPEC.md` in the project repository.

> You are the senior frontend engineer responsible for implementing the RANGER MED-CORE frontend. First inspect the existing repository and read `docs/FRONTEND_SPEC.md` completely. Treat that document as the source of truth for product scope, visual design, routes, roles, privacy, safety, architecture, and acceptance criteria.
>
> **Goal:** Build a complete, polished, responsive React frontend for Ranger, Doctor, and Health Admin roles. The product should feel like a premium futuristic healthcare command center: dark navy surfaces, restrained electric-cyan accents, clean typography, subtle Morphin Grid details, readable data visualizations, and strong accessibility. Do not make it look childish or overly neon.
>
> **Architecture rules:** The browser may call only the Node/Express public API under `/api/v1`. Never call FastAPI `/internal/v1`, OpenAI, PostgreSQL, Prisma, or Redis from the browser. Use `VITE_API_BASE_URL`, one centralized typed Axios client, domain service modules, and the backend's actual OpenAPI/contracts. Never expose secrets. If the API is not available, use clearly separated synthetic mock adapters behind the same interfaces; never silently mix mock and real data.
>
> **Required pages:** authentication; Ranger dashboard; Power Capsule list/create/edit/details; dose tracker/details; health timeline; symptom checker/results; AI Health Assistant; Doctor directory/profile; appointment booking/details; nearby hospitals map/list; Morphin Grid calendar; health insights/analytics; notifications; profile/settings/privacy/consent/Care Grants; Doctor dashboard/appointments/shared Ranger workspace/availability/profile verification; and Health Admin dashboard/user management/Doctor verification/jobs/audit. Implement role-aware protected routes and navigation.
>
> **Build discipline:** Do not attempt to dump the entire app into one component or generate every page as disconnected mockups. Work in phases: (1) inspect repo and report existing stack, (2) foundation/design tokens/app shell/routing/API client/shared UI, (3) authentication and Ranger core, (4) symptoms/assistant/insights, (5) Doctor and Care Grant workflows, (6) hospitals/calendar/Admin, (7) responsive/accessibility/tests/polish. Implement one coherent phase at a time, but continue through all phases unless blocked by a real dependency. Keep the app runnable after each phase.
>
> **Quality bar:** Every route must have a complete page, not a placeholder. Every visible button, filter, tab, form, dialog, chart, and navigation item must work or be explicitly marked unavailable because the backend contract is missing. Include loading, empty, error, permission-denied, and service-unavailable states. Use realistic synthetic data only in mock mode. Handle timezone conversions using the Ranger's saved IANA timezone. Keep `TAKEN`, `MISSED`, `SKIPPED`, and `SCHEDULED` distinct. Do not count future or unresolved doses as missed.
>
> **Safety and privacy:** Never render an AI answer as a diagnosis or prescription. Do not suggest medicine/dose changes. Preserve emergency/urgent triage guidance returned by the API; do not downgrade urgency or invent medical facts. Label symptom trends as self-reported and predictions as advisory/model-or-baseline output. A Wellness Score is a product indicator, not a clinical score. Doctors can access only active CareGrant scopes; Health Admin must not see private clinical records. Clear sensitive caches on logout and access revocation.
>
> **Before finishing:** Run the production build, TypeScript checks, and available tests. Fix all errors you can reproduce. Verify the critical Ranger, Doctor, and Admin routes and responsive layouts. Search the frontend code to confirm there are no `/internal/v1` calls, secrets, direct database access, fake links, or inert primary buttons. Then provide the handoff requested in Section 18 of the spec, including what is implemented, what is integrated versus mocked, commands, environment variables, test results, and remaining blockers. Do not claim something works unless you have verified it.

---

## Appendix B — Suggested `.env.example`

```env
# Public Express API base URL only
VITE_API_BASE_URL=http://localhost:4000/api/v1

# Development-only toggle. Keep false in production.
VITE_USE_MOCKS=true

# Optional public map tile/provider configuration if required by the chosen map setup.
# Do not put private provider keys or server secrets here.
VITE_MAP_TILE_URL=
```

The frontend environment must contain only values safe to expose in a browser bundle. All private credentials belong in backend environment configuration.
