# Denta v2 Plan

Each goal is independently committable and must reference `docs/rubric.md`, the relevant storyboard
fixture, `docs/features/v2-practice-agent-plan.md`, screenshot evidence, antislop checks, and
real-source grounding before it can be marked green.

**Goal 1 - Design before code.** Storyboards B1/B2/B3 written into
`docs/storyboards/*.md`; design tokens `packages/tokens/`; look-test rubric in `docs/rubric.md`;
antislop linter spec in `tools/antislop/spec.md`. **Acceptance**: rubric file referenced by every
later goal's acceptance.

**Goal 2 - Storybook wireframes.** Every screen in B1/B2/B3 rendered in Storybook 8 with v2 tokens
and no lorem text; values are typed bracket markers. **Acceptance**: zero numeric literals outside
Storybook `__fixtures__/` files.

**Goal 3 - Auth + RBAC + tenant skeleton.** Audit what survives from commit `55124fb`. Keep a file
only if it has no shadcn-default classes, passes antislop, and has tests. Ship Casbin policy and
Auth.js v5 tenant scoping. **Acceptance**: cross-tenant access denied test passes.

**Goal 4 - Open Dental client + cache.** `packages/opendental_client/` covers required Open Dental
endpoints; `apps/api/services/od_cache.py` writes through Postgres and honors webhook invalidation.
**Acceptance**: appointment API returns identical JSON from live Open Dental and warm cache; 60s soak
does not trip throttle.

**Goal 5 - QuickBooks Sandbox client.** OAuth round-trip, dental entity mappings, idempotent journal
entry poster. **Acceptance**: create a real journal entry in a QuickBooks sandbox and verify it.

**Goal 6 - Gusto demo client or preview.** Demo client implements reads; PreviewAgent implements
write-gated screens. **Acceptance**: payroll preview shows real demo employees or an explicitly
documented preview fallback, and honest dialog renders verbatim.

**Goal 7 - Marketing site + Huddle View + Ops Cockpit.** Two-surface app with real data from Goals
4-6. Marketing has only two teaser screens. **Acceptance**: Huddle View on a tenant pointed at Open
Dental test data shows production, collections, and recall list from live/cache data; antislop green
on every route.

**Goal 8 - Agent v2 supervisor + InfoAgent.** LangGraph supervisor wired, semantic layer loaded,
InfoAgent answers KPI questions with citations. **Acceptance**: "why is L3 collection rate down?"
answers in under 3 seconds with at least two citations to real Open Dental ClaimNums.

**Goal 9 - SchedulingAgent + automated scheduling.** Full Sara Huddle flow operational.
**Acceptance**: from a clean Open Dental test state, the agent fills one open slot with HITL and Open
Dental shows the appointment.

**Goal 10 - ReportingAgent + accounting-ready reports.** Daysheet PDF, month-close packet, and QBO
posting. **Acceptance**: month-close produces a PDF, posts at least ten journal entries visible in
QBO sandbox, and reconciles within $0.01.

**Goal 11 - VoiceAgent + WebRTC outbound.** Full Priya recall block flow. **Acceptance**: recorded
simulated call books an appointment; takeover and hand-back work; transcripts and audit are
complete.

**Goal 12 - PreviewAgent + three honest screens.** Inventory, Inbound Voice, and Payroll ship with
canonical honest dialog language. **Acceptance**: linter passes honest-preview phrasing on every
screen.

**Goal 13 - Eval harness, observability, deploy, demo film.** Logfire/OTel wired to every agent run,
pgvector eval suite, and unattended Playwright film capture. **Acceptance**: `make demo` produces
`dist/demo.mp4` at 3:00 +/- 5s; every rubric question is yes on every captured frame; no antislop
failure in the bundle.
