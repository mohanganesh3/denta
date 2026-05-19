# What Is Actually Built - Code Audit Report

Commit: `6109f67 qa: all 152 tests green, 10 dentist review cycles complete`
Date: 2026-05-19
Audit target: current working tree. The repository has uncommitted source changes, so this report describes the files as read from disk, not only the clean HEAD.
Method: every non-build repository file was opened or enumerated; generated folders such as `.git`, `.next`, `node_modules`, `dist`, `test-results`, and `playwright-report` were excluded from source reading.

## Architecture

```text
Browser / Next.js app
  apps/web/app/* pages
  apps/web/app/api/* proxy routes
        |
        | forwards auth cookies / bearer token
        v
FastAPI app
  apps/api/src/denta_api/main.py
  apps/api/src/denta_api/routes/*.py
        |
        | SQLAlchemy session
        v
Postgres or local SQLite
  apps/api/src/denta_api/models.py
  apps/api/migrations/versions/*.py
        |
        +--> packages/agent/src/denta_agent/runtime.py
        |      LangGraph read graph plus Pydantic AI/Sarvam or local FunctionModel fallback
        |
        +--> Open Dental, QuickBooks, Gusto, Sarvam clients when credentials exist
               packages/opendental_client, packages/qbo_client, packages/gusto_client
```

The app is a monorepo with a Next.js 15 web frontend, FastAPI backend, SQLAlchemy models, LangGraph/Pydantic AI agent package, and local Docker services for Postgres, Redis, MinIO, Langfuse, OpenTelemetry, Prometheus, and Grafana (`apps/web/package.json`, `apps/api/pyproject.toml`, `packages/agent/pyproject.toml`, `docker-compose.yml`).

## Database

The ORM defines 35 mapped SQLAlchemy models plus a `user_roles` association table (`apps/api/src/denta_api/models.py`).

- `tenants`: tenant identity, slug, plan, timezone, NPI, and address fields. It owns users, locations, providers, patients, appointments, ledger rows, claims, recall targets, and agent records (`apps/api/src/denta_api/models.py`).
- `roles` and `user_roles`: role names and many-to-many user role assignment (`apps/api/src/denta_api/models.py`).
- `users`: tenant-scoped users with email, Argon2id password hash, role string, active flag, and last-login timestamp (`apps/api/src/denta_api/models.py`).
- `locations`: tenant-scoped practice locations with address and operatory count (`apps/api/src/denta_api/models.py`).
- `providers`: tenant/location providers with type, NPI, and hourly production target in cents (`apps/api/src/denta_api/models.py`).
- `insurance_carriers`, `insurance_plans`, `subscribers`: carrier, plan, and subscriber insurance records (`apps/api/src/denta_api/models.py`).
- `patients`: demographic, contact, insurance, status, and first-visit fields (`apps/api/src/denta_api/models.py`).
- `operatories`: tenant/location operatory names (`apps/api/src/denta_api/models.py`).
- `appointments`: patient, provider, operatory, start/end time, status, confirmation method, and broken-at timestamp (`apps/api/src/denta_api/models.py`).
- `cdt_codes`: CDT code, descriptor, category, default fee in cents, effective year, and source label (`apps/api/src/denta_api/models.py`).
- `procedures`: appointment/provider/CDT rows with tooth, surface, fee in cents, and posted timestamp (`apps/api/src/denta_api/models.py`).
- `treatment_plans` and `treatment_plan_procedures`: presented/accepted treatment plans and planned CDT procedures (`apps/api/src/denta_api/models.py`).
- `ledger_entries`: patient ledger rows with type, amount in cents, reference type/id, and posted timestamp (`apps/api/src/denta_api/models.py`).
- `claims`, `claim_procedures`, `claim_events`: insurance claim header, claim line, and claim timeline/event records (`apps/api/src/denta_api/models.py`).
- `recall_targets`: patient recall due date and status (`apps/api/src/denta_api/models.py`).
- `documents`: patient documents with kind, title, body, and pgvector embedding column (`apps/api/src/denta_api/models.py`).
- `od_patients`, `od_appointments`, `od_procedurelogs`, `od_claims`, `od_claimprocs`, `od_webhook_events`: Open Dental cache and webhook tables (`apps/api/src/denta_api/models.py`, `apps/api/migrations/versions/0003_goal_4_open_dental_cache.py`).
- `qbo_journal_entry_posts`: QuickBooks journal entry post attempts and responses (`apps/api/src/denta_api/models.py`, `apps/api/migrations/versions/0004_goal_5_qbo_posts.py`).
- `voice_calls` and `voice_transcripts`: outbound voice call state and transcript turns (`apps/api/src/denta_api/models.py`, `apps/api/migrations/versions/0005_goal_11_voice_calls.py`).
- `agent_threads`, `agent_runs`, `agent_messages`, `agent_interrupts`: agent conversation, run, message, and approval interruption records (`apps/api/src/denta_api/models.py`).
- `audit_log`: audit rows for source system, action, resource, before/after state, HITL token hash, status, external request/response ids, and timestamps (`apps/api/src/denta_api/models.py`, `apps/api/migrations/versions/0006_goal_13_observability_audit.py`).

Migrations create the baseline metadata, add an `agent_read` Postgres read role, add Open Dental cache tables, add QuickBooks post rows, add voice tables, and add audit columns/indexes (`apps/api/migrations/versions/0001_goal_2_baseline.py`, `apps/api/migrations/versions/0002_goal_8_agent_read_role.py`, `apps/api/migrations/versions/0003_goal_4_open_dental_cache.py`, `apps/api/migrations/versions/0004_goal_5_qbo_posts.py`, `apps/api/migrations/versions/0005_goal_11_voice_calls.py`, `apps/api/migrations/versions/0006_goal_13_observability_audit.py`).

Total: 35 mapped models plus 1 association table.

## Seed Data

The seed generator anchors the demo at `2026-05-22 09:00 UTC`, covers `2024-11-18` through `2026-05-23`, and stores money as cents (`data/seed/dentalgen.py`).

An in-memory seed run with seed 42 produced 2 tenants, 14 providers, 3,500 patients, 41,475 appointments, 49,089 procedures, 1,000 claims, 12,000 notes, and 100 CDT rows (`data/seed/dentalgen.py`).

The seed creates North Park Dental and Sequoia Smiles DSO tenants, multiple roles, five locations, four insurance carriers per tenant, and 3,500 patients split as 1,200 for North Park and 2,300 for Sequoia (`data/seed/dentalgen.py`).

The appointment planner creates up to 21 daily slots across three operatories for the North Park demo and fewer slots for other locations, then samples 42,000 appointment attempts from the slot pool (`data/seed/dentalgen.py`).

Appointment status is deterministic by index: roughly 3 percent same-day cancel, 3 percent no-show, 1 percent cancelled, and the rest completed; procedures are created for completed appointments (`data/seed/dentalgen.py`).

Claims are generated from the first 500 procedures per tenant. The first four open demo claims are denied with display amounts matching claim numbers 4473, 4481, 4489, and 4502 in the workbench API (`data/seed/dentalgen.py`, `apps/api/src/denta_api/routes/workbench.py`).

`data/cdt-2026.csv` has 101 lines including the header, so it is a curated 100-code subset, not a full CDT catalog (`data/cdt-2026.csv`, `data/seed/dentalgen.py`).

Seed realism: the code intentionally creates a dense demo practice day for North Park through `daily_slots`, realistic fee cents through CDT fees and multipliers, AR/ledger rows, recall targets, treatment plans, and prompt-injection note examples; browser-level realism is still [UNVERIFIED] because this audit did not render every page (`data/seed/dentalgen.py`).

## API Endpoints

### Auth

- `POST /api/auth/login`: verifies email/password, returns access/refresh tokens, and updates last login (`apps/api/src/denta_api/routes/auth.py`).
- `POST /api/auth/refresh`: verifies refresh token and returns a new access token (`apps/api/src/denta_api/routes/auth.py`).
- `POST /api/auth/logout`: returns a stateless logout response (`apps/api/src/denta_api/routes/auth.py`).
- `GET /api/auth/me`: returns the authenticated user profile and roles (`apps/api/src/denta_api/routes/auth.py`).

Auth uses Argon2id password hashing and HS256 JWTs with tenant and role claims (`apps/api/src/denta_api/security.py`). API dependencies require a bearer token, active user, and tenant match where applicable (`apps/api/src/denta_api/deps.py`). Casbin policy covers claim, appointment, QuickBooks, recall, communications, and report actions by role (`apps/api/src/denta_api/rbac.py`, `apps/api/src/denta_api/casbin_policy.csv`).

### KPIs

- `GET /api/kpis/summary`: returns production, collections, overhead, case acceptance, patient, schedule, AR, and claim aging cards (`apps/api/src/denta_api/routes/kpis.py`).
- `GET /api/kpis/provider-scorecards`: returns provider production, visits, production per hour, reappointment rate, and split data (`apps/api/src/denta_api/routes/kpis.py`).
- `GET /api/kpis/dashboard`: returns dashboard context, problems, weekly production, AR buckets, open claim buckets, and schedule gaps (`apps/api/src/denta_api/routes/kpis.py`).
- `GET /api/kpis/{name}`: returns one registered metric with citations and rows (`apps/api/src/denta_api/routes/kpis.py`).

The KPI route computes metrics from SQLAlchemy queries over real seed tables, not static JSON (`apps/api/src/denta_api/routes/kpis.py`).

### Workbench

- `GET /api/workbench/schedule`: returns operatories, appointments, patient/provider names, CDT codes, production cents, and computed gaps (`apps/api/src/denta_api/routes/workbench.py`).
- `GET /api/workbench/patients`: returns searchable/filterable patient rows with pagination and detail summary fields (`apps/api/src/denta_api/routes/workbench.py`).
- `GET /api/workbench/recall`: returns scored recall candidates and opportunity totals (`apps/api/src/denta_api/routes/workbench.py`).
- `GET /api/workbench/claims`: returns claims with filters, aging, carrier, provider, line items, and demo display numbers (`apps/api/src/denta_api/routes/workbench.py`).

### Claims

- `POST /api/claims/{claim_id}/post`: blocks direct claim posting and tells the caller to use an agent approval interrupt (`apps/api/src/denta_api/routes/claims.py`).
- `POST /api/claims/batch/propose`: creates a claim batch approval proposal and pending interrupt (`apps/api/src/denta_api/routes/claims.py`).

### Scheduling

- `POST /api/scheduling/propose`: creates an appointment booking approval proposal and pending interrupt (`apps/api/src/denta_api/routes/scheduling.py`).

### Reports

- `GET /api/reports/summary`: returns daysheet, month-close, P&L, provider compensation, AR aging, and recent runs (`apps/api/src/denta_api/routes/reports.py`).
- `POST /api/reports/month-close/propose`: creates a QuickBooks journal entry approval proposal (`apps/api/src/denta_api/routes/reports.py`).
- `GET /api/reports/month-close/pdf`: returns a handcrafted PDF for month close (`apps/api/src/denta_api/routes/reports.py`).
- `GET /api/reports/daysheet/pdf`: returns a handcrafted PDF for daysheet (`apps/api/src/denta_api/routes/reports.py`).

### Preview, Payroll, Surfaces, Open Dental

- `GET /api/preview/{feature}`: returns honest preview data for inventory, inbound voice, or payroll (`apps/api/src/denta_api/routes/preview.py`).
- `GET /api/payroll/preview`: returns Gusto demo data when configured, otherwise an honest local preview fallback (`apps/api/src/denta_api/routes/payroll.py`, `apps/api/src/denta_api/services/gusto_preview.py`).
- `GET /api/surfaces/huddle`: returns huddle surface context from Open Dental cache/client services (`apps/api/src/denta_api/routes/surfaces.py`, `apps/api/src/denta_api/services/surfaces.py`).
- `GET /api/practices/{practice_id}/appointments`: returns cached Open Dental appointments (`apps/api/src/denta_api/routes/opendental.py`, `apps/api/src/denta_api/services/od_cache.py`).
- `POST /api/practices/{practice_id}/opendental/webhook`: records Open Dental webhook events and invalidates relevant cache rows (`apps/api/src/denta_api/routes/opendental.py`, `apps/api/src/denta_api/services/od_cache.py`).

### Agent and Voice

- `POST /api/agent/stream`: returns Server-Sent Events for agent runs (`apps/api/src/denta_api/routes/agent.py`).
- `POST /api/agent/actions/start`: creates a HITL approval proposal for write actions (`apps/api/src/denta_api/routes/agent.py`).
- `POST /api/agent/interrupts/{interrupt_id}/resume`: approves or rejects a pending action, applies approved actions, and writes audit rows (`apps/api/src/denta_api/routes/agent.py`).
- `POST /api/voice/outbound/start`: starts a recall outbound call workflow (`apps/api/src/denta_api/routes/voice.py`).
- `POST /api/voice/outbound/{call_id}/takeover`: marks a call as human-taken-over (`apps/api/src/denta_api/routes/voice.py`).
- `POST /api/voice/outbound/{call_id}/context-switch`: changes call context (`apps/api/src/denta_api/routes/voice.py`).
- `POST /api/voice/outbound/{call_id}/handback`: creates a scheduling approval proposal from a call (`apps/api/src/denta_api/routes/voice.py`).
- `WebSocket /api/voice/stt-proxy`: proxies browser PCM to Sarvam STT when a key exists (`apps/api/src/denta_api/routes/voice.py`).
- `WebSocket /api/voice/tts-proxy`: proxies text to Sarvam TTS when a key exists (`apps/api/src/denta_api/routes/voice.py`).

## Agent - The Truth

### LLM

The read agent configures Sarvam through an OpenAI-compatible provider with base URL from `RuntimeDeps.sarvam_base_url`, defaulting to `https://api.sarvam.ai/v1` (`packages/agent/src/denta_agent/runtime.py`).

The supervisor model is `sarvam-105b` when a key is present, and the info model is `sarvam-30b` when a key is present (`packages/agent/src/denta_agent/runtime.py`).

Without a Sarvam API key, the supervisor falls back to `FunctionModel(local_supervisor_model, model_name="denta-local-supervisor")` and the info agent falls back to `FunctionModel(local_info_model, model_name="denta-local-info-agent")` (`packages/agent/src/denta_agent/runtime.py`).

The local fallback is not only a canned string: it uses fuzzy intent/profile matching, SQL builders, `sqlglot` validation, database execution, citations, and answer formatters; it also contains demo-date and demo-name fallbacks, so it is deterministic and source-backed but still partly demo-shaped (`packages/agent/src/denta_agent/runtime.py`, `packages/agent/src/denta_agent/validator.py`).

### LangGraph Graph

`StateGraph` is used for the read runtime with nodes `supervisor` and `info_agent`, plus edges from START to supervisor and conditional routing from supervisor to info_agent or END (`packages/agent/src/denta_agent/runtime.py`).

The graph compiles without an explicit checkpointer in the runtime path (`packages/agent/src/denta_agent/runtime.py`).

An `AsyncPostgresSaver` helper exists, but the main read runtime does not instantiate it when compiling the graph (`packages/agent/src/denta_agent/checkpointing.py`, `packages/agent/src/denta_agent/runtime.py`).

The repo contains an agent contract file that asserts durable checkpointing and structured routing requirements, but that contract is not the code path that serves `/api/agent/stream` (`packages/agent/src/denta_agent/contracts.py`, `apps/api/src/denta_api/routes/agent.py`).

### Tools

- `metric_compute`: Pydantic AI tool inside the read runtime; executes registered semantic SQL builders and returns rows, citations, and optional chart data (`packages/agent/src/denta_agent/runtime.py`).
- `sql_executor`: standalone read-agent tool that executes read SQL with tenant enforcement; this file exists but is not the runtime used by `/api/agent/stream` (`packages/agent/src/denta_agent/tools.py`, `apps/api/src/denta_api/routes/agent.py`).
- `post_claim`, `mark_claim_appealed`, `reschedule_appointment`, `assign_recall`, `draft_patient_sms`: write-agent proposal tools that prepare HITL payloads rather than writing immediately (`packages/agent/src/denta_agent/write_tools.py`).
- `od_appointment_slots_find`, `od_recall_score_batch`, `od_appointment_create`: scheduling-agent tools that return slot/candidate/proposal data, with local demo values when no live model is used (`packages/agent/src/denta_agent/scheduling.py`).
- `daysheet_generate`, `month_close_build`, `qbo_journalentry_create`: reporting-agent tools that calculate report totals and prepare QuickBooks journal entry proposals (`packages/agent/src/denta_agent/reporting.py`).
- `recall_score_batch`, `call_start`, `call_takeover`, `call_transcript_get`, `schedule_book`: voice-agent tools for recall call queue/transcript/proposal behavior; local mode uses scripted transcript text (`packages/agent/src/denta_agent/voice.py`).
- `preview_explain`, `preview_draft_workflow`: preview-agent tools that explain inventory, inbound voice, and payroll capability boundaries (`packages/agent/src/denta_agent/preview.py`).
- `DentalToolkit` includes database-backed methods for KPI queries, claims, provider scorecards, schedule gaps, recall scoring, patient search, daysheet, morning briefing, AR aging, unposted checks, comparisons, denial-rate comparison, operatory productivity, and recovery estimates; this toolkit is implemented but not the path used by the FastAPI `/api/agent/stream` route (`packages/agent/src/denta_agent/toolkit.py`, `apps/api/src/denta_api/routes/agent.py`).

### Streaming

`/api/agent/stream` is a real SSE endpoint at the HTTP layer, but it calls `execute_agent_run` first and then replays generated event frames with `time.sleep(0.08)` pacing for `on_chat_model_stream` chunks (`apps/api/src/denta_api/routes/agent.py`).

The emitted event types include `thread`, `on_chain_end`, `on_tool_start`, `on_tool_end`, and `on_chat_model_stream` (`apps/api/src/denta_api/routes/agent.py`, `packages/agent/src/denta_agent/runtime.py`).

The endpoint does not stream directly from LangGraph `astream_events` or live Sarvam token events in the code path read for this audit (`apps/api/src/denta_api/routes/agent.py`).

### HITL

`interrupt()` from `langgraph.types` exists in `interrupt_for_approval`, which builds a small approval StateGraph and invokes it when creating an approval proposal (`apps/api/src/denta_api/routes/agent.py`).

The resume endpoint exists at `POST /api/agent/interrupts/{interrupt_id}/resume` and enforces pending status, RBAC action/resource checks, approval/rejection, action application, and audit logging (`apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/rbac.py`).

Frontend HITL cards are rendered by `PracticeCopilot`, which shows details, before/after diffs, Approve, Edit, and Deny controls, then posts to the resume endpoint (`apps/web/app/PracticeCopilot.tsx`).

End-to-end HITL behavior is [UNVERIFIED] in this audit because the request required code reading only, but API tests and Playwright specs cover agent, scheduling, report, and voice approval paths (`apps/api/tests/test_agent.py`, `apps/api/tests/test_scheduling.py`, `apps/api/tests/test_reports.py`, `apps/api/tests/test_voice.py`, `apps/web/e2e/claims-agent.spec.ts`, `apps/web/e2e/scheduling.spec.ts`, `apps/web/e2e/reports.spec.ts`, `apps/web/e2e/voice.spec.ts`).

### What the agent can actually answer from code

The read runtime has SQL builders and answer formatters for production today/period, collection rate, patient count, top provider/hygienist, unpaid or denied claims, schedule gaps, month comparison, daysheet summary, overhead percentage, recall overdue, patient history, Dr. Patel production period, carrier denial comparison, production per hour comparison, operatory productivity, denied recovery estimate, weekly new patients, AR aging, practice summary, inventory preview, payroll preview, today focus, and safety refusal (`packages/agent/src/denta_agent/runtime.py`).

The stress suite exercises prompts for top hygienist, claims older than 60 days, weekly new patients, collection rate, AR aging, practice summary, counterfactuals, multi-hop, prompt injection, HITL, streaming, and tool calling (`scripts/stress_agent.py`, `packages/eval/suites/correctness_30.yaml`, `packages/eval/suites/multi_hop.yaml`, `packages/eval/suites/hitl_correctness.yaml`).

Actual answer quality is [UNVERIFIED] in this audit because the app was not exercised in the browser; the source indicates the routes and builders exist (`packages/agent/src/denta_agent/runtime.py`, `apps/api/src/denta_api/routes/agent.py`).

## Frontend Pages

### `/login`

The login page renders a simple email/password form, posts to `/api/auth/login`, stores `access_token` and `refresh_token` cookies through the Next proxy, and redirects to `/dashboard` on success (`apps/web/app/login/page.tsx`, `apps/web/app/login/LoginClient.tsx`, `apps/web/app/api/auth/login/route.ts`).

### `/dashboard`

The dashboard uses TanStack Query to call `/api/kpis/summary`, `/api/kpis/provider-scorecards`, `/api/kpis/dashboard`, `/api/workbench/claims`, and `/api/workbench/recall` through Next proxies (`apps/web/app/dashboard/DashboardClient.tsx`).

It renders a greeting, money panel, production/collection/gap values, problem list, provider production, schedule gaps, AR/open-claims buckets, a Recharts production trend, and week strip (`apps/web/app/dashboard/DashboardClient.tsx`).

Issue: the page is data-rich and action-oriented, but browser trust is [UNVERIFIED] until rendered against the current seed and auth state (`apps/web/app/dashboard/DashboardClient.tsx`).

### `/schedule`

The schedule view is served by the clinical workbench component, fetches `/api/workbench/schedule`, shows operatories, appointments with procedure/value, computed gaps, date navigation, provider filter, current-time marker, and copilot-triggering actions (`apps/web/app/schedule/page.tsx`, `apps/web/app/clinical-workbench.tsx`).

Issue: the code has a day view and appointment creation command, but no week-grid implementation in the page (`apps/web/app/clinical-workbench.tsx`).

### `/patients`

The patients view fetches `/api/workbench/patients` with search/filter/limit/offset, renders rows, pagination, and a detail sheet with visit history summary, claims count, treatment-plan value, balance, and insurance (`apps/web/app/patients/page.tsx`, `apps/web/app/clinical-workbench.tsx`).

### `/claims`

The claims view fetches `/api/workbench/claims`, reads query parameters such as status and age, renders money-at-risk cards, filters, tabs, selectable rows, line-item detail with CDT codes, and row/batch actions that dispatch copilot commands (`apps/web/app/claims/page.tsx`, `apps/web/app/clinical-workbench.tsx`).

### `/recall`

The recall page calls `/api/workbench/recall`, renders revenue opportunity, scored recall rows, selection controls, and actions to run outbound calls or fill gaps through the copilot (`apps/web/app/recall/page.tsx`, `apps/web/app/recall/RecallClient.tsx`).

### `/reports`

The reports page calls `/api/reports/summary`, renders Daysheet, Month-Close, P&L, AR Aging, and Provider Scorecards tabs, links PDF endpoints, and can propose/resume month-close posting (`apps/web/app/reports/page.tsx`, `apps/web/app/reports/ReportsClient.tsx`, `apps/web/app/api/reports/month-close/resume/route.ts`).

Issue: report PDFs are handcrafted by backend code rather than a branded HTML/PDF rendering pipeline (`apps/api/src/denta_api/routes/reports.py`).

### `/inventory`, `/payroll`, `/inbound`

These pages use the preview surface, call `/api/preview/{feature}`, and explicitly show what is live versus not connected (`apps/web/app/inventory/page.tsx`, `apps/web/app/payroll/page.tsx`, `apps/web/app/inbound/page.tsx`, `apps/web/app/PreviewSurface.tsx`, `apps/api/src/denta_api/routes/preview.py`).

### `/voice`

The voice page calls the outbound voice REST endpoints, displays a recall call queue, live transcript area, controls, and approval state for booking handback (`apps/web/app/voice/page.tsx`, `apps/web/app/voice/VoiceClient.tsx`, `apps/api/src/denta_api/routes/voice.py`).

Issue: the outbound voice page is a REST workflow and scripted/local transcript path when Sarvam is not active; real WebRTC/LiveKit room code was not found (`apps/web/app/voice/VoiceClient.tsx`, `apps/api/src/denta_api/routes/voice.py`).

### `/settings`

The settings page renders practice info, integration status, user list, and security/compliance notes from local static data; it does not fetch or mutate settings through an API (`apps/web/app/settings/page.tsx`).

### `/workspace`, `/huddle`, `/ops`, `/chat`

These route pages redirect to `/dashboard`, although legacy client components still exist in the repo (`apps/web/app/workspace/page.tsx`, `apps/web/app/huddle/page.tsx`, `apps/web/app/ops/page.tsx`, `apps/web/app/chat/page.tsx`, `apps/web/app/workspace/WorkspaceClient.tsx`, `apps/web/app/huddle/HuddleClient.tsx`, `apps/web/app/ops/OpsClient.tsx`, `apps/web/app/chat/ChatClient.tsx`).

### Marketing pages

The home page has the "$80,000 a year" hook, a static `/marketing-dashboard.png` product image, integration strip, leak cards, pricing band, and a text demo strip (`apps/web/app/page.tsx`, `apps/web/app/globals.css`).

Product, pricing, blog, about, team, careers, and legal pages are static marketing routes backed by `marketing-content.ts` (`apps/web/app/products/[slug]/page.tsx`, `apps/web/app/pricing/page.tsx`, `apps/web/app/blog/page.tsx`, `apps/web/app/about/page.tsx`, `apps/web/app/team/page.tsx`, `apps/web/app/careers/page.tsx`, `apps/web/app/legal/privacy/page.tsx`, `apps/web/app/legal/terms/page.tsx`, `apps/web/app/marketing-content.ts`).

Issue: the marketing demo strip is text-based, not a real recorded GIF/video of an agent run (`apps/web/app/page.tsx`).

## Copilot Panel

`ProductPageShell` wraps product pages with left navigation, status pills, top command input, and `PracticeCopilot` on the right (`apps/web/app/ProductPageShell.tsx`, `packages/ui/src/primitives.tsx`).

`PracticeCopilot` sends read messages to `POST /api/agent/stream`, parses SSE lines, appends `on_chat_model_stream` text, shows tool start/end cards, displays citations, and renders HITL approval cards when the backend returns `hitl` data (`apps/web/app/PracticeCopilot.tsx`).

Suggested prompts dispatch through `denta-copilot-command`, fill the input, and auto-send (`apps/web/app/PracticeCopilot.tsx`, `apps/web/app/ProductPageShell.tsx`).

The copilot loads proactive page-context cards from `/api/agent/proactive?currentPath=...` (`apps/web/app/PracticeCopilot.tsx`, `apps/web/app/api/agent/proactive/route.ts`).

Issue: only `thread_id` persists in localStorage; previous conversation messages are not reloaded after refresh even though backend message tables exist (`apps/web/app/PracticeCopilot.tsx`, `apps/api/src/denta_api/models.py`).

Issue: page context is used for proactive suggestions, but the read stream body only sends `message` and `thread_id`, not the current route or page facts (`apps/web/app/PracticeCopilot.tsx`).

Issue: the shell status can label the agent as Sarvam live from frontend state rather than proving a backend key is active (`apps/web/app/ProductPageShell.tsx`, `packages/ui/src/primitives.tsx`, `apps/api/src/denta_api/routes/agent.py`).

## Design System

The UI token CSS defines surface colors, foregrounds, accent `#0d7c66`, positive `#1a7f4c`, warning `#b8860b`, danger `#c03030`, radii, spacing, and typography variables (`packages/ui/tokens.css`).

Fonts are referenced as `"Inter Tight"`, `"Geist Mono"`, and `"Fraunces"` in CSS variables, but no font import or local font loader was found in the app layout or globals file read for this audit (`packages/ui/tokens.css`, `apps/web/app/layout.tsx`, `apps/web/app/globals.css`).

Numbers use tabular/mono styling through `.tabular-nums`, `.numeric`, and `[data-numeric]` selectors (`packages/ui/tokens.css`).

The shell nav is grouped into Core, Billing, Outreach, Pipeline, and System, with inline SVG icons rather than `lucide-react` (`packages/ui/src/primitives.tsx`).

## Voice

Sarvam STT and TTS proxy WebSockets exist. STT uses Sarvam model `saaras:v3` with PCM 16-bit mono input, and TTS uses speaker `sophia` with English India language settings (`apps/api/src/denta_api/routes/voice.py`).

If the Sarvam API key is missing, both voice proxy endpoints send an error and close the WebSocket (`apps/api/src/denta_api/routes/voice.py`).

The copilot mic uses browser `AudioContext`, an AudioWorklet file, and WebSocket STT/TTS proxy calls (`apps/web/app/PracticeCopilot.tsx`, `apps/web/public/audio/denta-voice-worklet.js`).

The voice page itself is not a real WebRTC room; it uses REST endpoints and a local voice-agent workflow for outbound calls (`apps/web/app/voice/VoiceClient.tsx`, `apps/api/src/denta_api/routes/voice.py`, `packages/agent/src/denta_agent/voice.py`).

## Tests and Eval

The repo contains 32 Python test files with 101 test functions, 14 Playwright spec files, and 14 eval suite YAML files (`apps/api/tests`, `packages/agent/tests`, `packages/eval/suites`, `apps/web/e2e`).

`scripts/stress_agent.py` seeds a temporary SQLite database, logs in as `owner@north-park-dental.test` with `Denta-seed-42!`, runs required suites, and writes eval evidence JSON (`scripts/stress_agent.py`).

The eval suites include correctness, grounding, counterfactual, multi-hop, typos/paraphrases, prompt injection, tool appropriateness, HITL, refusal, streaming, tool calling, voice latency, thinking probe, and semantic coverage (`scripts/stress_agent.py`, `packages/eval/src/index.ts`, `packages/eval/suites`).

Test results were not rerun in this audit, so the latest execution status is [UNVERIFIED] from source reading alone.

## Docker Services

`docker-compose.yml` defines Postgres with pgvector on 5432, Redis on 6379, MinIO on 9000/9001, Langfuse on 3001, OpenTelemetry Collector on 4317/4318/8889, Prometheus on 9090, and Grafana on 3002 (`docker-compose.yml`).

`Makefile` provides `up`, `down`, `seed`, `test`, `e2e`, `eval`, `demo`, and `audit` targets (`Makefile`).

## Summary: What Works vs What Does Not

### WORKS from code structure

- Login, JWT issuance, cookie proxying, and authenticated API forwarding exist (`apps/api/src/denta_api/routes/auth.py`, `apps/api/src/denta_api/security.py`, `apps/web/app/api/auth/login/route.ts`, `apps/web/app/api/_auth.ts`).
- Seed-backed KPI, dashboard, schedule, patients, recall, claims, and reports endpoints query real database tables (`apps/api/src/denta_api/routes/kpis.py`, `apps/api/src/denta_api/routes/workbench.py`, `apps/api/src/denta_api/routes/reports.py`).
- Product shell, grouped navigation, right copilot panel, command palette, and preview/status UI exist (`apps/web/app/ProductPageShell.tsx`, `packages/ui/src/primitives.tsx`).
- The copilot can call a real backend SSE endpoint, render tool cards, citations, and HITL approval cards from backend events (`apps/web/app/PracticeCopilot.tsx`, `apps/api/src/denta_api/routes/agent.py`).
- HITL approval/resume and audit logging paths exist for claim, scheduling, report, and voice actions (`apps/api/src/denta_api/routes/agent.py`, `apps/api/src/denta_api/routes/claims.py`, `apps/api/src/denta_api/routes/scheduling.py`, `apps/api/src/denta_api/routes/reports.py`, `apps/api/src/denta_api/routes/voice.py`).
- Sarvam STT/TTS proxy endpoints and copilot browser audio capture exist (`apps/api/src/denta_api/routes/voice.py`, `apps/web/app/PracticeCopilot.tsx`, `apps/web/public/audio/denta-voice-worklet.js`).

### EXISTS BUT INCOMPLETE

- The read agent has a LangGraph graph but no explicit runtime checkpointer, despite a Postgres saver helper existing (`packages/agent/src/denta_agent/runtime.py`, `packages/agent/src/denta_agent/checkpointing.py`).
- The stream endpoint is SSE but replays precomputed output with `time.sleep`, not live `astream_events` token streaming (`apps/api/src/denta_api/routes/agent.py`).
- Conversation history tables exist, but the frontend only persists `thread_id` and does not reload prior messages (`apps/api/src/denta_api/models.py`, `apps/web/app/PracticeCopilot.tsx`).
- `DentalToolkit`, `MultiHopExecutor`, and `ProactiveAgent` classes exist but are not the code path used by `/api/agent/stream` or `/api/agent/proactive` (`packages/agent/src/denta_agent/toolkit.py`, `packages/agent/src/denta_agent/multi_hop.py`, `packages/agent/src/denta_agent/proactive.py`, `apps/api/src/denta_api/routes/agent.py`, `apps/web/app/api/agent/proactive/route.ts`).
- Inventory, payroll, and inbound voice are honest previews, not fully wired operational products (`apps/web/app/PreviewSurface.tsx`, `apps/api/src/denta_api/routes/preview.py`, `apps/api/src/denta_api/services/gusto_preview.py`).
- Marketing pages exist, but the home page uses a static product screenshot and text demo strip, not a recorded working agent demo (`apps/web/app/page.tsx`).

### PLANNED ONLY - NO CODE FOUND

- A real LiveKit/WebRTC room for voice calls was not found; code uses REST outbound workflows and WebSocket STT/TTS proxies (`apps/web/app/voice/VoiceClient.tsx`, `apps/api/src/denta_api/routes/voice.py`).
- Browser-side proof that Sarvam is live is not enforced by the status bar; the backend gates Sarvam use on settings and key presence (`apps/web/app/ProductPageShell.tsx`, `apps/api/src/denta_api/routes/agent.py`).
- Fully connected production Open Dental, QuickBooks, and Gusto write workflows require credentials and external API success; the code has clients/proposals/fallbacks, not proof of live production integrations (`apps/api/src/denta_api/services/od_cache.py`, `apps/api/src/denta_api/services/qbo.py`, `apps/api/src/denta_api/services/gusto_preview.py`).

### BROKEN OR RISKY FROM READING

- The agent contract says durable checkpointing and structured routing are mandatory, but the serving runtime compiles without a checkpointer and does not visibly use LangChain `with_structured_output()` (`packages/agent/src/denta_agent/contracts.py`, `packages/agent/src/denta_agent/runtime.py`).
- The frontend status bar can show Sarvam live based on frontend props rather than a backend health check (`apps/web/app/ProductPageShell.tsx`, `packages/ui/src/primitives.tsx`, `apps/api/src/denta_api/routes/agent.py`).
- The copilot read request omits page context from the backend payload, so page-aware behavior depends on suggestions/proactive cards rather than the actual chat request (`apps/web/app/PracticeCopilot.tsx`).
- The voice page mic control does not itself run the Sarvam STT/TTS copilot flow; outbound voice remains a REST/scripted workflow in the files read (`apps/web/app/voice/VoiceClient.tsx`, `packages/agent/src/denta_agent/voice.py`).

INTEGRITY: Every claim verified against source code.
[UNVERIFIED] marks require running the app to confirm.
No content copied from planning documents.
