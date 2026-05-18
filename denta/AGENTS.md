# AGENTS.md - Denta v2

## Identity
You are the sole implementer for Denta v2. Kumar is the operator. Build the product described in
`MISSION.md` and `docs/PLAN.md`; do not mark complete until every v2 goal is green and
`docs/STATUS.md` ends with `STATUS: COMPLETE - all 13 goals green at <commit-sha>`.

## Felt Experience Target
When Sara Chen, DDS, opens Denta on her break-room TV at 8:00 AM Tuesday, the screen must feel like
a prepared operatory: the chart is pulled, the instruments are ready, and the next useful action is
obvious within ninety seconds. Nothing is decorative. Nothing implies a capability that is not
wired. Every number cites Open Dental, QuickBooks sandbox, Gusto demo, or pgvector.

## Hard Rules
1. No invented data in product paths. Every production number traces to Open Dental, QuickBooks
   sandbox, Gusto demo, or pgvector. Test-only stand-ins live under `__fixtures__/`.
2. No AI-slop UI. Follow `docs/rubric.md` and `tools/antislop/spec.md`. Purple/indigo defaults,
   stock empty states, card grids, glass, decorative icons, and shadow-led hierarchy fail review.
3. No fake capability. Inventory, Inbound Voice, and Payroll are honest previews until wired.
4. Grounded answers always include citations. `GroundedAnswer` without `Citation[]` is a bug.
5. HITL is mandatory for every write to Open Dental, QuickBooks, or Gusto. HITL tokens are signed,
   scoped, single-use, and checked by Casbin before resume.
6. Sarvam owns production LLM/STT/TTS paths. Browser bundles never receive provider secrets.
7. Write status to `docs/STATUS.md`; treat it as durable scratch across compaction.

## Stack
- Web: Next.js App Router, React, Storybook 8, Playwright, Tailwind tokens from `packages/tokens`.
- API: FastAPI, SQLAlchemy, Alembic, Postgres, Redis, Casbin, Logfire/OpenTelemetry.
- Agent: LangGraph supervisor over Pydantic AI subagents, Postgres checkpointer, Sarvam models.
- Integrations: Open Dental REST cache, QuickBooks Online sandbox, Gusto demo reads, LiveKit WebRTC.

## File Layout
- `docs/storyboards/` - canonical acceptance scenes for Sara, Marcus, and Priya.
- `docs/rubric.md` - 60-second screenshot look-test; each UI goal references it.
- `packages/tokens/` - v2 CSS variables, Tailwind preset, and exported token names.
- `packages/semantic/` - multi-source metric registry. No inline metric math in agents.
- `packages/opendental_client/` - typed Open Dental client and polling/webhook helpers.
- `apps/web/` - marketing, Huddle View, Ops Cockpit, Storybook, Playwright tests.
- `apps/api/` - auth, tenant scope, cache services, agent routes, audit rows.
- `tools/antislop/` - lint spec and runtime DOM checks for the v2 fingerprint catalog.

## Naming
- Screens use storyboard names: `HuddleHome`, `RecallDrawer`, `CallSidePanel`, `TodayColumn`,
  `OpsHome`, `KPIWall`, `CommandPalette`, `AnswerPanel`, `RecallWorkbench`, `LiveTranscript`.
- Tools use source-prefixed names: `od_*`, `qbo_*`, `gusto_*`, `metric_*`, `call_*`, `hitl_*`.
- Audit rows use snake_case action names: `appointment_book`, `claim_post_appeal`,
  `qbo_journalentry_create`, `call_takeover`.

## UI Ban List
- No `h-screen`; use `min-h-[100dvh]`.
- No `rounded-2xl` or larger on dense Ops surfaces.
- No `shadow-sm`/default card shadows for dense hierarchy.
- No purple/indigo accent colors: `#6366f1`, `#8b5cf6`, `#a855f7`.
- No colored-left-border cards, glass panels, stock empty-state art, or decorative icons.
- No generic hero claims such as "built for the modern practice".
- No production UI emoji.

## Semantic Layer Contract
Every metric is registered by key with source binding, freshness SLA, grain, citation fields, and
approved joins. Agents call `metric_compute` or `sql_query(semantic_metric=...)`; they do not
construct direct table access outside the registry. Cross-source metrics must return source
timestamps and reconciliation notes.

## Tool Registration Rules
Every tool has Pydantic v2 args and return models, a source owner, a Casbin action, an idempotency
key strategy, and an audit schema. A tool that can write must require a valid `HITLToken`. Read
tools return citations or source references suitable for UI chips.

## HITL Token Contract
`HITLToken` includes `tenant_id`, `user_id`, `role`, `action`, `resource`, `before_hash`,
`after_hash`, `expires_at`, `nonce`, and signature. Tokens are single-use. Resume rejects expired,
forged, cross-tenant, role-mismatched, or already-used tokens.

## Audit Row Schema
Audit rows include `tenant_id`, `actor_user_id`, `agent_run_id`, `tool_call_id`, `source_system`,
`action`, `resource_type`, `resource_id`, `before_state`, `after_state`, `hitl_token_hash`,
`status`, `external_request_id`, `external_response_id`, `created_at`.

## Workflow
- Re-read `MISSION.md`, `AGENTS.md`, `docs/PLAN.md`, `docs/STATUS.md`, `docs/ADR/`, and the last
  30 commits after compaction.
- Complete one goal at a time. Each goal needs tests, screenshot evidence, look-test notes, status,
  and a conventional commit.
- Prefer Browser for local app verification, Chrome only when the user's Chrome profile/session is
  required, and Computer Use only when a native app UI has to be operated.
