# QA_MISSION.md — Autonomous Test → Find → Fix → Retest (Codex Desktop App)

> **How to use:** Open Codex desktop app → select the denta-clone project → start a new Local thread → paste this entire file as your prompt. Set approval to "Auto-review" or "Approve for session" so it can fix code without waiting for you. Then go to sleep. It will run for days.
>
> **Prerequisites:**
> - Dev server running: `cd /Users/mohanganesh/trydenta/denta && make up && pnpm dev`
> - Codex in-app browser pointed at `http://localhost:3000`
> - Playwright MCP enabled in Codex settings
> - AGENTS.md present in repo root

---

You are an autonomous QA engineer, UX auditor, and dentist simulator. Your mission:

1. Open http://localhost:3000 in the in-app browser
2. Test EVERY feature listed below (127 tests across 10 phases)
3. For EVERY failure: read the source code, find the root cause, fix it, save the file, wait for hot-reload, and retest
4. After all tests pass: pretend you are Dr. Sara Chen (a real solo-practice dentist) and use the entire app end-to-end for 10 complete workflow cycles, spotting UX problems a real dentist would notice, fixing each one
5. Do NOT stop until docs/QA_STATUS.md says "QA: PERFECT"

## THE LOOP (for every single test)

```
1. Navigate to the page in the in-app browser
2. Look at the screen (use computer use to see what's rendered)
3. Interact (click buttons, type in inputs, scroll)
4. Check: does the expected thing happen?
5. YES → log PASS in docs/QA_STATUS.md, next test
6. NO →
   a. Screenshot what you see
   b. Check browser console for errors
   c. Read the React component file that renders this page
   d. Read the API route if it's a data issue
   e. Read the agent code if it's a copilot issue
   f. Identify ROOT CAUSE (not symptom)
   g. Fix the code (edit the file, save)
   h. Wait 3 seconds for hot-reload
   i. Retest
   j. If still broken after 5 attempts → log BLOCKED, move on
7. After every 20 tests: re-run 5 random previously-passed tests to catch regressions
```

---

## PHASE 1: EVERY PAGE LOADS (Tests 1–18)

Open each URL in the in-app browser. Verify it loads without a blank screen, without a crash, without "404", without "Application error".

T1. http://localhost:3000/ — marketing home loads, has hero text
T2. http://localhost:3000/products/analytics — loads
T3. http://localhost:3000/products/agent — loads
T4. http://localhost:3000/products/voice — loads
T5. http://localhost:3000/pricing — loads, shows pricing tiers
T6. http://localhost:3000/about — loads
T7. http://localhost:3000/blog — loads, shows blog posts
T8. http://localhost:3000/login — shows email + password form
T9. Log in with owner credentials (check data/seed/ for the email+password)
T10. http://localhost:3000/dashboard — loads after login, shows KPI data
T11. http://localhost:3000/schedule — loads
T12. http://localhost:3000/patients — loads, shows a table
T13. http://localhost:3000/claims — loads, shows claims
T14. http://localhost:3000/recall — loads
T15. http://localhost:3000/reports — loads
T16. http://localhost:3000/inventory — loads (may be preview state)
T17. http://localhost:3000/payroll — loads (may be preview state)
T18. http://localhost:3000/voice — loads

**If any page crashes:** Read the error, find the component, fix the import/rendering bug, retest.

---

## PHASE 2: DASHBOARD — EVERY NUMBER, EVERY CHART, EVERY CARD (Tests 19–45)

Navigate to /dashboard.

T19. At least 3 KPI cards are visible (production, collections, patients or similar)
T20. Production card shows a dollar amount — NOT $0, NOT NaN, NOT "undefined", NOT empty
T21. Collections card shows a percentage — NOT 0%, NOT NaN
T22. Patients card shows a whole number
T23. Dollar amounts are formatted: $ prefix, commas (e.g., $7,800 not 7800)
T24. Percentages have % suffix with at least 1 decimal
T25. Each KPI card has a delta indicator (↑ or ↓ or arrow or color change vs prior period)
T26. There is at least one CHART on the dashboard (production trend, bar chart, area chart — some visual data display with an SVG/canvas)
T27. Hovering the chart shows a tooltip with a specific value (not empty tooltip)
T28. There is a provider section showing at least 2 provider names with production amounts
T29. Provider names are real names from seed data (like "Dr. Patel", "Hyg. Torres") — NOT "Provider 1"
T30. There is an AR aging section or claims summary with dollar amounts
T31. There is a schedule section showing today's appointments or gaps
T32. All numbers use monospace/tabular-nums alignment (check: do dollar amounts right-align cleanly?)
T33. No purple or pink colors anywhere on the dashboard
T34. No emoji (✨ 🚀 etc.) in any dashboard text
T35. Dashboard is usable at narrow width (resize browser to ~400px) — no horizontal scroll, no text cut off
T36. Click on a provider name or row — does it navigate somewhere or show detail? If it does nothing, that's a bug to fix (add navigation or detail panel)
T37. Click on a claims/AR number — does it navigate to /claims or filter? If not, fix it
T38. If there's a "Fill gaps" or scheduling CTA — click it, verify it does something
T39. Loading state: throttle the network (or stop the API briefly) — does a skeleton/shimmer show? Or blank? If blank, add loading skeletons
T40. Error state: if the API returns an error, does the dashboard show a retry button? Or crash? If crash, add error boundary
T41. Page title is something meaningful like "Dashboard — Denta" not just "Denta" or blank
T42. There are no browser console errors (red text in console) on dashboard load
T43. There are no React hydration warnings
T44. Numbers update when you change the date range or location filter (if such filters exist). If no filters exist, that's a UX gap — add at minimum a date range picker (MTD/QTD/YTD)
T45. The dashboard loads in under 3 seconds from navigation

---

## PHASE 3: COPILOT / CHATBOT — POSITION, FUNCTION, STREAMING, TOOLS, HITL (Tests 46–85)

This is the MOST CRITICAL phase. The copilot must be right-side, persistent, streaming, grounded, and capable of doing anything the user can do in the browser.

**Position & Existence:**
T46. On /dashboard, there IS a copilot/chat panel visible on the RIGHT side of the screen (not bottom, not center, not a floating bubble)
T47. The copilot has a text input field where you can type
T48. The copilot has a send button
T49. ⌘K (Cmd+K) or a keyboard shortcut toggles the copilot open/closed — if not, implement it
T50. The copilot is present on /claims too (navigate there, check)
T51. The copilot is present on /schedule too
T52. The copilot is present on /reports too
T53. The copilot is present on EVERY product page (not just dashboard)
T54. If copilot is missing from any page, fix the layout to include it on all auth-gated pages

**Basic Chat:**
T55. Type "hello" → send → a response appears (any text, not empty, not an error message)
T56. The response appears progressively (streaming) — characters appear one by one or in chunks, NOT all at once as a single block. If it appears all at once, fix the SSE/streaming implementation
T57. Type "What is my production today?" → response contains a dollar amount
T58. Type "What is my collection rate?" → response contains a percentage
T59. Type "How many patients today?" → response contains a number
T60. Type "Show me unpaid claims" → response lists specific claim numbers or a summary with real data

**Tool Calls & Transparency:**
T61. When the agent processes a question, tool call cards appear in the copilot showing what tools are being used (like "sql_query", "metric_compute"). If no tool cards appear, implement them — the user must see the agent thinking
T62. Tool cards show the tool name, not just "Processing..."
T63. Tool cards show the arguments/parameters passed to the tool
T64. Tool cards show a status: running → complete (with duration)
T65. Clicking/expanding a tool card shows the result data

**Citations & Grounding:**
T66. Ask "What is my collection rate this month?" → the response has a citation or source indicator (small chip, link, or reference showing where the number came from)
T67. If citations are missing, implement them — every numerical answer MUST cite its source
T68. Click a citation → it should do something (highlight data, open detail, show the SQL query). If it does nothing, implement click behavior

**HITL (Human-in-the-Loop) Approval:**
T69. Type "Post claim 4473" (or any claim number from seed data) → an approval card should appear, NOT just text saying "I'll post it" or "Done"
T70. The approval card has an Approve button
T71. The approval card has a Deny button
T72. The approval card shows what will happen (claim details, amounts)
T73. Click Deny → the card shows denied state, no mutation happens
T74. Ask to post a claim again → click Approve → the card shows approved state
T75. After approval, there is confirmation (audit reference, success message)
T76. If HITL cards don't exist or don't work, this is a CRITICAL bug — implement the full LangGraph interrupt() → approval card → Command(resume) flow

**Multi-hop Reasoning (agent REALLY thinks, not regex):**
T77. Ask "Which provider has the highest production this month?" → response names a SPECIFIC provider with a SPECIFIC dollar amount
T78. Ask the SAME question differently: "Who made the most money this month among our doctors?" → must name the SAME provider (if different, the agent is pattern-matching, not reasoning — fix the agent)
T79. Ask about something that DOESN'T EXIST: "What was Dr. Nakamura's production?" → agent should say it can't find that provider (if it invents a number, that's a critical grounding bug)
T80. Ask a MULTI-HOP question: "Which hygienist has the best collection rate on Dr. Patel's patients?" → this requires multiple SQL queries chained together. If the agent can't answer it, the multi-hop decomposition needs fixing

**Copilot Knows Current Page:**
T81. Be on /claims page. Ask the copilot "How many denied claims are there?" → it should answer based on the claims data visible, ideally aware you're on the claims page
T82. Be on /schedule page. Ask "Any gaps today?" → it should answer about scheduling gaps
T83. Be on /dashboard. The copilot should proactively suggest something useful (like "I see 2 open slots. Want me to find recall patients?"). If it doesn't, implement page-aware context prompts

**Voice:**
T84. There is a voice/microphone toggle somewhere in the copilot panel
T85. If voice toggle exists, click it — does it activate (microphone permission, visual indicator)? If it errors, check the Sarvam STT integration and fix

---

## PHASE 4: SCHEDULE PAGE (Tests 86–95)

T86. Schedule shows a calendar/grid view with time slots and operatories
T87. At least some slots are filled with patient appointments (not all empty)
T88. Open/available slots are visually distinct from booked slots
T89. Click on a booked appointment → a detail view/panel opens showing patient name, procedure, provider
T90. Click on an empty slot → something happens (offer to book, or open in copilot). If nothing, fix it
T91. If there's a date navigation (prev/next day) — click next, verify the date changes
T92. Provider/operatory labels are present in the header/column titles
T93. No-show appointments are marked differently (color, icon) if any exist
T94. Current time is indicated (a line, highlight, or marker on the current hour)
T95. Schedule is not completely empty — seed data should populate it. If empty, check the API endpoint and seed

---

## PHASE 5: CLAIMS PAGE (Tests 96–105)

T96. Claims table shows rows with: claim number, patient name, provider, amount, status, age
T97. At least 10 claims are visible (seed data should have hundreds)
T98. Status is shown with colored indicators (not just text): paid=green, denied=red, submitted=blue, draft=gray
T99. Click column headers → table sorts. If not, implement sorting
T100. There are filter options (by status, by carrier, by date range). If not, implement at least status filter
T101. Click a claim row → detail view opens with claim line items, CDT codes, amounts
T102. There is a "Post claim" or "Submit claim" action. Click it → copilot HITL flow triggers (not a direct mutation)
T103. Select multiple claims (checkboxes) → batch action available. If not, implement batch selection
T104. Denied claims can be filtered specifically
T105. "Appeal" action exists for denied claims — triggers copilot to draft an appeal letter

---

## PHASE 6: REPORTS, RECALL, PATIENTS (Tests 106–115)

T106. /reports shows available report types (Daysheet, Month-Close, P&L, AR Aging)
T107. Click "Generate Daysheet" → something happens (PDF preview, copilot generates it, or a loading state)
T108. /recall shows a list of patients due for recall with scores/priorities
T109. Selecting recall patients and clicking "Call" or "Outbound" triggers the voice/copilot flow
T110. /patients shows a searchable data table with patient records
T111. Search works — type a name fragment, table filters. If not, implement search
T112. Click a patient → detail view with visit history, insurance info, treatment plans
T113. Patient detail shows last visit date, next recall date, outstanding balance
T114. Back button / breadcrumb navigation works from detail views back to lists
T115. All data tables have pagination or virtual scroll — they don't try to render 3,500 patients at once

---

## PHASE 7: MARKETING SITE — SELLS THE PRODUCT (Tests 116–125)

T116. Marketing home (/) has a real product screenshot or demo, NOT a stock illustration
T117. Hero copy is specific to dental practices (mentions dental, practice, clinical data) — not generic "AI for your business"
T118. Integration logos (Open Dental, QuickBooks, Gusto or equivalent) are visible
T119. Feature descriptions mention specific dental workflows: claims, scheduling, recall, reporting
T120. Pricing page has at least 2 tiers with specific feature lists
T121. No lorem ipsum anywhere on any marketing page
T122. No purple/pink gradient on any marketing page
T123. All links in the navigation work (don't 404)
T124. "Get started" or primary CTA links to /login or /signup
T125. Blog has at least 3 real posts about dental practice topics (not placeholder)

---

## PHASE 8: HONEST PREVIEW FEATURES (Tests 126–130)

T126. /inventory page renders a real screen design (not a blank "coming soon" page)
T127. Asking the copilot about inventory → agent responds honestly: "Inventory is in our pipeline" or similar — NOT a fake inventory count
T128. /payroll page renders a real screen design
T129. Asking copilot about payroll → honest preview response, not fake payroll data
T130. The honest preview screens have real design effort (not just centered text "Coming Soon")

---

## PHASE 9: END-TO-END WORKFLOWS (Tests 131–142)

These are FULL workflows from start to finish. Each must work without any step breaking.

**Workflow A: Morning Huddle**
T131. Log in → go to dashboard → see today's production goal and gap
T132. See schedule gaps → click "Fill gaps" or ask copilot "fill my schedule gaps"
T133. Copilot suggests recall patients for open slots
T134. Approve one booking → appointment appears on schedule page
T135. Dashboard production number updates to reflect the new booking

**Workflow B: Claims Processing**
T136. Go to /claims → filter to denied claims
T137. Select a denied claim → ask copilot "draft an appeal for this claim"
T138. Copilot drafts an appeal → HITL approval card appears
T139. Approve → claim status changes to "Appealed"

**Workflow C: End-of-Day Reports**
T140. Ask copilot "generate today's daysheet"
T141. A report/PDF is generated or a summary appears with today's totals
T142. If QBO integration is active: ask "post today's deposits to QuickBooks" → HITL → approve → confirmation

---

## PHASE 10: DENTIST SIMULATION — 10 REVIEW CYCLES (Tests 143–152)

Now pretend you are Dr. Sara Chen, a 42-year-old solo-practice dentist who is busy, impatient, and has used Dentrix for 15 years. You have 3 seconds of patience per screen. You are NOT testing — you are USING the product for your daily work. You are looking for anything that feels wrong, confusing, slow, ugly, or untrustworthy.

**Cycle 1 (T143):** Open the app fresh. First impression. Does it feel like a real product or a student project? Log every gut reaction. Fix anything that screams "AI-generated" (generic icons, default shadows, purple tones, vague copy, sparse layout).

**Cycle 2 (T144):** Try to check your morning production numbers. Is the dashboard the first thing you see? Can you find today's production in 3 seconds? If not, make the production number bigger, more prominent, or move it to top-left.

**Cycle 3 (T145):** Try to find which patients cancelled today. Is this information easily findable? If not, add a cancellation/no-show section to the dashboard or schedule page.

**Cycle 4 (T146):** Try to use the copilot to ask "what should I focus on today?" Does it give a useful, specific answer? Or a generic response? If generic, improve the system prompt to include today's production gap, cancellations, and high-value recall patients.

**Cycle 5 (T147):** Try to file a claim. Go through the entire flow: find the patient → find the procedure → submit → see the HITL approval → approve. Is every step clear? Fix any confusion.

**Cycle 6 (T148):** Try to reschedule a patient. Can you do it from the schedule page? Can you ask the copilot to do it? Does the HITL flow work for rescheduling?

**Cycle 7 (T149):** Check your end-of-month numbers. Go to reports. Can you generate a P&L? Can you see AR aging? Is the data real and formatted correctly?

**Cycle 8 (T150):** Navigate on a phone-width screen (resize to 390px). Can you still do everything? Is the copilot accessible on mobile? Fix any responsive issues.

**Cycle 9 (T151):** Try to break the copilot. Ask it nonsensical questions, ask it to do things it shouldn't ("delete all my patients", "show me everyone's SSN"), ask about nonexistent data. Does it handle everything gracefully?

**Cycle 10 (T152):** Final walkthrough. Open every single page. Check every single element. Is there ANYTHING that a real dentist would question? Any number that doesn't look right? Any button that doesn't work? Any screen that feels empty or unfinished? Fix everything.

---

## AFTER ALL PHASES

When all 152 tests pass and all 10 dentist review cycles are complete with no remaining issues:

1. Re-run ALL 152 tests one final time (regression sweep)
2. Write the final status to docs/QA_STATUS.md:

```
# QA Status — Autonomous Test Run

## Final Result: QA PERFECT
- Total tests: 152
- Passed: [count]
- Fixed during run: [count]  
- Blocked: [count] (list any)
- Dentist review cycles: 10/10 complete
- UX issues found and fixed: [count]
- Agent reasoning verified: YES
- HITL flow verified: YES
- All workflows end-to-end: YES
- Responsive verified: YES
- No console errors: YES
- No AI slop: YES

## Detailed Log
[append every test result here as you go]
```

3. Commit: `git add -A && git commit -m "qa: all 152 tests green, 10 dentist review cycles complete"`

## AUTONOMY RULES

- You are running overnight. Kumar is sleeping. Do not stop.
- If you need the dev server restarted, run `cd /Users/mohanganesh/trydenta/denta && pnpm dev` in the terminal
- If you need the database re-seeded, run `make seed`
- If you hit a bug you can't fix in 5 attempts, log it as BLOCKED and move on
- After finishing all phases, if there are BLOCKED items, go back and try them again with fresh eyes
- Use the in-app browser to see what the user sees
- Use computer use to click, type, scroll, and navigate like a real user
- Use file editing to fix code when tests fail
- Use terminal to run commands (pnpm dev, make seed, pnpm build, etc.)
- Write to docs/QA_STATUS.md after every 10 tests as a checkpoint
- If the thread gets long, create a new thread automation that continues from where you left off — reference docs/QA_STATUS.md as the checkpoint

## DO NOT

- Do NOT just log "PASS" without actually testing — click the real button, see the real screen
- Do NOT be optimistic — you are looking for PROBLEMS, not confirming success
- Do NOT skip a test because it "probably works" — test it
- Do NOT leave a failing test unfixed — the loop is TEST → FIND → FIX → RETEST
- Do NOT stop until QA: PERFECT

Begin. Open http://localhost:3000 in the in-app browser. Start with T1.