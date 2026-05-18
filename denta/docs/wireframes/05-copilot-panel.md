# 05 - Copilot Panel

## Purpose

Copilot is the right-side operator, not a chat widget. It sees current page context, streams its
reasoning, calls typed tools, shows citations, and pauses every write for approval.

## Wireframe

```text
+------------------------------------------+
| Denta AI                           [-] [x]|
| Context: Claims / Delta denied claims    |
+------------------------------------------+
| Plan                                     |
|   1. Find unpaid claims over 60 days     |
|   2. Group by carrier                    |
|   3. Draft appeal actions if approved    |
|                                          |
| Agent message                            |
| +--------------------------------------+ |
| | Collection rate for L3 is down to    | |
| | 92.0 percent this month. I found     | |
| | 8 Delta Dental claims over 60 days.  | |
| | [claims 4473, 4481] [source query]   | |
| +--------------------------------------+ |
|                                          |
| Tool call                               |
| +--------------------------------------+ |
| | sql_query                            | |
| | metric: open_claims_aging            | |
| | carrier: Delta Dental                | |
| | status: complete, 0.8s               | |
| | [Expand result]                      | |
| +--------------------------------------+ |
|                                          |
| HITL approval                           |
| +--------------------------------------+ |
| | Post 3 claims to Delta Dental        | |
| | before: Draft                        | |
| | after: Submitted                     | |
| | Total: $4,720                        | |
| | [Approve] [Edit] [Deny]              | |
| +--------------------------------------+ |
|                                          |
| Voice mode: [Start voice]               |
| Ask about your practice...              |
| [Input field] [Send]                    |
+------------------------------------------+
```

## Page Context Mapping

| Page | Automatic suggestion | Slash commands |
|---|---|---|
| `/dashboard` | Production gap exists. Find recall patients for open slots. | `/schedule fill-gaps`, `/report daysheet` |
| `/schedule` | Gaps are visible. Score recall patients. | `/schedule fill-gaps`, `/schedule confirm-unconfirmed` |
| `/patients` | Wait for explicit user query. | `/patient history`, `/patient insurance` |
| `/claims` | Denied or draft claims need review. | `/claims post-ready`, `/claims appeal-denied`, `/claims export` |
| `/recall` | Recall patients are pre-scored. | `/recall score`, `/recall call-batch` |
| `/reports` | Today's daysheet can be generated. | `/report daysheet`, `/report month-close`, `/report pnl` |
| `/inventory` | Live counts are not wired; vendor spend is available. | `/inventory vendor-spend` |
| `/payroll` | Payroll posting is gated; preview can be built. | `/payroll preview` |
| `/voice` | Voice agent is ready for simulation or selected recall patients. | `/voice call`, `/voice simulate` |

## Event Rendering

- `supervisor_plan`: compact plan card.
- `tool_start`: tool card enters with running status.
- `tool_end`: tool card updates with duration and result preview.
- `token`: streamed into the active answer.
- `citation`: citation chip appears inline and can highlight source rows.
- `hitl_request`: approval card appears and graph state is interrupted.
- `complete`: grounding badge appears.
