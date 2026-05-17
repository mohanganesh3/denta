# Denta-Clone Plan

**Goal 1 — Scaffold + AGENTS.md + CI.** Monorepo per §1. `make up` boots Postgres+Redis+MinIO+Langfuse. GitHub Actions runs lint, type, test, audit. **Acceptance**: `make up && make down`; CI green-empty; `scripts/audit.sh` green.

**Goal 2 — Auth + RBAC + multi-tenant skeleton.** Alembic baseline for every Part-B2 table. Argon2id + JWT + refresh in HttpOnly cookie; Casbin model+policy; tenant scope injector; `/api/auth/{login,logout,me,refresh}`. **Acceptance**: 12 pytest cases incl. role denial; Playwright `auth.spec.ts`; hygienist denied `POST /api/claims/{id}/post`.

**Goal 3 — Deterministic seeded dental dataset.** `data/seed/dentalgen.py --seed 42` produces 2 tenants (1 single-loc + 1 four-loc DSO), 14 providers (5 dentists + 9 hygienists), ~3,500 patients, 18 months of appointments/procedures/treatment plans/claims/ledger/recall, ~12k templated SOAP notes. CDT codes only from `data/cdt-2026.csv`. **Acceptance**: invariants pass (collection rate 95–105%, AR aging 0–30:55% / 31–60:22% / 61–90:12% / 90+:11%, denial 4%, hygiene reappointment ~85%); re-run with same seed produces byte-identical dump.

**Goal 4 — KPI service.** `/api/kpis/*` returns every KPI in §6, each as `{value, target, delta_vs_prior_period, last_updated, source_query}`. Aggregations are SQL — no in-memory loops. **Acceptance**: golden tests vs deterministic seed.

**Goal 5 — Dashboard UI (design system v1).** Tokens, primitives, `/dashboard` reading real KPIs via TanStack Query, custom-themed Recharts, provider scorecards, AR aging table with `tabular-nums`. **Acceptance**: Playwright visual regression vs `/docs/ref/dashboard.png`; Lighthouse a11y ≥ 95; `pnpm antislop` green; network-mock test confirms charts empty if API is down (proves no hard-coded data).

**Goal 6 — Marketing site.** 11 pages (§3). Real Kumar-authored copy in Jack's polemical voice for the founder letter. 6 seeded MDX blog posts (Codex writes, no lorem). **Acceptance**: Playwright crawler asserts no broken links, no lorem, no purple/pink gradient class, no emoji in product copy, hero typography matches token rules.

**Goal 7 — Agent runtime v1 (text chat, read-only).** LangGraph StateGraph: `router → planner → retriever → sql_drafter → sql_validator → sql_executor → chart_builder → summarizer` with `AsyncPostgresSaver`. SSE `/api/agent/stream`. Chat panel streams tokens, renders tool-call cards Linear-style, citations chip → opens the cited row in the data viewer. **Acceptance**: 30 deterministic prompts including *"Show me my top-producing hygienist last quarter"*, *"Which claims older than 60 days are unpaid?"*, *"Plot weekly new patients for last 6 months"*. Anti-mock: the planner is forbidden from producing a numerical answer without a corresponding `sql_executor` result; graph events assert this.

**Goal 8 — Text-to-SQL hardening + semantic layer.** `packages/agent/semantic_layer.yaml` defining metrics, dimensions, joins, allowed tables. `sql_validator` uses `sqlglot` to reject writes, multi-statement, untrusted tables, and join-cardinality bombs. A dedicated read-only Postgres role `agent_read` with explicit `GRANT SELECT` only on whitelisted tables; the agent connects as this role. **Acceptance**: 40+ adversarial cases (SQL injection, write attempts, schema-out-of-scope) all rejected.

**Goal 9 — Write tools + LangGraph HITL interrupts.** Pydantic-AI typed write tools: `post_claim`, `mark_claim_appealed`, `reschedule_appointment`, `assign_recall`, `draft_patient_sms` (drafts only — sending requires second-stage approval). Mutation intents route `action_proposer → interrupt_for_approval → executor`. Frontend `ApprovalDiff` card renders before/after JSON diff. Resume via `Command(resume=Approved|Rejected)`. **Acceptance**: start a run, assert pause in `agent_runs.status='interrupted'`, inspect `agent_interrupts` row, resume Approved → audit row written + state mutated; resume Rejected → no mutation; forged Approved from a hygienist role rejected by Casbin.

**Goal 10 — Voice agent (browser ↔ Sarvam Saaras + Bulbul).** `/voice` route, AudioWorklet mic + Silero VAD WASM, server WS `/api/voice/stt-proxy` to Sarvam STT WS, server WS `/api/voice/tts-proxy` to Bulbul v3 WS, browser audio playback queue with barge-in. Filler audio (*"let me check that…"*) while LangGraph runs a tool. Voice and chat share `agent_threads`. **Acceptance**: Playwright + recorded WAV — E2E first-audio ≤ 2.0s in CI; spoken transcript matches chat answer; barge-in cancels playback within 200ms.

**Goal 11 — Agent stress-test & eval harness.** Inspect AI suites per §7. `make eval` must meet thresholds. Failures block the build.

**Goal 12 — Observability, deploy, demo polish.** OpenTelemetry + Langfuse self-hosted; dashboards for token spend, agent run timings, voice TTFB. `docs/demo.md` is a literal 90-second script — Codex must `make demo` end-to-end without manual intervention. One-command deploy script.
