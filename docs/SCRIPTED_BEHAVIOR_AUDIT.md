# Scripted Behavior Audit

Last updated: 2026-05-17

## Summary

The current product is safer than the older visible-debug version, but the core agent path still has scripted-demo architecture. The user-facing stream is clean, yet the backend still maps prompt text and button context into fixed workflow IDs, reads a fixed list of tools, and synthesizes one prepared answer branch per workflow. That makes the demo feel like a scene instead of a generic data-grounded agent.

## Findings

### 1. Phrase-list intent routing

File: `apps/api/src/dentalIntent.ts`

Pattern:
- `classifyWorkflowFromText(text)` lowercases the query and scans workflow phrase arrays.
- `classifyActionSafety(text)` uses phrase lists for write/safety detection.
- `hasAny()` uses `text.includes(phrase)`.

Classification: replace with typed intent object and reusable scoring/structured-output boundary.

Why it feels scripted:
- It optimizes for known words instead of forming a goal, entities, time range, action, and risk object.
- Same-domain unseen wording can fall to `global`.
- It cannot explain why it routed a query.

### 2. Workflow-specific canned answer function

File: `apps/api/src/agent/runner.ts`

Pattern:
- `composeWorkflowAnswer(state)` branches on `state.workflowId`.
- Each branch returns one prepared paragraph for `production`, `collections`, `moneyball`, `ar-aging`, `schedule`, `claims`, `providers`, `new-patients`, `phone`, `payroll`, `inventory`, and `reports`.

Classification: delete and replace with evidence-grounded response builder.

Why it feels scripted:
- The output is effectively predetermined once the workflow ID is known.
- The user question changes only the route, not the reasoning.
- Cross-domain questions and unseen operational goals are not handled by evidence selection.

### 3. Fixed workflow read lists

File: `apps/api/src/agent/runner.ts`

Pattern:
- `WORKFLOW_READS` statically maps each workflow ID to one read-tool list.
- `executeReadsNode()` runs `WORKFLOW_READS[state.workflowId]`.

Classification: replace with generic planner driven by typed intent data needs.

Why it feels scripted:
- Button context is the main driver of data access.
- Asking a carrier-specific question, schedule/value question, or payroll/production ratio question cannot alter the data plan except by route.

### 4. Fixed write/approval lists

File: `apps/api/src/agent/runner.ts`

Pattern:
- `WORKFLOW_WRITES` maps workflow IDs to write tools.
- `expandWriteSteps()` expands approvals based on workflow ID.

Classification: replace with approval planner that computes candidates from read results and requested action.

Why it feels scripted:
- Claims always stage stalled claim appeals.
- Schedule outreach uses preselected patient IDs and a hardcoded gap when it should compute best gap and matching accepted plans.
- Inventory PO uses a fixed item ID.

### 5. Hardcoded approval candidates

File: `apps/api/src/agent/runner.ts`

Pattern:
- Schedule approval uses `gapId: 'dr-patel-2026-05-16-1400'` and `planIds: ['tx-114', 'tx-112', 'tx-113']`.
- Inventory approval uses `itemId: 'inv-001'`.
- Claim fallback uses `['clm-8841', 'clm-8856', 'clm-8878']`.

Classification: replace with computed logic; keep IDs only as fixture data when selected by query results.

Why it feels scripted:
- Approval content can be correct for the canonical scene but not for a generic request.
- A reviewer can ask a new schedule or inventory question and still get the same staged action.

### 6. Legacy card payload mapper by workflow

File: `apps/api/src/agent/runner.ts`

Pattern:
- `formatCardNode()` reads `WORKFLOW_DEFINITIONS[state.workflowId].cardKind`.
- `buildCardData(workflowId, readCache)` has workflow-specific cases and a fallback cache-key mapper.

Classification: replace with view-model factory that renders from evidence and query result objects.

Why it feels scripted:
- Card selection is workflow-route-first rather than result-first.
- The same domain cannot create a different card emphasis for different goals.

### 7. Frontend still carries legacy message `any` payloads

Files:
- `apps/web/src/components/SlideOutDrawer.tsx`
- `apps/web/src/lib/types.ts`

Pattern:
- `CardRenderer({ message }: { message: any })`.
- Rich message types use `data?: any`.

Classification: replace with typed card rendering as a follow-up hardening step; current backend refactor should still emit compatible legacy card kinds to avoid breaking UI.

Why it feels scripted:
- The frontend accepts arbitrary data blobs instead of enforcing the same contract as the backend.
- It can accidentally render a malformed card without failing a test.

### 8. Old e2e protects against visible artifacts but not scripted behavior

File: `scripts/run-e2e.mjs`

Pattern:
- Tests suggested prompt flows and forbidden visible strings.
- Does not test unseen phrasing, equivalent intent asked multiple ways, number provenance, or absence of exact-prompt branching.

Classification: add anti-script tests.

Why it feels scripted:
- A system can pass this e2e while still having one answer branch per workflow.

## Keep As Fixture Data

These are acceptable as mock data when selected by generic logic:
- Dental KPI rows and values.
- Treatment plans, schedule gaps, claims, payroll lines, inventory rows, provider scorecards.
- Canonical schedule gap and candidate IDs, only when selected from `get_schedule_gaps()` and `getTreatmentPlans()`.
- Delta stalled claim IDs, only when selected from `getStalledClaims()`.

## Delete Or Replace Now

- Delete use of `composeWorkflowAnswer()`.
- Stop importing and calling `classifyWorkflowFromText()`, `classifyActionSafety()`, and `isDraftPreparationRequest()` from the agent runner.
- Replace `WORKFLOW_READS` usage with `planReadSteps(intent)`.
- Replace `WORKFLOW_WRITES` and `expandWriteSteps()` usage with `planApprovalSteps(state, intent)`.
- Replace fixed answer branches with a reusable evidence-grounded answer builder.

## Test Requirements Added By This Audit

- Same intent asked five different ways routes to same domain and uses same evidence pipeline.
- Equivalent questions must not return identical canned prose.
- Unseen valid questions in each domain return a useful answer or structured missing-data note.
- Unsafe side-effect requests refuse or stage approvals without external submission.
- Approval candidates are computed from data, not fixed lists.
- Any number in answer text must exist in evidence.
- UI and SSE never expose developer logs.
