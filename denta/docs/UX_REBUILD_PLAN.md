# Denta UX Rebuild Plan

Date: 2026-05-18

This plan replaces the current "many pages plus a small chat box" experience with one dentist-first
operating surface. The product must feel like a competent front desk and practice manager are already
in the room, not like a generic analytics dashboard.

## Research Notes

- Apple HIG: design must establish hierarchy, harmony, and consistency. For Denta this means one
  dominant next action per screen, calm material choices, and layout patterns that adapt without
  changing the mental model.
- Microsoft Fluent 2: build for focus, use plain meaningful text, and design accessibility from the
  first wireframe. For Denta this means less visual noise, keyboard navigation, clear focus states,
  and labels that use dental office language.
- Nielsen Norman heuristics: show system status, match the real world, prevent errors, favor
  recognition over recall, and keep the interface minimal. For Denta this means the agent must always
  show source, current tool, approval status, and what will change before a write.
- Clinical decision support literature: clinician tools need user-centered design, workflow fit,
  explainability, and low interruption. For Denta this means suggestions should live next to the
  schedule, claims, or report context they affect rather than in a detached chat page.
- Healthcare service design practice: make tasks accessible, predictable, and open about limits. For
  Denta this means honest-preview language for inventory, inbound, and payroll remains a trust signal.

Source references:

- Apple Human Interface Guidelines: https://developer.apple.com/design/human-interface-guidelines
- Apple Accessibility guidance: https://developer.apple.com/design/human-interface-guidelines/accessibility
- Microsoft Fluent 2 principles: https://fluent2.microsoft.design/design-principles
- Microsoft Fluent 2 accessibility: https://fluent2.microsoft.design/accessibility
- Nielsen Norman usability heuristics: https://www.nngroup.com/articles/ten-usability-heuristics/
- NHS design principles: https://service-manual.nhs.uk/design-system/design-principles
- Clinical decision support usability review: https://pubmed.ncbi.nlm.nih.gov/40540451/

## Product Position

Denta is not a dashboard. It is a practice operating room.

The app should answer four questions on first load:

1. What is happening in the practice today?
2. What matters financially right now?
3. What can the agent safely do in the next 90 seconds?
4. What evidence will the dentist or operator see before approving anything?

## Primary User Model

### Dr. Sara Chen, owner dentist

- Uses the product before patients arrive, between procedures, and at day end.
- Needs glanceable status, not a wall of analytics.
- Trust is built by showing real source rows and approval cards.
- She should not have to know which page contains scheduling, recall, claims, or reports.

### Marcus Rodriguez, DSO operator

- Uses the product as a dense command center.
- Needs location comparison, claim exceptions, reports, and batch actions.
- Trust is built by drill-down, citations, audit trail, and reversible review states.

## New Navigation Model

Replace dashboard-first navigation with a three-zone workspace.

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ Practice Header: location, date, sync health, role, command                 │
├───────────────┬───────────────────────────────────────┬─────────────────────┤
│ Left Rail     │ Work Surface                          │ Practice Copilot    │
│ Today         │                                       │                     │
│ Recall        │ Chosen workflow content               │ Source-grounded     │
│ Claims        │ with dental rows and actions          │ agent thread        │
│ Schedule      │                                       │                     │
│ Reports       │ Approval cards render here            │ Tool trace          │
│ Finance       │ when tied to active row               │ Citations           │
│ Admin         │                                       │ HITL queue          │
└───────────────┴───────────────────────────────────────┴─────────────────────┘
```

Rules:

- Chat is never just a page. It is a persistent practice copilot rail on every product surface.
- Full `/chat` remains for deep analysis, but the normal entry is the right rail.
- The rail is contextual: on schedule it suggests recall fills; on claims it drafts appeals; on
  reports it builds daysheets.
- Every tool call is visible as a compact row: tool name, typed arguments, state, source.
- Every write produces an approval card with before and after data in the work surface, not hidden in
  chat transcript.

## First-Load Experience

The first page after login should be `/workspace`, not the current KPI-only `/dashboard`.

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ North Park Dental        Tuesday, May 19        Synced 4 min ago       Cmd K│
├─────────────────────────────────────────────────────────────────────────────┤
│ Morning Huddle                                                              │
│ $9,200 goal   $7,800 scheduled   -$1,400 gap   2 chair gaps   4 recalls     │
├───────────────────────────────┬─────────────────────────────────────────────┤
│ 2:15 gap                      │ Agent recommendation                        │
│ Op 2 · hygiene · 60 min       │ "Maria G can likely fill 2:15."             │
│                               │ Tools: slots_find, recall_score             │
│ Candidate cards               │ [Review booking]                            │
├───────────────────────────────┴─────────────────────────────────────────────┤
│ Practice Pulse: collections, claims over 60d, schedule utilization, AR       │
└─────────────────────────────────────────────────────────────────────────────┘
```

This is not a marketing hero and not a feature launcher. It is a live work queue.

## Screen Wireframes

### 1. Workspace Home

Purpose: morning clarity and next best action.

```text
Header
  Location switcher | date | sync state | role | command

Today band
  production goal | scheduled value | gap | patients | open chairs

Action queue
  Recall fill
  Claim exceptions
  Deposit reconciliation
  Report ready

Main pane
  Selected action detail with source rows

Copilot rail
  Thread summary
  Current tool trace
  Citations
  HITL queue
```

### 2. Huddle View

Purpose: break-room and operatory display.

```text
Dark, large targets, no side nav.

Top:
  Tuesday, May 19
  $9,200 goal · $7,800 scheduled · -$1,400

Middle:
  2 chair gaps
  recall candidates sorted by score

Right:
  Today timeline, 30-minute blocks, status tags

Bottom/right:
  Listening state, but not a floating toy bubble.
```

The agent voice belongs here because the screen is ambient and glanceable.

### 3. Ops Cockpit

Purpose: dense operator view, not dentist huddle.

```text
Left rail 220px:
  Locations, KPIs, Claims, Reports, Agent, Admin

Center:
  Location x metric wall
  Click any cell to drill

Right:
  Answer panel
  Citations
  Batch approval
```

The KPI wall must look like an operations instrument panel, not six cards and a bar chart.

### 4. Claims Workbench

Purpose: automatic claim posting and appeals with safety.

```text
Claims table:
  age, carrier, patient, amount, status, reason, source

Right rail:
  "8 Delta Dental claims over 60d share CARC 96"
  citations to ClaimNum
  action: draft appeal

Approval:
  BatchWrite card
  per-claim preview
  Approve All requires count confirmation
```

### 5. Chat With Data

Purpose: question answering with evidence, not chatbot theater.

```text
Question composer:
  natural language

Answer:
  short conclusion
  cited numbers
  source chips
  expandable SQL/tool cards

No:
  canned suggested prompt wall
  generic assistant avatar
  detached "thinking" filler
```

### 6. Voice Desk

Purpose: recall and reschedule calls with takeover.

```text
Queue:
  patients sorted by clinical priority and booking likelihood

Live call:
  transcript stream
  current intent
  takeover banner
  schedule proposal

Approval:
  transcript snippet
  appointment before/after
```

## Visual System Direction

### Typography

- Display: Fraunces only for dates and top-level moments.
- Body: Inter Tight for dense readable work.
- Mono: Geist Mono for times, dollars, percentages, IDs, and trace data.

### Color

- Light mode for desk workflows: warm off-white base, ink text, teal only for action.
- Dark mode for Huddle and Voice: clinical dark green-black, not blue-purple.
- Red and amber are reserved for operational risk only.

### Density

- Huddle: density 3/10, large tap targets, glanceable.
- Workspace Home: density 5/10, daily decisions.
- Ops Cockpit: density 8/10, tables and drill-down.
- Chat rail: density 6/10, compact but readable.

### Motion

- Motion explains state changes only: row enters, card expands, approval resolves.
- No decorative animations.
- 200ms standard duration.

## Chat Placement Rules

- Every product screen has a right rail copilot by default on desktop.
- On mobile, copilot is a bottom sheet opened by a persistent "Ask" control.
- The copilot never covers the schedule or approval card.
- Tool trace is visible but compact.
- Source citations are always clickable.

## Error and Empty States

Errors must say:

- what source failed,
- when data was last available,
- what the user can still do,
- whether the agent can safely continue.

No screen may show a blank page, generic internal error, or a feature launcher without operational
context.

## Implementation Order

1. Stop sending users to `/dashboard`; create `/workspace` and redirect login there.
2. Build shared `WorkspaceShell` with header, left rail, work surface, and copilot rail.
3. Convert `/dashboard` into a KPI wall inside `/workspace`, not the app home.
4. Rebuild Huddle View as a real morning-room composition with schedule timeline.
5. Replace chat UI with a cited answer panel and typed tool cards.
6. Add claim workbench as a first-class surface for automatic claims and appeals.
7. Add screenshot tests for `/workspace`, `/huddle`, `/ops`, `/chat`, `/voice`.
8. Add a visual acceptance checklist: no blank screen, no generic cards, no uncited numbers, no
   hidden write path.

## Acceptance Gate

The redesign is not acceptable until these are true:

- First screen shows a dentist's next action within 3 seconds.
- Chat is context-aware on the current workflow.
- A dentist can understand the screen without knowing product roadmap terms.
- Every number has source text or citation.
- Every mutation is behind a visible approval card.
- Fresh browser screenshot is nonblank at 1440, 1024, 768, and 390 widths.
- `pnpm antislop`, `pnpm scan:secrets`, `pnpm --filter @denta/web build`, and focused Playwright
  checks pass.
