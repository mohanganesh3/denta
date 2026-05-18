# Goal 1 Storyboard - Sara Chen, DDS

## Surface
`HuddleHome`, `RecallDrawer`, `CallSidePanel`, `HITLApprovalCard`, `TodayColumn`.

## Scene
Sara Chen, DDS, walks into the break room at 8:00 AM Tuesday. The 32-inch TV beside the schedule
printer is already on because the kiosk Mac mini launched Denta at 7:30. The screen has one calm
dark-mode composition with no browser chrome and no global nav. Top-left shows today's date in
Fraunces: "Tuesday, May 19". Beneath it, a Geist Mono production line reads:
`$9,200 goal · $7,800 scheduled · -$1,400`.

The middle band is a horizontal recall list with four patient cards. Each card shows first name plus
last initial, one clinical context line, primary insurance, treatment-plan value, and a quiet teal
likelihood chip. The right column shows today's eleven patients and two chair gaps. Red is used
sparingly; the page informs, it does not alarm.

Bottom-right, a pill says "Agent is listening." Sara taps it. The agent says:
"Good morning. You have two open slots - 10:30 and 2:15. I've pre-scored four recall patients who
would likely fill them. Want me to call?"

Sara says: "Show me the 2:15 candidates." The recall list filters to two cards with a 200ms
`cubic-bezier(0.22, 1, 0.36, 1)` reorder. Cards expand inline; Huddle View does not use modals.
Each expanded card shows last visit, treatment-plan total, insurance, last contact outcome, and
predicted call duration.

Sara says: "Call Maria first." The agent answers: "Calling Maria G - I'll keep you on the side
panel." A right-edge drawer opens with transcript stream, state badges, current tool, and a manual
takeover button labeled `Take over (Cmd+T)`.

## Required Tool Trace
1. `schedule_find_slots(date='2026-05-19', duration_min=60, op_pref='hyg-2')`
2. `patient_get_recall_context(patient_id=2841)`
3. `schedule_book(slot_id=..., hitl=True)`
4. `audit_emit(action='appointment_book')`

## HITL Moment
After Maria accepts, the approval card asks: "Book Maria G at 2:15 PM, op 2, hygiene, 60 min.
Approve?" Sara taps Approve. The write-back calls Open Dental `POST /appointments`. The drawer
collapses, Maria's card animates out, and a `$340 added` tag floats over the goal counter as it
ticks from `$7,800` to `$8,140`.

## Acceptance Fixture
Playwright demo capture must reproduce the scene order, agent lines, tool names, and approval copy.
Every number must cite Open Dental cache rows or the test database response used to compute it.
