STATUS: IN PROGRESS — REAL_AGENT.md and PRODUCT_REDESIGN.md completion is still active
Last updated: 2026-05-19

Current pass notes:
- Sarvam live agent mode is enabled in the local API run, with semantic-layer grounding guardrails.
- Product pages verified in this pass: settings, patients, claims, reports.
- Seed data was reseeded so the demo date is May 22, 2026 and the denied-claim story is source-backed: 4 Delta Dental denials totaling $6,800 at 60-64 days.
- Latest focused gates: `pnpm --filter @denta/web lint`, `pnpm antislop`, `pnpm scan:secrets`, `uv run pytest apps/api/tests/test_reports.py apps/api/tests/test_scheduling.py -q`, `uv run pytest data/seed/tests/test_dentalgen.py -q`, `pnpm --filter @denta/web e2e -- e2e/reports.spec.ts`.
- Voice gates added in this continuation: `uv run pytest apps/api/tests/test_voice.py -q`, `pnpm --filter @denta/web e2e -- e2e/copilot-panel.spec.ts`, `pnpm --filter @denta/web e2e -- e2e/voice.spec.ts`.
- Copilot browser voice now uses the server Sarvam proxies for Saaras STT and Bulbul TTS; provider credentials stay server-side.
- Evidence: `docs/test-evidence/ui-audit/settings-real-surface.png`, `docs/test-evidence/ui-audit/patients-filter-detail.png`, `docs/test-evidence/ui-audit/claims-line-items.png`, `docs/test-evidence/ui-audit/reports-real-tabs.png`.
- Additional evidence: `docs/test-evidence/ui-audit/provider-detail-clean.png`, `docs/test-evidence/ui-audit/inventory-preview-clean.png`, `docs/test-evidence/ui-audit/payroll-preview-clean.png`.

Open before COMPLETE:
- Full 30-scenario agent browser verification.
- Full 152-test QA sweep.
- Full Sarvam STT/TTS browser voice verification.
- Live microphone-to-Sarvam smoke test with real spoken input.
- `make eval` and `make demo`.

---

STATUS: COMPLETE — all 12 goals green at 55124fb

---

V2 GOAL 1 — Design before code : DONE @ 99b858c
- code: AGENTS.md; docs/PLAN.md; docs/storyboards/; docs/rubric.md; docs/features/v2-practice-agent-plan.md; packages/tokens/; tools/antislop/spec.md
- tests: packages/tokens TypeScript check; full existing v1 unit/e2e/eval/build gates
- pnpm test: 5 workspace suites passed
- uv run pytest: 81 passed
- pnpm e2e: 23 passed
- pnpm build: green, 31 app routes generated
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-1/look-test.json
- notes: Established the v2 mission contract, storyboards, design tokens, look-test rubric, antislop specification, and explicit feature plan for claims, scheduling, voice, inventory, payroll, reports, and chat-with-data.

STATUS: V2 GOAL 2 IN PROGRESS

---

V2 GOAL 3 — Auth + RBAC + tenant skeleton : DONE @ 1e0e940
- code: apps/api/src/denta_api/{deps.py,rbac.py,casbin_model.conf,casbin_policy.csv}; apps/web/{auth.ts,next-auth.d.ts,app/api,app/login}; apps/web/app/{globals.css,layout.tsx}
- tests: apps/api/tests/test_auth.py; apps/web/tests/auth-contract.test.ts; apps/web/e2e/auth.spec.ts; Browser MCP login look-test
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 83 passed
- pnpm e2e: 23 passed after restarting a stale dev server and clearing generated .next output
- pnpm build: green, 31 app routes generated
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-3/
- notes: Kept the tested FastAPI auth skeleton, added Auth.js v5 credential sessions with tenant/role/access-token binding, moved Casbin policy to checked-in files with exact action matching, rejected tenant-claim drift, and recorded the 55124fb survival audit. Blocking follow-up for Goal 8: replace the old v1 deterministic agent router with the v2 LangGraph supervisor and Pydantic AI subagents before agent acceptance.

STATUS: V2 GOAL 4 IN PROGRESS

---

V2 GOAL 2 — Storybook wireframes : DONE @ 9666560
- code: apps/web/.storybook/; apps/web/stories/; apps/web/tests/storybook-wireframes.test.ts; scripts/{audit.sh,antislop.ts}
- tests: Storybook 8 React/Vite build; Playwright MCP visual checks for Sara, Marcus, and Priya; full existing v1 unit/e2e/eval/build gates
- pnpm test: 5 workspace suites passed; apps/web 4 tests passed
- uv run pytest: 81 passed
- pnpm e2e: 23 passed
- pnpm build: green, 31 app routes generated
- pnpm --filter @denta/web build-storybook: green
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-2/
- notes: Rendered all canonical B1/B2/B3 screens in Storybook using v2 tokens and bracketed markers only; Playwright MCP verified screen markers, no horizontal overflow, and caught/fixed the Priya layout overlap before completion.

STATUS: V2 GOAL 3 IN PROGRESS

---

V2 REBUILD STARTED @ 3f90230
STATUS: V2 GOAL 1 IN PROGRESS
Last compaction: 2026-05-18
Last commit: 3f90230
Data gaps: QBO sandbox, Gusto demo, Sarvam, and LiveKit credentials must be supplied for live-write verification; Open Dental public test credentials are documented in MISSION.md.
Open blockers: none for Goal 1 design contract.

Goal 1 working notes:
- Re-grounded from MISSION.md, AGENTS.md, docs/PLAN.md, docs/STATUS.md, docs/ADR, and last 30 commits.
- v1 is complete at 55124fb/3f90230, but v2 replaces the contract with 13 goals and real integrations.
- Goal 1 target is design-before-code only: storyboards, v2 tokens, look-test rubric, and antislop spec.
- User reiterated required feature scope: automatic claims, chat with data, automated scheduling, inventory, outbound/inbound phone agents, payroll, and accounting-ready reports. Added `docs/features/v2-practice-agent-plan.md` as the durable feature map.
Last compaction: 2026-05-17
Last commit: 55124fb
Data gaps: (none)
Open blockers: (none)

---

GOAL 1 — Scaffold + AGENTS.md + CI  : DONE @ b76e60c
- code: denta/{AGENTS.md,Makefile,docker-compose.yml,apps,packages,data,scripts,infra,.github}
- tests: apps/web/e2e/scaffold.spec.ts; apps/web/tests/smoke.test.ts; apps/api/tests/test_health.py; packages/*/tests
- pnpm test: 4 passed
- uv run pytest: 2 passed
- pnpm e2e: 1 passed
- make up/down: green (Postgres, Redis, MinIO, Langfuse running; then clean down)
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-1/home.png
- notes: Scaffolded pnpm+uv monorepo, CI, compose, audit, and browser smoke evidence.

---

GOAL 2 — Auth + RBAC + multi-tenant skeleton  : DONE @ 8ec5505
- code: apps/api/src/denta_api/{models.py,routes,security.py,rbac.py,database.py}; apps/api/migrations/versions/0001_goal_2_baseline.py; apps/web/app/login/page.tsx
- tests: apps/api/tests/test_auth.py; apps/web/e2e/auth.spec.ts
- pnpm test: 4 passed
- uv run pytest: 15 passed
- pnpm e2e: 2 passed
- alembic: baseline upgrade green against a fresh SQLite database
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-2/login.png
- notes: Added Argon2id login, JWT refresh cookie, Casbin role checks, tenant-scoped claim authorization, and a login route.

---

GOAL 3 — Deterministic seeded dental dataset  : BLOCKED @ 50f7e59
- code: no seed rows written
- tests: `wc -l data/cdt-2026.csv` shows header-only source
- pnpm test: not rerun for blocked data gap
- uv run pytest: not rerun for blocked data gap
- pnpm e2e: not rerun for blocked data gap
- scripts/audit.sh: last green in Goal 2 loop
- pnpm antislop: last green in Goal 2 loop
- pnpm scan:secrets: last green in Goal 2 loop
- evidence: docs/ADR/0002-cdt-2026-data-gap.md
- notes: Official/public sources confirm CDT descriptors are licensed; I did not fabricate code descriptors or copy prior demo data.

---

GOAL 6 — Marketing site  : DONE @ 1ff4230
- code: apps/web/app/{page.tsx,marketing-content.ts,marketing-components.tsx,products/[slug],pricing,about,team,careers,blog,legal,style}; apps/web/e2e/marketing.spec.ts
- tests: apps/web/e2e/marketing.spec.ts
- pnpm test: 4 passed
- uv run pytest: 15 passed
- pnpm e2e: 16 passed
- pnpm build: green, 23 static pages generated
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-6/home.png
- notes: Added marketing, product, pricing, team, careers, blog, legal, and style routes with crawler checks for links, copy, and forbidden classes.

---

GOAL 3 — Deterministic seeded dental dataset  : DONE @ c33dd7f
- code: data/cdt-2026.csv; data/seed/{dentalgen.py,__main__.py,tests}; apps/api/src/denta_api/models.py; docs/ADR/cdt-data-source.md
- tests: data/seed/tests/test_dentalgen.py; apps/api/tests/test_auth.py; apps/web/e2e/{auth,marketing,scaffold}.spec.ts
- pnpm test: 4 passed
- uv run pytest: 17 passed
- pnpm e2e: 16 passed
- make seed: green; seed 42 wrote 2 tenants, 14 providers, 3,500 patients, 16,000 appointments, 19,153 procedures, 1,000 claims, 12,000 notes
- alembic: baseline upgrade green against a fresh SQLite database
- pnpm build: green, 23 static pages generated
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green scaffold, 13 suites registered
- evidence: docs/test-evidence/goal-3/seed-summary.json
- notes: Replaced the header-only CDT file with an operator-approved 100-code public-reference subset, documented the licensing path, and added byte-identical dump invariants.

---

GOAL 4 — KPI service  : DONE @ d9d6c43
- code: apps/api/src/denta_api/routes/kpis.py; apps/api/src/denta_api/schemas.py; apps/api/tests/test_kpis.py; data/seed/dentalgen.py
- tests: apps/api/tests/test_kpis.py plus full API, seed, agent-contract, and web smoke suites
- pnpm test: 4 passed
- uv run pytest: 21 passed
- pnpm e2e: 16 passed
- make seed: green; seed 42 dump sha256 90b8c23bdd92642138434a28a53786197f2ad612bc8e7030a661b8eca7a44e7e
- pnpm build: green, 23 static pages generated
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green scaffold, 13 suites registered
- evidence: docs/test-evidence/goal-4/kpi-summary.json
- notes: Added authenticated `/api/kpis/summary` and `/api/kpis/{name}` with SQL-backed KPI calculations and golden tests against the deterministic seed.

---

GOAL 5 — Dashboard UI (design system v1)  : DONE @ 66f867c
- code: apps/web/app/dashboard; apps/web/app/api/kpis; apps/web/app/globals.css; apps/api/src/denta_api/routes/kpis.py; apps/api/src/denta_api/schemas.py
- tests: apps/web/e2e/dashboard.spec.ts plus full auth, marketing, scaffold, API, seed, and agent-contract suites
- pnpm test: 4 passed
- uv run pytest: 21 passed
- pnpm e2e: 20 passed
- pnpm build: green, 26 static pages/generated routes
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green scaffold, 13 suites registered
- evidence: docs/test-evidence/goal-5/
- notes: Added TanStack Query dashboard, API-backed KPI/providercard data, Recharts production split, AR sorting, responsive screenshots, and loading/empty/error states.

---

GOAL 7 — Agent runtime v1 (text chat, read-only)  : DONE @ 32bee8c
- code: packages/agent/src/denta_agent/{runtime.py,tools.py,checkpointing.py}; apps/api/src/denta_api/routes/agent.py; apps/web/app/chat; apps/web/app/api/agent/stream
- tests: packages/agent/tests/test_runtime.py; apps/api/tests/test_agent.py; apps/web/e2e/chat.spec.ts plus full existing suites
- pnpm test: 4 passed
- uv run pytest: 27 passed
- pnpm e2e: 21 passed
- pnpm build: green, 28 static pages/generated routes
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green scaffold, 13 suites registered
- evidence: docs/test-evidence/goal-7/
- notes: Added SQL-grounded LangGraph read path, typed Pydantic AI tool contract, AsyncPostgresSaver boundary, SSE stream events, chat UI tool cards, and citation row inspection.

---

GOAL 8 — Text-to-SQL hardening + semantic layer  : DONE @ 8a59406
- code: packages/agent/{semantic_layer.yaml,src/denta_agent/validator.py}; apps/api/migrations/versions/0002_goal_8_agent_read_role.py; apps/api/src/denta_api/{database.py,settings.py,routes/agent.py}
- tests: packages/agent/tests/test_sql_validator.py plus full API, seed, agent runtime, and web suites
- pnpm test: 4 passed
- uv run pytest: 72 passed
- pnpm e2e: 21 passed
- alembic: upgrade head green against SQLite; Postgres migration creates `agent_read` and grants SELECT on semantic-layer tables
- pnpm build: green, 28 static pages/generated routes
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green scaffold, 13 suites registered
- evidence: packages/agent/tests/test_sql_validator.py
- notes: Added SQLGlot AST validation, semantic table allow-list, tenant-scope enforcement, join-bomb checks, unsafe-function rejection, and separate agent-read DB dependency.

---

GOAL 9 — Write tools + LangGraph HITL interrupts  : DONE @ a1cb250
- code: packages/agent/src/denta_agent/write_tools.py; apps/api/src/denta_api/routes/agent.py; apps/api/src/denta_api/rbac.py; apps/web/app/chat
- tests: apps/api/tests/test_agent.py; packages/agent/tests/test_write_tools.py; apps/web/e2e/chat.spec.ts
- pnpm test: 4 passed
- uv run pytest: 78 passed
- pnpm e2e: 22 passed
- alembic: upgrade head green against SQLite
- pnpm build: green, 29 static/dynamic routes generated
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green scaffold, 13 suites registered
- evidence: docs/test-evidence/goal-9/
- notes: Added typed write-tool contracts, LangGraph interrupt pause, approval resume with audit logging, Casbin resume enforcement, and chat ApprovalDiff controls.

---

GOAL 10 — Voice agent (browser ↔ Sarvam Saaras + Bulbul)  : DONE @ 2bc6e7c
- code: apps/api/src/denta_api/routes/voice.py; apps/web/app/voice; apps/web/public/audio/denta-voice-worklet.js; packages/voice/src/index.ts
- tests: apps/api/tests/test_voice.py; packages/voice/src/smoke.test.ts; apps/web/e2e/voice.spec.ts
- pnpm test: 5 passed
- uv run pytest: 81 passed
- pnpm e2e: 23 passed
- alembic: upgrade head green against SQLite
- pnpm build: green, 30 static/dynamic routes generated
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green scaffold, 13 suites registered
- evidence: docs/test-evidence/goal-10/
- notes: Added Sarvam-only STT/TTS WebSocket proxies, browser PCM worklet, VAD meter, voice route, first-audio and barge-in checks, reconnect banner, and Goal 10 ADR.

---

GOAL 11 — Agent stress-test & eval harness  : DONE @ b934409
- code: scripts/stress_agent.py; packages/eval/suites; docs/test-evidence/goal-11/eval-results.json
- tests: make eval; full unit and browser suites
- pnpm test: 5 passed
- uv run pytest: 81 passed
- pnpm e2e: 23 passed
- alembic: upgrade head green against SQLite
- pnpm build: green, 30 static/dynamic routes generated
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- make eval: green, 13 suites passed
- evidence: docs/test-evidence/goal-11/eval-results.json
- notes: Replaced suite registration with a seeded mechanical harness for correctness, grounding, HITL, injection, streaming, tool-call, voice-latency, and thinking probes.

---

GOAL 12 — Observability, deploy, demo polish  : DONE @ 55124fb
- code: docker-compose.yml; infra/{otel-collector.yaml,prometheus.yml,grafana}; scripts/{demo.py,deploy.sh,final_check.sh}; docs/demo.md; README.md
- tests: scripts/final_check.sh; scripts/demo.py; scripts/deploy.sh --dry-run; docker compose config
- pnpm test: 5 passed
- uv run pytest: 81 passed
- pnpm e2e: 23 passed
- make up + seed: green; Postgres, Redis, MinIO, Langfuse, OTel Collector, Prometheus, and Grafana running
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- pnpm build: green, 30 static/dynamic routes generated
- make eval: green, 13 suites passed
- make demo: green; scripted KPI, five chat questions, HITL approval, and voice transcript path completed
- evidence: docs/test-evidence/goal-12/demo-run.json
- notes: Added provisioned observability, one-command deploy dry-run, and a deterministic 90-second demo runner.

STATUS: COMPLETE — all 12 goals green at 55124fb

---

V2 GOAL 1 — Design before code : DONE @ 99b858c
- code: AGENTS.md; docs/PLAN.md; docs/storyboards/; docs/rubric.md; docs/features/v2-practice-agent-plan.md; packages/tokens/; tools/antislop/spec.md
- tests: packages/tokens TypeScript check; full existing v1 unit/e2e/eval/build gates
- pnpm test: 5 workspace suites passed
- uv run pytest: 81 passed
- pnpm e2e: 23 passed
- pnpm build: green, 31 app routes generated
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-1/look-test.json
- notes: Established the v2 mission contract, storyboards, design tokens, look-test rubric, antislop specification, and explicit feature plan for claims, scheduling, voice, inventory, payroll, reports, and chat-with-data.

STATUS: V2 GOAL 2 IN PROGRESS

---

V2 GOAL 3 — Auth + RBAC + tenant skeleton : DONE @ 1e0e940
- code: apps/api/src/denta_api/{deps.py,rbac.py,casbin_model.conf,casbin_policy.csv}; apps/web/{auth.ts,next-auth.d.ts,app/api,app/login}; apps/web/app/{globals.css,layout.tsx}
- tests: apps/api/tests/test_auth.py; apps/web/tests/auth-contract.test.ts; apps/web/e2e/auth.spec.ts; Browser MCP login look-test
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 83 passed
- pnpm e2e: 23 passed after restarting a stale dev server and clearing generated .next output
- pnpm build: green, 31 app routes generated
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-3/
- notes: Kept the tested FastAPI auth skeleton, added Auth.js v5 credential sessions with tenant/role/access-token binding, moved Casbin policy to checked-in files with exact action matching, rejected tenant-claim drift, and recorded the 55124fb survival audit. Blocking follow-up for Goal 8: replace the old v1 deterministic agent router with the v2 LangGraph supervisor and Pydantic AI subagents before agent acceptance.

STATUS: V2 GOAL 4 IN PROGRESS

---

V2 GOAL 4 — Open Dental client + cache : DONE @ 19d4040
- code: packages/opendental_client/; apps/api/src/denta_api/{routes/opendental.py,services/od_cache.py,models.py,schemas.py,settings.py}; apps/api/migrations/versions/0003_goal_4_open_dental_cache.py
- tests: packages/opendental_client/tests/test_client.py; apps/api/tests/test_opendental_cache.py
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 88 passed
- pnpm e2e: 23 passed
- pnpm build: green, 31 app routes generated
- uv run alembic upgrade head: green, ran 0003_goal_4
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-4/cache-contract.json
- notes: Added a typed ODFHIR Open Dental client, server-side credential settings, appointment cache tables, warm-cache appointment route, webhook invalidation, throttle-aware pagination tests, and an ADR citing the current Open Dental docs. No user-facing UI changed; the latest login screenshot was re-inspected for the look-test baseline.

STATUS: V2 GOAL 5 IN PROGRESS

---

V2 GOAL 5 — QuickBooks Sandbox client : BLOCKED @ b738a4c
- code: packages/qbo_client/; apps/api/src/denta_api/{services/qbo.py,models.py,settings.py}; apps/api/migrations/versions/0004_goal_5_qbo_posts.py
- tests: packages/qbo_client/tests/test_qbo_client.py; apps/api/tests/test_qbo_service.py
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 92 passed
- pnpm e2e: 23 passed
- pnpm build: green, 31 app routes generated
- uv run alembic upgrade head: green, ran 0004_goal_5
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-5/qbo-contract.json
- notes: Implemented real QuickBooks OAuth, minorversion 75 Accounting API calls, dental daysheet JE mapping, and idempotent `requestid` posting ledger. Live sandbox acceptance is blocked because `.env` is missing QBO_CLIENT_ID, QBO_CLIENT_SECRET, QBO_REFRESH_TOKEN, and QBO_REALM_ID; I did not fabricate a QBO write.

STATUS: V2 GOAL 6 IN PROGRESS

---

V2 GOAL 6 — Gusto demo client or preview : DONE @ 5805bbb
- code: packages/gusto_client/; apps/api/src/denta_api/{routes/payroll.py,services/gusto_preview.py,schemas.py,settings.py}; apps/web/app/payroll; apps/web/e2e/payroll.spec.ts; scripts/{stress_agent.py,demo.py}
- tests: packages/gusto_client/tests/test_gusto_client.py; apps/api/tests/test_payroll_preview.py; apps/web/e2e/payroll.spec.ts
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 94 passed
- pnpm e2e: 24 passed
- pnpm build: green, 32 app routes generated
- uv run alembic upgrade head: green
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-6/
- notes: Added a typed Gusto demo client, server-side payroll preview API, and `/payroll` gate screen. Local Gusto demo credentials are absent, so the screen renders the canonical honest payroll dialog and keeps payroll posting disabled; live demo reads turn on when `GUSTO_COMPANY_UUID` and `GUSTO_ACCESS_TOKEN` are configured.

STATUS: V2 GOAL 7 IN PROGRESS

---

V2 GOAL 7 — Marketing site + Huddle View + Ops Cockpit : DONE @ bd5bf00
- code: apps/api/src/denta_api/{routes/surfaces.py,services/surfaces.py,schemas.py}; apps/web/app/{huddle,ops,api/surfaces,api/payroll,page.tsx,payroll}; apps/web/e2e/surfaces.spec.ts
- tests: apps/api/tests/test_surfaces.py; apps/web/e2e/surfaces.spec.ts; apps/web/e2e/marketing.spec.ts
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 95 passed
- pnpm e2e: 26 passed
- pnpm build: green, 36 app routes generated
- uv run alembic upgrade head: green
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-7/
- notes: Added Open Dental sourced Huddle View, Ops Cockpit composing KPI and payroll preview APIs, dynamic payroll preview fetch, source refs in the DOM, and two marketing surface teasers. The UI renders connection states when live credentials are absent instead of authored practice numbers.

STATUS: V2 GOAL 8 IN PROGRESS

---

V2 GOAL 8 — Agent v2 supervisor + InfoAgent : DONE @ 66505ad
- code: packages/agent/src/denta_agent/{runtime.py,write_tools.py}; apps/api/src/denta_api/{routes/agent.py,settings.py}; apps/web/app/{chat,api/agent/actions/start}; apps/web/auth.ts
- tests: packages/agent/tests/test_runtime.py; apps/api/tests/test_agent.py; scripts/stress_agent.py; apps/web/e2e/chat.spec.ts; live Playwright browser run against seeded FastAPI + Next
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 97 passed
- pnpm e2e: 26 passed
- pnpm build: green, 36 app routes generated
- uv run alembic upgrade head: green
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-8/
- notes: Replaced the old read router with a LangGraph supervisor and Pydantic AI InfoAgent, removed browser/server regex intent routing, added typed write-intent tool calls before HITL, and verified the Marcus collection-rate question with claim citations in a real browser trace.

STATUS: V2 GOAL 9 IN PROGRESS

---

V2 GOAL 9 — SchedulingAgent + automated scheduling : DONE @ 6cb24a1
- code: packages/agent/src/denta_agent/scheduling.py; apps/api/src/denta_api/routes/scheduling.py; apps/api/src/denta_api/routes/agent.py; apps/web/app/huddle; apps/web/app/api/scheduling
- tests: apps/api/tests/test_scheduling.py; apps/web/e2e/scheduling.spec.ts; live Huddle browser trace plus SQLite idempotency proof
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 98 passed
- pnpm e2e: 27 passed
- pnpm build: green, 37 app routes generated
- uv run alembic upgrade head: green from apps/api
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-9/
- notes: Added typed SchedulingAgent tools for slot finding, recall scoring, and appointment proposal; Huddle HITL approval writes through the shared interrupt resume path, audit log, Casbin appointments:book policy, and idempotency key replay protection.

STATUS: V2 GOAL 10 IN PROGRESS

---

V2 GOAL 10 — ReportingAgent + accounting-ready reports : BLOCKED @ 81d854a
- code: packages/agent/src/denta_agent/reporting.py; apps/api/src/denta_api/routes/reports.py; apps/api/src/denta_api/routes/agent.py; apps/web/app/reports; apps/web/app/api/reports; apps/api/src/denta_api/casbin_policy.csv
- tests: packages/agent/tests/test_reporting.py; apps/api/tests/test_reports.py; apps/web/e2e/reports.spec.ts; live Browser run on `/reports`
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 102 passed
- pnpm e2e: 28 passed
- pnpm build: green, 40 app routes generated
- uv run alembic upgrade head: green from apps/api
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-10/live-reports-qbo-gate.png; docs/test-evidence/v2-goal-10/live-db-qbo-gate.json; docs/test-evidence/v2-goal-10/look-test.json
- notes: ReportingAgent now builds a 10-entry balanced month-close packet from ledger rows, pauses through FinancialPost HITL, and refuses QBO posting before any `qbo_journal_entry_posts` row when QBO sandbox credentials are absent. Live QBO posting acceptance remains blocked until QBO_CLIENT_ID, QBO_CLIENT_SECRET, QBO_REFRESH_TOKEN, and QBO_REALM_ID are configured.

STATUS: V2 GOAL 11 IN PROGRESS

---

V2 GOAL 11 — VoiceAgent + WebRTC outbound : DONE @ 68d5d37
- code: packages/agent/src/denta_agent/voice.py; apps/api/src/denta_api/routes/voice.py; apps/api/migrations/versions/0005_goal_11_voice_calls.py; apps/web/app/voice; apps/web/app/api/voice
- tests: packages/agent/tests/test_voice_agent.py; apps/api/tests/test_voice.py; apps/web/e2e/voice.spec.ts; live browser proof on `/voice`
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 104 passed
- pnpm e2e: 28 passed
- pnpm build: green, 41 app routes generated
- uv run alembic upgrade head: green from apps/api
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-11/
- notes: Added typed VoiceAgent tools, persistent voice call/transcript tables, takeover audit, date-change rollback with no `schedule_book` before hand-back, VoiceConfirm HITL, idempotent appointment booking, and dark Ops-style look-test evidence.

STATUS: V2 GOAL 12 IN PROGRESS

---

V2 GOAL 12 — PreviewAgent + three honest screens : DONE @ 08f4bbc
- code: packages/agent/src/denta_agent/preview.py; apps/api/src/denta_api/routes/preview.py; apps/web/app/{PreviewSurface.tsx,inventory,inbound,payroll}; scripts/antislop.ts
- tests: packages/agent/tests/test_preview_agent.py; apps/api/tests/test_preview.py; apps/web/e2e/preview.spec.ts; live Playwright screenshots on `/inventory`, `/inbound`, and `/payroll`
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 110 passed
- pnpm e2e: 31 passed
- pnpm build: green, 43 app routes generated
- uv run alembic upgrade head: green from apps/api
- make eval: green, 13 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-12/
- notes: Added typed PreviewAgent tools for inventory, inbound voice, and payroll, exposed a tenant-scoped preview API, shipped three dark Ops-style honest screens, and extended the antislop gate to require the honest-preview language.

STATUS: V2 GOAL 13 IN PROGRESS

---

V2 GOAL 13 — Eval harness, observability, deploy, demo film : DONE @ 80dbb15
- code: apps/api/src/denta_api/{observability.py,main.py,models.py,routes}; apps/api/migrations/versions/0006_goal_13_observability_audit.py; scripts/{demo.py,stress_agent.py,probe_demo.py,validate_audit_schema.py,final_check.sh}; packages/eval/suites/semantic_50.yaml; docs/demo.md
- tests: scripts/demo.py; scripts/probe_demo.py; scripts/validate_audit_schema.py; scripts/deploy.sh --dry-run; packages/eval semantic_50 suite; Playwright preview look-test screenshots
- pnpm test: 5 workspace suites passed; apps/web 6 tests passed
- uv run pytest: 110 passed
- pnpm e2e: 31 passed
- pnpm build: green, 43 app routes generated
- uv run alembic upgrade head: green from apps/api
- make eval: green, 14 suites passed including semantic_50 score 50/50
- make demo: green; dist/demo.mp4 generated at 180.000s and demo-run evidence written
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- audit schema validator: green
- evidence: docs/test-evidence/v2-goal-13/; dist/demo.mp4
- notes: Added Logfire/OTel agent-run events, v2 audit-schema columns, semantic 50-case eval evidence, deploy/final-check validators, and a 3-minute unattended demo film. Final COMPLETE remains blocked by the existing Goal 5 and Goal 10 live QuickBooks sandbox credential requirements: QBO_CLIENT_ID, QBO_CLIENT_SECRET, QBO_REFRESH_TOKEN, and QBO_REALM_ID.

STATUS: V2 LIVE QBO VERIFICATION BLOCKED

---

UX REBUILD GOAL 1 - Wireframes + Design System + Linter : DONE @ 97a1c58
- code: docs/PLAN.md; docs/wireframes/; packages/ui/tokens.css; tools/antislop/; scripts/antislop.ts
- tests: docs/wireframes inventory check; TypeScript check for antislop tooling
- pnpm antislop: green
- pnpm scan:secrets: green
- scripts/audit.sh: green
- evidence: docs/wireframes/
- notes: Restarted the UX rebuild from wireframes before React. The new app-shell, dashboard, schedule, patients, claims, copilot, recall, reports, inventory, payroll, voice, settings, login, and marketing-home wireframes are now the frontend contract. The linter enforces static anti-slop rules now and activates product-page required checks when rebuilt screens opt into `data-denta-product-page`.

STATUS: UX REBUILD GOAL 2 IN PROGRESS

---

UX REBUILD GOAL 2 - App Shell + Design Primitives : DONE @ 2a9d149
- code: packages/ui/src/{Button.tsx,primitives.tsx,primitives.css,index.ts}; apps/web/app/ProductPageShell.tsx; apps/web/app/{dashboard,schedule,patients,claims,recall,reports,inventory,payroll,voice,settings}; apps/web/stories/DesignPrimitives.stories.tsx
- tests: Playwright shell verification at 1440x900 and 390x844; Storybook build; Next build; package type checks; web/unit tests
- pnpm test: packages/ui 1 passed; apps/web 6 passed
- pnpm --filter @denta/ui lint: green
- pnpm --filter @denta/web lint: green
- pnpm --filter @denta/web build: green, 49 routes generated
- pnpm --filter @denta/web build-storybook: green
- pnpm antislop: green
- pnpm scan:secrets: green
- scripts/audit.sh: green
- evidence: docs/test-evidence/goal-2/shell-desktop.png; docs/test-evidence/goal-2/shell-mobile.png
- notes: Added the structural product shell with 200px nav, 360px fixed Copilot, mobile horizontal nav, status bar, Command K collapse, and primitive components for the rebuilt dashboard, tables, HITL, tool cards, citations, skeletons, empty states, command palette, and sheets. Product routes now use the structural shell with source-bound, non-authored content until their goal-specific data implementations land.

STATUS: UX REBUILD GOAL 3 IN PROGRESS

---

UX REBUILD GOAL 3 - Dashboard : DONE @ 7402090
- code: apps/api/src/denta_api/{routes/kpis.py,schemas.py}; apps/web/app/api/kpis/dashboard/route.ts; apps/web/app/dashboard/{DashboardClient.tsx,DashboardClient.module.css,page.tsx}
- tests: docs/test-evidence/goal-3/dashboard-browser-check.json; Playwright production-server screenshots at 1440x900 and 390x844; apps/api/tests/test_kpis.py
- pnpm test: apps/web 6 passed
- uv run pytest: apps/api tests/test_kpis.py 4 passed
- pnpm --filter @denta/web build: green, 50 routes generated
- pnpm antislop: green
- pnpm scan:secrets: green
- scripts/audit.sh: green
- evidence: docs/test-evidence/goal-3/dashboard-desktop.png; docs/test-evidence/goal-3/dashboard-mobile.png
- notes: Rebuilt the dashboard to the wireframe with real KPI summary, provider scorecards, source-backed dashboard context, Recharts production trend, schedule gaps, AR aging, open claims, week pacing, persistent Copilot context, production screenshots, and a three-second visible production gap.

STATUS: UX REBUILD GOAL 4 IN PROGRESS

---

UX REBUILD GOAL 4 - Schedule + Patients + Claims pages : DONE @ c6ffe7a
- code: apps/api/src/denta_api/routes/workbench.py; apps/api/src/denta_api/schemas.py; apps/web/app/clinical-workbench.tsx; apps/web/app/clinical-workbench.module.css; apps/web/app/api/workbench/; apps/web/app/{schedule,patients,claims}/page.tsx; packages/ui/src/primitives.css
- tests: docs/test-evidence/goal-4/workbench-browser-check.json; Playwright production-server screenshots at 1440x900 and 390x844; apps/api/tests/test_kpis.py
- pnpm test: apps/web 6 passed
- uv run pytest: apps/api tests/test_kpis.py 4 passed
- pnpm --filter @denta/ui lint: green
- pnpm --filter @denta/web lint: green
- pnpm --filter @denta/web build: green, 53 routes generated
- pnpm antislop: green
- pnpm scan:secrets: green
- scripts/audit.sh: green
- evidence: docs/test-evidence/goal-4/schedule-desktop.png; docs/test-evidence/goal-4/schedule-mobile.png; docs/test-evidence/goal-4/patients-desktop.png; docs/test-evidence/goal-4/patients-mobile.png; docs/test-evidence/goal-4/claims-desktop.png; docs/test-evidence/goal-4/claims-mobile.png
- notes: Rebuilt Schedule, Patients, and Claims as dense source-backed workbenches with operatory gap clicks, patient search/sort/detail, claims status filtering, batch selection, detail sheets, right-side Copilot context, semantic status dots, and no document-level horizontal overflow on mobile.

STATUS: UX REBUILD GOAL 5 IN PROGRESS

---

UX REBUILD GOAL 5 - Copilot Panel : DONE @ f8a4634
- code: apps/web/app/PracticeCopilot.tsx; apps/web/app/PracticeCopilot.module.css; apps/web/app/ProductPageShell.tsx; apps/web/app/dashboard/DashboardClient.tsx; apps/web/app/clinical-workbench.tsx; apps/web/app/clinical-workbench.module.css; apps/api/src/denta_api/routes/agent.py; apps/api/src/denta_api/routes/workbench.py
- tests: apps/web/e2e/copilot-panel.spec.ts; live Playwright claims workflow; SQLite audit proof for denied claim approval
- pnpm test: apps/web 6 passed
- uv run pytest: apps/api tests/test_agent.py tests/test_kpis.py 10 passed
- pnpm e2e: targeted copilot-panel 1 passed; full suite currently 22 passed / 10 stale-or-future-goal failures from pre-rebuild dashboard assertions and unrepaired reports, voice, inventory, and payroll surfaces
- pnpm --filter @denta/web build: green, 53 routes generated
- pnpm --filter @denta/ui lint: green
- pnpm --filter @denta/web lint: green
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-5/copilot-claims-hitl.png; docs/test-evidence/goal-5/live-copilot-claims-approved.png; docs/test-evidence/goal-5/live-copilot-denied-claim-approved.png; docs/test-evidence/goal-5/live-copilot-claims-mobile.png
- notes: Replaced static shell Copilot placeholders with the persistent right-side agent panel, SSE thread persistence, streamed token handling, tool cards, citation chips that highlight claim rows, HITL approval cards, resume-to-audit flow, voice permission check, page-aware commands, and claim workbench refetch after approval. Live browser proof posted one denied claim through HITL and verified the audit row plus current claim status.

STATUS: UX REBUILD GOAL 6 IN PROGRESS

---

UX REBUILD GOAL 6 - Recall + Scheduling Agent : DONE @ a553eec
- code: apps/web/app/recall/; apps/web/app/api/workbench/recall/route.ts; apps/web/app/PracticeCopilot.tsx; apps/web/app/ProductPageShell.tsx; apps/api/src/denta_api/routes/workbench.py; apps/api/src/denta_api/routes/scheduling.py; apps/api/src/denta_api/schemas.py; packages/agent/src/denta_agent/scheduling.py
- tests: apps/web/e2e/recall-scheduling.spec.ts; apps/api/tests/test_scheduling.py; live Playwright recall workflow; SQLite audit proof for appointment_book idempotency
- pnpm test: apps/web 6 passed
- uv run pytest: apps/api tests/test_scheduling.py tests/test_agent.py tests/test_kpis.py 12 passed
- pnpm e2e: targeted recall-scheduling 1 passed; full suite remains blocked by unrepaired reports, voice, inventory, payroll, and stale dashboard/chat specs noted in Goal 5
- pnpm --filter @denta/web build: green, 54 routes generated
- pnpm --filter @denta/ui lint: green
- pnpm --filter @denta/web lint: green
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-6/recall-scheduling-hitl.png; docs/test-evidence/goal-6/live-recall-scheduling-approved.png; docs/test-evidence/goal-6/live-recall-mobile.png
- notes: Added a source-backed Recall Workbench, scoring factors from recall due date, treatment plan value, insurance, last visit, and recall update timestamps. The Copilot now runs the typed SchedulingAgent proposal path, passes a selected recall ID into `od_recall_score_batch`, renders the appointment_book HITL card, resumes approval, writes the appointment once, and preserves idempotent replays.

STATUS: UX REBUILD GOAL 7 IN PROGRESS

---

UX REBUILD GOAL 7 - Claims Agent + Insurance Posting : DONE @ e1d394e
- code: apps/api/src/denta_api/routes/{agent.py,claims.py}; apps/api/tests/test_agent.py; apps/web/app/PracticeCopilot.tsx; apps/web/app/clinical-workbench.tsx; apps/web/app/api/claims/batch/propose/route.ts; apps/web/e2e/claims-agent.spec.ts
- tests: apps/web/e2e/claims-agent.spec.ts; apps/api/tests/test_agent.py; live Playwright claims workflow; SQLite audit proof for claim_batch_post
- pnpm test: apps/web 6 passed
- uv run pytest: apps/api tests/test_agent.py tests/test_kpis.py 11 passed
- pnpm e2e: targeted claims-agent 1 passed; full suite remains blocked by unrepaired future-goal reports, voice, inventory, payroll, and stale dashboard/chat specs noted in Goal 5
- pnpm --filter @denta/web build: green, 55 routes generated
- pnpm --filter @denta/ui lint: green
- pnpm --filter @denta/web lint: green
- make eval: green, 14 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-7/claims-batch-post-hitl.png; docs/test-evidence/goal-7/live-claims-batch-post-approved.png; docs/test-evidence/goal-7/live-claims-mobile.png
- notes: Added tenant-scoped ClaimsAgent batch proposals for post and appeal flows, clean typed tool traces, HITL interrupts, stable claim-batch idempotency keys, batch executors, audit rows, and right-side Copilot actions from selected claim rows. Live browser proof selected three real tenant claims, rendered claim_batch_post HITL, approved it, wrote one audit row with three claims, submitted all three rows, had zero console/request failures, and mobile document width stayed 390px.

STATUS: UX REBUILD GOAL 8 IN PROGRESS

---

UX REBUILD GOAL 8 - Reports Agent + QuickBooks Integration : DONE @ 0c6d1ff
- code: apps/api/src/denta_api/routes/reports.py; apps/api/tests/test_reports.py; apps/web/app/reports; apps/web/app/api/reports; apps/web/e2e/reports.spec.ts
- tests: apps/web/e2e/reports.spec.ts; apps/api/tests/test_reports.py; live Playwright reports workflow; SQLite QBO credential gate proof
- pnpm test: apps/web 6 passed
- uv run pytest: apps/api tests/test_reports.py tests/test_agent.py tests/test_kpis.py 15 passed
- pnpm e2e: targeted reports 1 passed; full suite remains blocked by unrepaired future-goal voice/inventory/payroll and stale dashboard/chat specs noted in Goal 5
- pnpm --filter @denta/web build: green, 57 routes generated
- pnpm --filter @denta/web lint: green
- pnpm --filter @denta/ui lint: green
- make eval: green, 14 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-8/reports-approval.png; docs/test-evidence/goal-8/live-reports-qbo-gate.png; docs/test-evidence/goal-8/live-reports-mobile.png
- notes: Reports now render source-backed daysheet and month-close totals from ledger rows, open a real PDF packet, create a FinancialPost HITL approval, and block QBO posting honestly when sandbox credentials are absent. Live browser proof had zero console or request failures, kept QBO post rows at 0, left qbo_journalentry_create interrupts pending, and mobile document width stayed 390px.

STATUS: UX REBUILD GOAL 9 IN PROGRESS

---

UX REBUILD GOAL 9 - Voice Agent : DONE @ 78b9bed
- code: apps/web/app/voice/page.tsx; apps/web/e2e/voice.spec.ts; apps/web/app/dashboard/DashboardClient.tsx; apps/web/app/{inventory,payroll}/page.tsx; apps/web/e2e/{chat,copilot-panel,dashboard,preview}.spec.ts
- tests: apps/web/e2e/voice.spec.ts; full apps/web Playwright suite; live Playwright voice context-switch and approval proof; SQLite audit/appointment proof
- pnpm test: apps/web 6 passed
- uv run pytest: apps/api tests/test_voice.py tests/test_agent.py tests/test_kpis.py 15 passed; packages/agent tests/test_voice_agent.py 1 passed
- pnpm e2e: apps/web 34 passed
- pnpm --filter @denta/web build: green, 57 routes generated
- pnpm --filter @denta/web lint: green
- pnpm --filter @denta/ui lint: green
- make eval: green, 14 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-9/voice-outbound.png; docs/test-evidence/goal-9/live-voice-context-switch.png; docs/test-evidence/goal-9/live-voice-approved.png; docs/test-evidence/goal-9/live-voice-mobile.png
- notes: Mounted the real Voice workbench inside the product shell, verified takeover and patient date-change state without a booking tool call, hand-back then created VoiceConfirm HITL, approval wrote the Open Dental cache appointment idempotently, and repaired stale browser specs so the full suite is green.

STATUS: UX REBUILD GOAL 10 IN PROGRESS

---

UX REBUILD GOAL 10 - Marketing Site : DONE @ bfcbec1
- code: apps/web/app/page.tsx; apps/web/app/marketing-home.module.css; apps/web/app/marketing-content.ts; apps/web/public/marketing-dashboard.png
- tests: apps/web/e2e/marketing.spec.ts; full apps/web Playwright suite; production-server screenshot proof at desktop and mobile
- pnpm test: apps/web 6 passed
- uv run pytest: apps/api tests/test_reports.py tests/test_agent.py tests/test_kpis.py 15 passed
- pnpm e2e: apps/web 34 passed
- pnpm --filter @denta/web build: green, 57 routes generated
- pnpm --filter @denta/web lint: green
- pnpm --filter @denta/ui lint: green
- make eval: green, 14 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-10/marketing-desktop.png; docs/test-evidence/goal-10/marketing-mobile.png; docs/test-evidence/goal-10/marketing-desktop.json; docs/test-evidence/goal-10/marketing-mobile.json
- notes: Rebuilt the marketing home to the wireframe with a real captured dashboard screenshot, Open Dental/QuickBooks/Gusto integration strip, agent demo event replay, 2x3 automation matrix, honest preview labels, login CTA, no blocked copy, no console errors, and no mobile overflow. A stale port-3000 server was killed before the final full Playwright run.

STATUS: UX REBUILD GOAL 11 IN PROGRESS

---

UX REBUILD GOAL 11 - Honest Preview Features : DONE @ d3250ca
- code: apps/web/app/inbound/page.tsx; apps/web/app/globals.css; apps/web/e2e/{preview,payroll}.spec.ts
- tests: apps/web/e2e/preview.spec.ts; apps/web/e2e/payroll.spec.ts; full apps/web Playwright suite; root Python suite; full eval harness
- pnpm test: 5 workspace suites passed; apps/web 6 passed
- uv run pytest: 113 passed
- pnpm e2e: apps/web 35 passed
- pnpm --filter @denta/web build: green, 57 routes generated
- pnpm --filter @denta/web lint: green
- pnpm --filter @denta/ui lint: green
- make eval: green, 14 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-11/
- notes: Inventory, Inbound Voice, and Payroll now render as honest preview product surfaces inside the structural shell with persistent Copilot, source-state panels, typed PreviewAgent traces, desktop and mobile screenshot proof, no live inventory count claim, no production inbound telephony claim, and no payroll-posting claim.

STATUS: UX REBUILD GOAL 12 IN PROGRESS

---

UX REBUILD GOAL 12 - Agent Stress Test + Eval : DONE @ 0b9d54a
- code: scripts/stress_agent.py; packages/eval/suites/; packages/eval/src/index.ts
- tests: make eval; root Python suite; full apps/web Playwright suite; web/package unit suites
- pnpm test: 5 workspace suites passed; apps/web 6 passed
- uv run pytest: 113 passed
- pnpm e2e: apps/web 35 passed
- pnpm --filter @denta/web build: green, 57 routes generated
- make eval: green, 14 suites passed
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/goal-11/eval-results.json
- notes: The eval harness covers correctness_30, grounding_probe, counterfactual, multi_hop, typos_and_paraphrase, prompt_injection, tool_appropriateness, hitl_correctness, refusal, streaming_real, tool_calling_real, latency_voice, thinking_probe, and semantic_50. Current scores meet or exceed every threshold.

STATUS: UX REBUILD GOAL 13 IN PROGRESS

---

UX REBUILD GOAL 13 - Observability + Deploy + Demo Film : DONE @ 923cb2e
- code: apps/api/src/denta_api/observability.py; infra/{otel-collector.yaml,prometheus.yml,grafana}; scripts/{demo.py,deploy.sh,final_check.sh,probe_demo.py,validate_audit_schema.py}; docs/demo.md
- tests: scripts/final_check.sh; make demo; scripts/deploy.sh --dry-run; scripts/probe_demo.py; scripts/validate_audit_schema.py; full Python, package, browser, eval, audit, build gates
- pnpm test: 5 workspace suites passed; apps/web 6 passed
- uv run pytest: 113 passed
- pnpm e2e: apps/web 35 passed
- pnpm build: green
- make eval: green, 14 suites passed
- make demo: green; dist/demo.mp4 generated at 180.000s
- scripts/final_check.sh: green
- scripts/audit.sh: green
- pnpm antislop: green
- pnpm scan:secrets: green
- evidence: docs/test-evidence/v2-goal-13/demo-run.json; docs/test-evidence/goal-12/demo-run.json; dist/demo.mp4
- notes: Final gate booted the local stack, reproduced seed 42, verified all tests, regenerated the unattended three-minute demo film, probed the movie duration, validated audit schema, and preserved the honest QBO credential gate instead of claiming a live sandbox post without credentials.

STATUS: COMPLETE - all 13 goals green at 22b2b70
