# Denta UX Rebuild Plan

This plan replaces the earlier frontend build contract. The current mission is to rebuild the
frontend, UX, and integration surfaces from wireframes before React implementation. Backend pieces
that already work can be kept only when they satisfy the real-source, HITL, and typed-agent rules.

Every goal must pass:

- `pnpm antislop`
- `pnpm scan:secrets`
- `scripts/audit.sh`
- relevant unit/API/browser checks
- screenshot evidence at 1440x900 and 390x844 when a UI exists
- the 3-second look-test in `docs/wireframes/README.md`

## Goal 1 - Wireframes + Design System + Linter

Create ASCII wireframes in `docs/wireframes/` for every product and marketing screen. Build
`packages/ui/tokens.css` from the rebuild token contract. Build `tools/antislop/` with static,
ESLint-compatible, and Playwright DOM checks. Do not write React code before this goal is committed.

Acceptance: every required wireframe exists, tokens expose the Denta v2 variables, and
`pnpm antislop` runs green.

## Goal 2 - App Shell + Design Primitives

Build the authenticated shell: 200px left nav, max-1200px main area, persistent 360px right Copilot,
bottom status bar, mobile drawer behavior, and Command K toggle. Build primitives in `packages/ui`:
Button, Card, DataTable, KPIStat, Sheet, CommandPalette, Badge, Chart wrapper, CopilotPanel,
HITLCard, ToolCallCard, CitationChip, EmptyState, LoadingSkeleton, and ErrorBoundary.

Acceptance: Playwright screenshots at desktop and mobile; Copilot toggles with Command K; Storybook
stories exist for primitives; antislop green.

## Goal 3 - Dashboard

Build the dashboard exactly to `docs/wireframes/01-dashboard.md`. Use real KPI APIs, Recharts with
token colors, provider scorecards, schedule gaps, AR aging, open claims, and week strip.

Acceptance: every number traces to API response; production gap is visible within three seconds;
charts have source tooltips; antislop green.

## Goal 4 - Schedule + Patients + Claims Pages

Build schedule, patient index, and claims work queue to their wireframes. Include sorting, filters,
detail sheets, status pills, batch actions, and source-row highlighting.

Acceptance: all pages render with real data, sorting and filters work, detail sheets work, claims
batch selection can start a Copilot HITL proposal.

## Goal 5 - Copilot Panel

Wire the persistent right-side Copilot to the LangGraph SSE endpoint. Render supervisor plans, token
streams, tool cards, citations, HITL approvals, slash commands, page-aware suggestions, and voice
toggle.

Acceptance: unpaid-claims question streams tool events and citations; citation click highlights a
source row; write action creates a HITL card; approval writes audit row.

## Goal 6 - Recall + Scheduling Agent

Build recall workbench and fill-gaps flow. Copilot scores recall patients, proposes slots, pauses
for HITL, and books through Open Dental cache or live API boundary.

Acceptance: dashboard fill-gap flow creates an interrupted run, approval writes one appointment,
and repeat approval is idempotent.

## Goal 7 - Claims Agent + Insurance Posting

Build the denied-claim and draft-claim workflows. Selected claims route to ClaimsAgent, draft
appeals, or ready-to-post batches. Every external write is HITL-gated.

Acceptance: three claims post end-to-end with audit trail and idempotent external request tracking.

## Goal 8 - Reports Agent + QuickBooks Integration

Build daysheet PDF, month-close packet, P and L report, AR report, and QBO journal-entry posting
proposal.

Acceptance: daysheet PDF opens; month-close packet balances; QBO posting works when sandbox
credentials are present, otherwise the UI gives an honest credential gate.

## Goal 9 - Voice Agent

Build outbound WebRTC simulation, Copilot voice mode, Sarvam STT/TTS proxy flow, manual takeover,
hand-back, transcript persistence, and VoiceConfirm HITL.

Acceptance: simulated outbound call books an appointment after HITL; context switch before hand-back
does not hallucinate a booking tool call.

## Goal 10 - Marketing Site

Build the marketing home and supporting pages using real product screenshots and a recorded agent
demo strip. No stock art, no generic SaaS copy, no authored product numbers.

Acceptance: crawler finds no broken links or banned copy; hero contains a real dashboard screenshot.

## Goal 11 - Honest Preview Features

Build Inventory, Inbound Voice, and Payroll screens with honest-preview language and real QBO/Gusto
data where available.

Acceptance: each screen states what is not wired, what the agent can do now, and never implies live
inventory counts, production inbound telephony, or payroll posting.

## Goal 12 - Agent Stress Test + Eval

Update eval suites for correctness, grounding, counterfactuals, multi-hop reasoning, typos,
prompt-injection resistance, tool appropriateness, HITL correctness, refusal, streaming realness,
tool-calling realness, and paraphrase invariance.

Acceptance: `make eval` passes all thresholds.

## Goal 13 - Observability + Deploy + Demo Film

Wire observability, deployment script, and unattended demo film capture.

Acceptance: `make demo` produces playable `dist/demo.mp4`; all status checks are green; final
`docs/STATUS.md` line is `STATUS: COMPLETE - all 13 goals green at <commit-sha>`.
