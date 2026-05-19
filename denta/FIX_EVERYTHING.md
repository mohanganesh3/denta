
You have access to the full codebase at /Users/mohanganesh/trydenta/denta. The app is running at http://localhost:3000. I'm going to list every single thing that's broken, with the exact file to fix. Work through them in order. For each fix: edit the file, save, wait for hot-reload, verify in the browser, then move to the next.

This is for a job interview demo. EVERYTHING must work end-to-end. Nothing can be fake, simulated, or placeholder. A dentist named Jack Beecher will look at this and decide whether to hire me.

---

## CRITICAL FIX 1: Kill the three-shell problem

The app has THREE competing shells: `/workspace`, `/huddle`+`/ops`, and `/dashboard`. This is why it feels fragmented. FIX:

1. Open `apps/web/app/login/LoginClient.tsx` — change the redirect from `/workspace` to `/dashboard`
2. Open `apps/web/app/workspace/` — add a redirect: if anyone hits `/workspace`, redirect to `/dashboard`  
3. Open `apps/web/app/huddle/` — add a redirect to `/dashboard`
4. Open `apps/web/app/ops/` — add a redirect to `/dashboard`  
5. Open `apps/web/app/chat/` — add a redirect to `/dashboard` (chat is the copilot panel, not a page)
6. Remove `/workspace`, `/huddle`, `/ops`, `/chat` from the left nav in the product shell

The ONLY shell is the product shell with left nav + right copilot. Login → `/dashboard`. Period.

---

## CRITICAL FIX 2: Schedule page is 95% "available" — seed data is wrong for this date

Screenshot shows: Friday May 22 2026 has ONE appointment (Hudson, James at 8:00 in OP-01) and everything else is "available." GAP 540m and GAP 480m are showing — that's 9 HOURS of gap. No real dental practice has that.

The problem is the seed data. The seed generated 18 months of appointments but the schedule page is showing a date where almost nothing was seeded.

1. Open `data/seed/dentalgen.py` — check how appointments are distributed across dates. The seed must generate 15-25 appointments per business day across 3 operatories (that's a normal dental practice day). If appointments are clustered on some days and empty on others, fix the distribution to be uniform across business days.

2. Open the schedule page component (`apps/web/app/clinical-workbench.tsx` or equivalent) — the date shown should default to a date that HAS appointments in the seed. Find the most populated date in the seed and use that as the default. Or better: default to a date in the seed's range, not today's actual date (May 22 2026 may be outside the seed's 18-month window).

3. Fix gap display: A "GAP 540m" (9 hours) is not a real gap — it's an empty day. Only show gaps that are bookable windows: 30min, 45min, 60min, 90min, 120min max. Anything longer than 120min should be split into realistic bookable chunks. Open the gap computation logic in the FastAPI schedule endpoint and fix it.

4. Fix the current time marker: it says "09:30 marker" hardcoded. Replace with `new Date().toLocaleTimeString()` or the equivalent. File: the schedule component where the red marker line renders.

5. Fix Day/Week/New buttons: they're non-functional. At minimum, `Day` should be active (it is), `Week` should show a 5-day grid (or be hidden if not implemented — an inert button is worse than no button), and `New` should open a form or trigger the copilot to create an appointment.

---

## CRITICAL FIX 3: Copilot panel says "No tool has fired in this thread yet" and feels dead

Screenshot shows the copilot saying "Ask a question. Numeric answers stream only after tool output is returned." and "No tool has fired in this thread yet." This is the WORST possible first impression. A dentist sees this and thinks the AI doesn't work.

1. **Remove the technical messages.** Open `apps/web/app/PracticeCopilot.tsx`:
   - Delete "Numeric answers stream only after tool output is returned" — this is internal engineering language
   - Delete "No tool has fired in this thread yet" — this is debug info
   - Replace with NOTHING. The copilot should be clean and empty until the user asks something, with only the input box and suggested prompts visible

2. **Page-context suggestions must be clickable and actually work.** The screenshots show buttons like "Show unpaid claims 60d+", "Explain collection rate", "Fill next gap" — these are good but they must ACTUALLY WORK when clicked. Open PracticeCopilot.tsx:
   - Each button should put the text into the input field AND auto-send it
   - The agent must actually process it and return a real answer
   - If the agent returns nothing or errors, that's an agent-side bug — check `packages/agent/` and `apps/api/routes/agent.py`

3. **The copilot must actually stream.** The code audit says it uses `time.sleep(0.08)` to simulate streaming from a local FunctionModel. If Sarvam API key is not set, the agent falls back to a local heuristic. FIX: 
   - If no Sarvam key, use a REAL local LLM or at minimum a deterministic SQL-based answer engine that actually queries the database and returns real numbers
   - The agent should NEVER return empty or "I need more context" on basic questions like "What is my production today?"
   - Open `packages/agent/src/denta_agent/runtime.py` — find where it falls back to FunctionModel and ensure the fallback ACTUALLY queries the KPI endpoints and returns formatted answers

4. **"Start HITL" button in the copilot** requires typing an ID. That's insane for a dentist. Remove it or replace it with contextual HITL triggers that appear automatically when the agent proposes a write action.

5. **"Verify voice input" button** at the bottom of copilot — this is debug. Remove it. Voice should be a clean mic icon that activates speech recognition, not a "verify" button.

---

## CRITICAL FIX 4: Dashboard KPI cards show raw technical text

Screenshot shows Production card has "sum(ledger payment rows) divided by net production" visible as explanatory text. This is the FORMULA, not the label. A dentist should NEVER see SQL/formula language.

1. Open the dashboard component (`apps/web/app/dashboard/DashboardClient.tsx`):
   - Remove ALL technical descriptions from KPI cards. No "sum(ledger payment rows)". No "appointments plus procedures". No "appointments and patient first visits"
   - Each card should show ONLY: metric name (small), value (large), target range, delta vs prior period
   - The descriptions can live in a tooltip on hover (hover the metric name → "Collections / Net Production") but NOT as visible card text

2. **Production card shows "$126 / $220"** — those numbers look wrong for a dental practice. A solo dentist doing $126 in production for MTD is unrealistic — that's less than one filling. Check the KPI endpoint: `apps/api/src/denta_api/routes/kpis.py`. The issue might be:
   - Dollar amounts stored in cents but displayed as dollars (126 cents = $1.26, not $126)
   - The date range filter is pulling a date with almost no data
   - The seed data has the amounts wrong
   Fix: verify the seed data amounts make sense (a solo dentist should produce $8,000-$15,000 per day, $150,000-$300,000 per month). If the KPI route returns cents, divide by 100 in the frontend. If the seed amounts are wrong, fix the seed.

3. **"Gap -$94" and "down 35.9% vs prior"** — these numbers also look off. A $94 gap means the practice goal is $220 and they've done $126. For MTD that's absurdly low. This confirms the data issue: either the amounts are in cents (should be $12,600 / $22,000) or the date range is wrong.

---

## CRITICAL FIX 5: Schedule gaps show "GAP 540m restorative" — unrealistic

1. Open the schedule API endpoint that computes gaps. A gap should be:
   - Minimum 30 minutes (shorter gaps can't be booked)
   - Maximum 120 minutes for display (longer gaps should be split into 60-min bookable windows)
   - Labeled by what TYPE of procedure fits (based on operatory type and available provider), not just "restorative"
   - Show estimated production value ("~$450 if filled with crown prep")

2. The schedule should show MORE appointments. If the seed has them but they're on different dates, the schedule page should default to a date with real appointments. Add a "jump to busiest day" feature or default to the most recent business day with ≥10 appointments.

---

## CRITICAL FIX 6: Status bar shows "Open Dental: review / QuickBooks: review / Sarvam: review"

This makes the app look like it's not connected to anything. Fix:

1. Open the status bar component (in `packages/ui/src/primitives.tsx` or the shell layout):
   - If using local seed data (no real Open Dental key), show: "Practice data: local database ✓" — NOT "Open Dental: review"
   - If using local agent (no Sarvam key), show: "Agent: local mode ✓" — NOT "Sarvam: review"
   - "review" is an internal status. The user should see either "connected ✓" or "local mode ✓", never "review"

---

## CRITICAL FIX 7: Left nav has no icons, no visual hierarchy

Screenshot shows the nav is plain text: Dashboard, Schedule, Patients, Claims, Recall, Reports, Inventory, Payroll, Voice, Settings. No icons. No grouping. No active state beyond a subtle highlight.

1. Add icons to every nav item. Use a consistent icon set (lucide-react is fine, but each icon must be meaningful):
   - Dashboard → `LayoutDashboard`
   - Schedule → `Calendar`  
   - Patients → `Users`
   - Claims → `FileText`
   - Recall → `Phone`
   - Reports → `BarChart3`
   - Inventory → `Package` (with "Preview" badge)
   - Payroll → `DollarSign` (with "Preview" badge)
   - Voice → `Mic`
   - Settings → `Settings`

2. Group nav items:
   - **Core**: Dashboard, Schedule, Patients
   - **Billing**: Claims, Reports
   - **Outreach**: Recall, Voice
   - **Pipeline**: Inventory, Payroll (with a subtle "preview" label)
   - **System**: Settings

3. Add a small separator line between groups.

4. Active item should have the accent background (`#0d7c66` at 10% opacity) and accent left border (2px).

---

## CRITICAL FIX 8: "Command K" button in the topbar is wrong

The topbar shows a literal "Command K" button. This should be a keyboard shortcut hint, not a visible button. Fix:

1. Replace the visible "Command K" button with a search/command input styled like Linear's: a subtle input box with placeholder "Search or ask... ⌘K" that, when clicked OR when ⌘K is pressed, opens a command palette modal (use cmdk library).

2. The command palette should have:
   - Quick navigation: type "dashboard" → go to dashboard, "claims" → go to claims
   - Agent queries: type "production today" → sends to copilot agent
   - Actions: type "post claim" → opens claims workflow in copilot

---

## CRITICAL FIX 9: Copilot page-context buttons have wrong styling

The suggested action buttons ("Show unpaid claims 60d+", "Explain collection rate", "Fill next gap") have a pale yellow/cream background that looks like post-it notes. They should look like the rest of the app.

1. Style them as ghost buttons with the accent color border on hover, transparent background, and the body font. Not yellow. Not cream. Match the design tokens.

---

## CRITICAL FIX 10: Claims, Patients, Reports, Settings pages are incomplete

Based on the code audit:

**Patients:**
- Filters "Active" and "Recall due" don't actually filter — wire them to the API
- Detail sheet is shallow — add visit history, claims, treatment plans, balances, insurance info
- No pagination — add it (the API returns max 80 rows)

**Claims:**  
- Detail view doesn't show line items with CDT codes — add them
- No individual "Appeal" action on denied claim rows — add a row action button
- `?age=` query param from dashboard links isn't consumed — read it on page load and apply as filter

**Reports:**
- Tabs are visual only, not real report views — wire each tab to show its report
- PDF is minimal Helvetica — use the design tokens (Inter Tight, branded header with Denta logo)
- Daysheet button points to month-close PDF route — fix the routing

**Settings:**
- Empty shell — add at minimum: integration status (OD/QBO/Gusto connection state), practice info, user management list

---

## CRITICAL FIX 11: Agent doesn't actually work without Sarvam

The code audit confirms: without a Sarvam API key, the agent falls back to a `FunctionModel` that does heuristic term-matching. This means the copilot is basically dead for the demo.

FIX: Create a robust LOCAL agent mode that:
1. Parses the user's question for intent (metric query, action request, information lookup)
2. Maps to the REAL KPI endpoints and database queries
3. Returns REAL numbers from the seed database with proper formatting
4. Supports the full HITL flow (propose → interrupt → approve/deny → execute)

This doesn't need an LLM. It needs:
- A keyword-to-metric mapping (if question contains "production" → call `/api/kpis/summary` and extract production)
- A keyword-to-action mapping (if question contains "post claim" → trigger claims batch propose)
- SQL query execution for complex questions (if question contains "which provider" → run a GROUP BY query)
- Formatted responses with citations ("Production MTD is $142,800 [source: procedures table, 2026-05-01 to 2026-05-22]")

Open `packages/agent/src/denta_agent/runtime.py` and the fallback model. Replace the heuristic with a deterministic query engine that:
- ALWAYS returns real data from the database
- ALWAYS formats numbers properly ($142,800, not 14280000 or $142)
- ALWAYS includes a citation showing the source
- Supports at least these 15 questions reliably:
  1. "What is my production today/this month/this quarter/this year?"
  2. "What is my collection rate?"
  3. "How many patients today?"
  4. "Show me unpaid claims"
  5. "Show me denied claims"
  6. "Which provider has the highest production?"
  7. "What are my schedule gaps today?"
  8. "How is my AR aging?"
  9. "Show me claims older than 60 days"
  10. "Generate today's daysheet"
  11. "Post claim [number]" (triggers HITL)
  12. "Appeal denied claims" (triggers HITL)
  13. "Fill schedule gaps" (triggers scheduling flow)
  14. "What should I focus on today?" (combines production gap + denied claims + recall due)
  15. "Compare this month to last month"

---

## CRITICAL FIX 12: Schedule description is internal documentation

The schedule page shows: "Operatory day view sourced from appointment, patient, provider, and procedure rows." This is an internal engineering description. DELETE IT. A dentist doesn't need to know the data source. The page title "Schedule" is enough.

Similarly check every page for engineering/debug text and remove it.

---

## CRITICAL FIX 13: The seed must populate realistic dental data for the DEMO DATE

Whatever date the dashboard and schedule default to, that date must have:
- 20-25 appointments across 3 operatories
- 2-3 gaps (not 15 gaps)
- A production target of ~$9,000-$12,000 for a solo practice
- 3-5 new patients
- Monthly production of $140,000-$200,000
- AR aging with $40,000-$80,000 spread across buckets
- 50+ claims in various statuses
- 30+ recall patients due

If the current seed doesn't produce this for the displayed date, fix the seed to concentrate realistic data on that date. The demo MUST show a busy, realistic dental practice — not a nearly-empty one.

---

## CRITICAL FIX 14: Marketing home needs to sell the product

The marketing page structure is okay but:
1. The product screenshot is a static asset — capture a REAL screenshot of the working dashboard with Playwright and use that
2. The "agent demo strip" is explanatory text, not an actual demo — replace with a pre-recorded GIF or video of the agent answering a real question
3. Integration logos are custom SVGs — use the actual Open Dental, QuickBooks, and Gusto logos (or close approximations with their brand colors)

---

## CRITICAL FIX 15: Everything the chatbot should be able to DO (not just answer)

The chatbot must be able to perform EVERY action the user can do manually in the UI:

**Read actions (no HITL needed):**
- View any KPI metric with any time range
- View any provider's scorecard
- View any patient's record
- View any claim's status and details
- View schedule for any date
- View recall list
- View AR aging breakdown
- Generate charts from any metric
- Compare two time periods

**Write actions (HITL required for each):**
- Post insurance claims (single or batch)
- Appeal denied claims
- Book appointments into open slots
- Reschedule existing appointments
- Cancel appointments
- Assign recall patients to outbound call list
- Generate and post daysheet
- Generate month-close packet
- Post journal entries to QuickBooks

**For each write action, the flow must be:**
1. User asks the copilot to do something ("post claim 4473")
2. Agent proposes the action with details (claim #4473, patient Lee K, $2,100, carrier Delta Dental)
3. HITL approval card appears with Approve / Edit / Deny buttons
4. User clicks Approve → action executes → confirmation shown
5. User clicks Deny → nothing happens → card shows denied

If ANY of these flows is broken, fix it. Test each one by typing the command into the copilot and going through the full flow.

---

## ORDER OF EXECUTION

Do these in order — each builds on the previous:

1. Fix login redirect (5 min) — Critical Fix 1
2. Fix seed data amounts and date distribution (30 min) — Critical Fix 13 + Fix 4
3. Fix status bar language (5 min) — Critical Fix 6  
4. Remove all engineering/debug text from UI (15 min) — Critical Fix 3 + Fix 12
5. Fix copilot to actually work without Sarvam (2 hours) — Critical Fix 11
6. Fix dashboard KPI display (30 min) — Critical Fix 4
7. Fix schedule gaps and time marker (30 min) — Critical Fix 2 + Fix 5
8. Fix nav icons and grouping (20 min) — Critical Fix 7
9. Fix Command K to be a command palette (30 min) — Critical Fix 8
10. Fix copilot button styling (10 min) — Critical Fix 9
11. Fix Claims/Patients/Reports/Settings pages (1 hour) — Critical Fix 10
12. Fix all chatbot action flows (1 hour) — Critical Fix 15
13. Fix marketing page (30 min) — Critical Fix 14

After all fixes: open EVERY page in the browser. Click EVERY button. Ask the copilot 15 different questions. Verify every number is real. Verify every action works end-to-end.

Write results to docs/FIX_STATUS.md. When done: "ALL 15 CRITICAL FIXES COMPLETE — verified in browser."

Begin with Critical Fix 1. Open apps/web/app/login/LoginClient.tsx and change the redirect.