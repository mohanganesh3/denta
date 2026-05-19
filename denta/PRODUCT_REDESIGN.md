# PRODUCT_REDESIGN.md — Design This App Like a Billion-Dollar Product

> Paste into Codex desktop app as a Local thread. This is the COMPLETE redesign.
> This replaces ALL previous plans. Start fresh. Think like a founder.

---

## THE PROBLEM WE'RE SOLVING (read this before writing ANY code)

A dental practice producing $800,000/year loses 10-15% — that's $80,000 to $120,000 — to invisible revenue leaks every year. Not because they're bad dentists. Because:

- **$30,000-$60,000/year** lost to improper insurance verification (claims denied because coverage lapsed, pre-auth wasn't obtained, wrong policy info)
- **$50,000-$100,000/year** lost to billing errors (wrong CDT codes, missed charges, procedures completed but never posted to the ledger)
- **$30,000/year** lost to unworked denied claims (denials that nobody follows up on and eventually get written off)
- **$15,000-$25,000/year** lost to unfilled schedule gaps (cancellations and no-shows that nobody calls to fill)
- **$10,000-$20,000/year** lost to recall patients who never come back (patients due for cleanings who drift away because nobody called them)

The office manager knows all this. She's drowning in it. She spends 60% of her day on tasks that are repetitive, data-lookup-heavy, and follow predictable rules — exactly the kind of work an AI agent should do.

**Denta's thesis:** An AI agent that watches your practice data 24/7, catches every leak the moment it happens, and does the admin work — so the dentist can do dentistry and the office manager can do patient care instead of paperwork.

**Jack Beecher's exact words:** "The future of dentistry is dental, not administrative."

---

## WHO USES THIS (three real people, not personas)

### Sara Chen, DDS — Solo Practice Owner
- 48 years old, has run her practice for 15 years
- Uses Dentrix (which she hates but is locked into)
- Her office manager quit 3 months ago; she's doing admin herself until she hires a replacement
- She has 3 seconds of patience per screen. If something isn't obvious, she closes the tab
- She wants ONE thing: "Tell me if I'm making money or losing money, and fix the problems I don't have time to fix"
- She does NOT want: dashboards she has to interpret, settings she has to configure, features she has to learn

### Marcus Rodriguez — DSO Operations Director
- 35 years old, manages 4 dental locations
- Lives in spreadsheets; exports data from 4 different Dentrix instances and manually combines them
- He wants: one screen that shows all 4 locations side-by-side, with the PROBLEMS highlighted (not the successes)
- He asks questions like: "Why is Location 3 collecting less this month?" and needs a SPECIFIC answer, not a chart

### Priya Patel — Treatment Coordinator / Office Manager
- 28 years old, has been at the practice 4 years
- She runs the recall list, follows up on denied claims, schedules patients, verifies insurance, and handles all patient communication
- She does 50+ repetitive tasks per day that follow the same pattern every time
- She wants: "Do the thing I was going to do anyway, but faster, and don't make mistakes"

---

## THE PRODUCT (designed for these three people)

### Core Principle: The Agent Does the Work, Not the Dashboard

The dashboard is not the product. **The agent is the product.** The dashboard is just the surface where the agent shows you what it found and asks for permission to act.

Every screen in the app has ONE purpose: show the user what the agent discovered and let them approve the agent's proposed actions.

This means:
- The dashboard doesn't just SHOW production numbers — it shows "you're $1,400 below target, I found 4 patients who can fill your gaps, approve?"
- The claims page doesn't just LIST claims — it shows "these 4 denied claims are losing you $6,800, I drafted appeal letters, approve?"
- The schedule doesn't just DISPLAY appointments — it shows "2 cancellations, 3 recall patients scored and ready to call, approve?"
- The reports page doesn't just GENERATE reports — it shows "month is closed, 23 journal entries ready for QuickBooks, approve?"

**Every screen = data + agent insight + one-click action.**

---

## EVERY SCREEN, DESIGNED FROM THE PRODUCT THESIS

### Screen 1: LOGIN

```
┌─────────────────────────────────────────┐
│                                         │
│              [Denta logo]               │
│                                         │
│     Sign in to your practice            │
│                                         │
│     Email    [__________________]       │
│     Password [__________________]       │
│                                         │
│     [Sign in]                           │
│                                         │
│     Forgot password?                    │
│                                         │
└─────────────────────────────────────────┘
```

Nothing else. No marketing. No features list. Clean. → redirects to /dashboard.

### Screen 2: DASHBOARD (the most important screen)

The dashboard answers ONE question: **"How is my practice doing, and what should I do about it?"**

```
┌──────┬────────────────────────────────────────────┬──────────────────┐
│ Nav  │ MAIN                                       │ AGENT PANEL      │
│      │                                            │                  │
│ 🏠   │ Good morning, Sara.                        │ 🤖 Denta AI      │
│ 📅   │ Tuesday, May 19. Here's what matters:      │                  │
│ 👥   │                                            │ "You're $1,400   │
│ 📋   │ ┌── YOUR MONEY ──────────────────────────┐ │ below target.    │
│ 🔄   │ │                                        │ │ I found 4 recall │
│ 📊   │ │  $8,200        96.2%        $1,400     │ │ patients who     │
│ 📦   │ │  produced      collected    GAP ⚠      │ │ can fill the     │
│ 💰   │ │  of $9,600     of target    to close   │ │ 10:30 and 2:15   │
│ 🎙   │ │  target        98%                     │ │ slots."          │
│ ⚙    │ │                                        │ │                  │
│      │ │  [██████████░░] 85% of daily target     │ │ [Fill gaps →]    │
│      │ └────────────────────────────────────────┘ │                  │
│      │                                            │ ─────────────── │
│      │ ┌── PROBLEMS TO FIX ─────────────────────┐ │                  │
│      │ │                                        │ │ "4 denied claims │
│      │ │  ⚠ 4 denied claims         $6,800     │ │ worth $6,800.    │
│      │ │    Delta Dental, 60+ days              │ │ I drafted appeal │
│      │ │    [Draft appeals →]                   │ │ letters."        │
│      │ │                                        │ │                  │
│      │ │  ⚠ 2 cancellations today               │ │ [Review appeals] │
│      │ │    10:30 AM (Op 1) + 2:15 PM (Op 2)   │ │                  │
│      │ │    [Find fill patients →]              │ │ ─────────────── │
│      │ │                                        │ │                  │
│      │ │  ⚠ 3 unverified insurance              │ │ "3 patients      │
│      │ │    tomorrow's patients, not verified   │ │ tomorrow haven't │
│      │ │    [Verify now →]                      │ │ been verified.   │
│      │ │                                        │ │ Want me to       │
│      │ └────────────────────────────────────────┘ │ check?"          │
│      │                                            │                  │
│      │ ┌── PROVIDER PRODUCTION ─────────────────┐ │ [Verify →]       │
│      │ │ Dr. Patel    $3,200 ████████           │ │                  │
│      │ │ Dr. Kim      $2,450 ██████             │ │ ─────────────── │
│      │ │ Hyg. Torres  $1,380 ████               │ │                  │
│      │ │ Hyg. Adams   $1,170 ███                │ │ [Ask anything]   │
│      │ └────────────────────────────────────────┘ │ [________________]│
│      │                                            │ [Send]           │
│      │ ┌── THIS WEEK ───────────────────────────┐ │                  │
│      │ │ Mon $9,400 ✓  Tue $8,200 ◉  Wed —     │ │                  │
│      │ │ Week target: $48,000                   │ │                  │
│      │ └────────────────────────────────────────┘ │                  │
└──────┴────────────────────────────────────────────┴──────────────────┘
```

**Key design decisions:**
- The greeting uses the dentist's NAME and TODAY'S DATE — not "Dashboard"
- "YOUR MONEY" section shows production + collection + GAP in one line. The GAP is the most important number — it's the money being lost today
- "PROBLEMS TO FIX" is the centerpiece. Not a chart. Not a KPI grid. A list of PROBLEMS with one-click ACTIONS. Each problem links to the agent
- Provider production is a simple ranked list, not a complex chart
- The week strip shows trajectory
- The agent panel on the right is ALREADY talking — it opens with a proactive insight, not "Ask a question"
- Every CTA ("Fill gaps →", "Draft appeals →", "Verify now →") sends a command to the agent

**What's NOT on the dashboard:**
- No "Last 30 days vs provider target" chart header — too technical
- No "sum(ledger payment rows) divided by net production" — never
- No "MTD / QTD / YTD" toggle pills — the default is today + MTD, that's what matters
- No "Command K" button — it's a keyboard shortcut, not a UI element
- No "Ask Copilot" button — the agent is always there on the right

### Screen 3: SCHEDULE

The schedule answers: **"What does today look like, where are the holes, and who can fill them?"**

```
┌──────┬────────────────────────────────────────────┬──────────────────┐
│ Nav  │ Tuesday, May 19                [← →]       │ AGENT PANEL      │
│      │                                            │                  │
│      │ ┌─────────┬──────────────┬──────────────┐  │ "2 gaps today.   │
│      │ │ Time    │ Op 1 (Patel) │ Op 2 (Torres)│  │ I scored 6       │
│      │ │         │              │              │  │ recall patients. │
│      │ │ 8:00    │ ██ Johnson   │ ██ Garcia    │  │ Top: Maria G     │
│      │ │         │ Crown prep   │ Prophy       │  │ ($340, 78%       │
│      │ │         │ $1,240       │ $180         │  │ likely to book)" │
│      │ │ 8:30    │ ██           │ ██           │  │                  │
│      │ │ 9:00    │ ██ Lee       │ ██ Rivera    │  │ [Call Maria →]   │
│      │ │         │ Root canal   │ SRP          │  │ [See all 6 →]    │
│      │ │         │ $980         │ $320         │  │                  │
│      │ │ 9:30    │ ██           │ ██           │  │ ─────────────── │
│      │ │ 10:00   │ ██ Park      │ ██ Chen      │  │                  │
│      │ │ 10:30   │ ░░ OPEN     │ ██ Adams     │  │ Today's          │
│      │ │         │ 60 min       │              │  │ production:      │
│      │ │         │ ~$450 if     │              │  │ $8,200 / $9,600  │
│      │ │         │ filled       │              │  │ (85%)            │
│      │ │ 11:00   │ ██ Wilson    │ ██ Brown     │  │                  │
│      │ │ ...     │              │              │  │ Filling both     │
│      │ │ 2:00    │ ██ Davis     │ ░░ OPEN     │  │ gaps would add   │
│      │ │ 2:15    │              │ 45 min       │  │ ~$790            │
│      │ │         │              │ ~$340 if     │  │                  │
│      │ │         │              │ filled       │  │ [________________]│
│      │ │ 2:30    │ ██ Miller    │ ██ Taylor    │  │ [Send]           │
│      │ └─────────┴──────────────┴──────────────┘  │                  │
└──────┴────────────────────────────────────────────┴──────────────────┘
```

**Key design decisions:**
- Appointments show patient name + procedure + dollar amount (not just name)
- OPEN slots show duration + estimated value if filled — this creates urgency
- The agent panel immediately shows fill candidates, not "I can see schedule gaps"
- Click an OPEN slot → agent proposes a specific patient to fill it → HITL approve → booked
- The red "now" line is the actual current time, not hardcoded
- 15-25 appointments visible (from properly seeded data), not 1 appointment and 20 "available" rows

### Screen 4: CLAIMS

The claims page answers: **"Where is my money stuck, and how do I get it back?"**

```
┌──────┬────────────────────────────────────────────┬──────────────────┐
│ Nav  │ Claims                                     │ AGENT PANEL      │
│      │                                            │                  │
│      │ ┌── MONEY AT RISK ───────────────────────┐ │ "You have        │
│      │ │ $6,800 denied  $18,200 aging 60+       │ │ $6,800 in denied │
│      │ │ 4 claims       12 claims               │ │ claims. All from │
│      │ │ [Appeal all →]  [Follow up →]          │ │ Delta Dental.    │
│      │ └────────────────────────────────────────┘ │ Common reason:   │
│      │                                            │ missing X-rays.  │
│      │ [All] [Ready to post] [Submitted] [Denied] │ I can draft      │
│      │ [Paid] [Appealed]                          │ appeals with the │
│      │                                            │ X-ray attachments│
│      │ ┌──┬────────┬──────────┬────────┬────────┐ │ included."       │
│      │ │☐ │ #4473  │ Lee, K   │ $2,100 │🔴 Denied│ │                  │
│      │ │  │        │ Dr. Patel│ Delta  │ 64 days│ │ [Draft appeals]  │
│      │ ├──┼────────┼──────────┼────────┼────────┤ │                  │
│      │ │☐ │ #4481  │ Park, J  │ $1,680 │🔴 Denied│ │ ─────────────── │
│      │ │  │        │ Dr. Kim  │ Delta  │ 58 days│ │                  │
│      │ ├──┼────────┼──────────┼────────┼────────┤ │ 18 claims ready  │
│      │ │☐ │ #4489  │ Chen, W  │ $940   │🔴 Denied│ │ to post ($34K).  │
│      │ │  │        │ Dr. Patel│ Delta  │ 52 days│ │                  │
│      │ ├──┼────────┼──────────┼────────┼────────┤ │ [Post all ready] │
│      │ │☐ │ #4502  │ Adams, R │ $2,080 │🔴 Denied│ │                  │
│      │ │  │        │ Dr. Kim  │ Delta  │ 48 days│ │ [________________]│
│      │ └──┴────────┴──────────┴────────┴────────┘ │ [Send]           │
│      │                                            │                  │
│      │ [✓ Select all] [Post selected] [Appeal]    │                  │
└──────┴────────────────────────────────────────────┴──────────────────┘
```

**Key design decisions:**
- "MONEY AT RISK" at the top — not a summary table, a dollar amount of what's being lost
- Agent panel immediately explains WHY claims are denied and suggests the FIX (not just "you have denied claims")
- Each claim row shows enough to make a decision: number, patient, amount, carrier, age
- Status uses colored dots, not text
- Batch actions at the bottom: select → post or appeal → agent handles it → HITL → done
- Click a claim → detail drawer with line items, CDT codes, denial reason, EOB, timeline

### Screen 5: RECALL

The recall page answers: **"Which patients should we call, in what order, and what's the potential revenue?"**

```
┌──────┬────────────────────────────────────────────┬──────────────────┐
│ Nav  │ Recall — 38 patients due                   │ AGENT PANEL      │
│      │                                            │                  │
│      │ ┌── REVENUE OPPORTUNITY ─────────────────┐ │ "38 patients due │
│      │ │ $52,400 in unscheduled treatment       │ │ for recall.      │
│      │ │ from 38 recall patients                │ │ If you book 60%, │
│      │ │ If booked at 60% rate: ~$31,440        │ │ that's ~$31K in  │
│      │ └────────────────────────────────────────┘ │ production."     │
│      │                                            │                  │
│      │ Sorted by: [Score ▾] [Value ▾] [Overdue ▾] │ [Call top 10 →]  │
│      │                                            │                  │
│      │ ┌──┬───────────────┬────────┬──────┬─────┐ │ ─────────────── │
│      │ │☐ │ Garcia, Maria │ $3,400 │ 0.78 │ 4mo │ │                  │
│      │ │  │ Crown #14     │ crown  │ score│ due │ │ Top candidate:   │
│      │ ├──┼───────────────┼────────┼──────┼─────┤ │ Maria Garcia     │
│      │ │☐ │ Johnson, Mike │ $2,100 │ 0.72 │ 3mo │ │ Crown #14, $3,400│
│      │ │  │ Bridge #18-20 │ prosth │      │     │ │ "Patient asked   │
│      │ ├──┼───────────────┼────────┼──────┼─────┤ │ about pricing    │
│      │ │☐ │ Rivera, Sofia │ $1,800 │ 0.69 │ 5mo │ │ last visit"      │
│      │ │  │ SRP quad 2    │ perio  │      │     │ │                  │
│      │ └──┴───────────────┴────────┴──────┴─────┘ │ [Call Maria →]   │
│      │                                            │                  │
│      │ [✓ Select all] [Run outbound calls]        │ [________________]│
│      │                                            │ [Send]           │
└──────┴────────────────────────────────────────────┴──────────────────┘
```

**Key design decisions:**
- "REVENUE OPPORTUNITY" at the top — not "38 patients due", but "$52,400 in unscheduled treatment"
- Score column shows the probability of booking (0.78 = 78% chance)
- Treatment type and value shown inline — the coordinator needs this to prioritize
- Agent panel shows clinical context: "Patient asked about pricing last visit" — this helps the caller personalize the conversation
- "Run outbound calls" → voice agent calls selected patients via WebRTC simulation

### Screen 6: REPORTS

```
┌──────┬────────────────────────────────────────────┬──────────────────┐
│ Nav  │ Reports                                    │ AGENT PANEL      │
│      │                                            │                  │
│      │ ┌── TODAY ────────────────────────────────┐ │ "Ready to close  │
│      │ │ Daysheet for May 19, 2026              │ │ out the day?     │
│      │ │                                        │ │ I'll generate the│
│      │ │ Production:  $9,420                    │ │ daysheet and     │
│      │ │ Collections: $8,890                    │ │ prepare the      │
│      │ │ Adjustments: -$340                     │ │ deposit."        │
│      │ │ Write-offs:  -$190                     │ │                  │
│      │ │ Net deposit: $8,890                    │ │ [Generate →]     │
│      │ │                                        │ │                  │
│      │ │ [Generate PDF] [Post deposit to QBO]   │ │ ─────────────── │
│      │ └────────────────────────────────────────┘ │                  │
│      │                                            │ May close:       │
│      │ ┌── THIS MONTH ──────────────────────────┐ │ $142,800 produced│
│      │ │ Month-close for May 2026               │ │ $136,200 collected│
│      │ │                                        │ │ 23 JEs ready for │
│      │ │ Production:  $142,800                  │ │ QuickBooks       │
│      │ │ Collections: $136,200  (95.4%)         │ │                  │
│      │ │ Overhead:    $86,400   (63.4%) ⚠       │ │ [Close month →]  │
│      │ │                                        │ │                  │
│      │ │ Provider compensation:                 │ │ [________________]│
│      │ │ Dr. Patel  $68,400  (48% of production)│ │ [Send]           │
│      │ │ Dr. Kim    $42,100  (29%)              │ │                  │
│      │ │ Hygienists $32,300  (23%)              │ │                  │
│      │ │                                        │ │                  │
│      │ │ [Build month-close packet]             │ │                  │
│      │ │ [Post 23 JEs to QuickBooks] ← HITL     │ │                  │
│      │ └────────────────────────────────────────┘ │                  │
└──────┴────────────────────────────────────────────┴──────────────────┘
```

### Screen 7: INVENTORY (Pipeline Preview)

```
┌──────┬────────────────────────────────────────────┬──────────────────┐
│ Nav  │ Inventory                    [Pipeline]    │ AGENT PANEL      │
│      │                                            │                  │
│      │ ┌── YOUR SUPPLY SPENDING ─────────────────┐│ "I don't have    │
│      │ │ Last 90 days from QuickBooks:           ││ live inventory   │
│      │ │                                         ││ counts yet —     │
│      │ │ Patterson Dental    $4,820  ████        ││ that needs a     │
│      │ │ Henry Schein        $2,100  ██          ││ barcode scanner  │
│      │ │ Midwest Dental      $1,340  █           ││ or manual count. │
│      │ │                                         ││                  │
│      │ │ Your reorder cadence: ~31 days          ││ But I can see    │
│      │ │ Last order: 22 days ago                 ││ you spent $8,260 │
│      │ │                                         ││ on supplies in   │
│      │ │ [Draft reorder →]                       ││ the last 90 days.│
│      │ └─────────────────────────────────────────┘│ Your average     │
│      │                                            │ reorder is every │
│      │ ┌── WHAT'S COMING ───────────────────────┐ │ 31 days. You're  │
│      │ │ Par-level tracking                     │ │ 9 days away."   │
│      │ │ Auto-reorder drafts                    │ │                  │
│      │ │ Usage-based forecasting                │ │ [Draft reorder]  │
│      │ │                                        │ │                  │
│      │ │ These features need a barcode scanner  │ │ [________________]│
│      │ │ integration. We're building it.        │ │ [Send]           │
│      │ └────────────────────────────────────────┘ │                  │
└──────┴────────────────────────────────────────────┴──────────────────┘
```

**The honest preview is USEFUL.** It shows real QBO vendor spend data. The agent uses what it HAS (purchase history) to give value even without live inventory counts. And it's honest about what it can't do yet.

### Screen 8: VOICE

```
┌──────┬────────────────────────────────────────────┬──────────────────┐
│ Nav  │ Voice Agent                                │ AGENT PANEL      │
│      │                                            │                  │
│      │ ┌── CALL QUEUE ──────────────────────────┐ │ Transcript       │
│      │ │                                        │ │ (live stream)    │
│      │ │ 1. Garcia, Maria — recall, crown #14   │ │                  │
│      │ │    Score: 0.78  Value: $3,400          │ │ 🤖: "Hi Maria,  │
│      │ │    [📞 Calling...]                     │ │ this is Denta    │
│      │ │                                        │ │ calling from     │
│      │ │ 2. Johnson, Mike — recall, bridge      │ │ Dr. Chen's       │
│      │ │    Score: 0.72  Value: $2,100          │ │ office..."       │
│      │ │    [Queued]                            │ │                  │
│      │ │                                        │ │ 👤: "Oh hi, yes │
│      │ │ 3. Rivera, Sofia — recall, SRP         │ │ I've been meaning│
│      │ │    Score: 0.69  Value: $1,800          │ │ to call..."      │
│      │ │    [Queued]                            │ │                  │
│      │ └────────────────────────────────────────┘ │ 🤖: "We have an  │
│      │                                            │ opening Tuesday  │
│      │ ┌── CONTROLS ────────────────────────────┐ │ at 2:15. Would   │
│      │ │                                        │ │ that work?"      │
│      │ │ [🔴 Take over]  [⏭ Skip]  [⏸ Pause]  │ │                  │
│      │ │                                        │ │ ─────────────── │
│      │ │ Call status: Active  Duration: 1:23    │ │ [Book 2:15 →]   │
│      │ │ Agent confidence: 0.92                 │ │ (HITL approval)  │
│      │ │                                        │ │                  │
│      │ └────────────────────────────────────────┘ │ [________________]│
│      │                                            │ [Send]           │
└──────┴────────────────────────────────────────────┴──────────────────┘
```

### Screen 9: MARKETING HOME (sells the AGENT, not the dashboard)

```
┌──────────────────────────────────────────────────────────────────────┐
│ Denta    [Product]  [Pricing]  [Blog]  [About]         [Sign in]   │
├──────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Your practice is losing $80,000 a year                             │
│  to admin work that should be automatic.                            │
│                                                                     │
│  Denta is an AI agent that watches your practice data,              │
│  catches every revenue leak, and does the fix —                     │
│  so you can do dentistry.                                           │
│                                                                     │
│  [See it work →]    [Sign up free →]                                │
│                                                                     │
│  ┌─── REAL PRODUCT SCREENSHOT ─────────────────────────────────┐    │
│  │ (actual screenshot of dashboard with agent panel showing    │    │
│  │  "You're $1,400 below target. I found 4 patients to fill") │    │
│  └─────────────────────────────────────────────────────────────┘    │
│                                                                     │
│  Connected to:  [Open Dental]  [QuickBooks]  [Gusto]               │
│                                                                     │
├──────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  What Denta catches that you're missing                             │
│                                                                     │
│  ┌─ DENIED CLAIMS ────┐  ┌─ SCHEDULE GAPS ────┐                    │
│  │ $30K/year lost to  │  │ $25K/year lost to  │                    │
│  │ unworked denials.  │  │ unfilled chairs.   │                    │
│  │ Denta drafts the   │  │ Denta scores recall│                    │
│  │ appeal letter and  │  │ patients and calls │                    │
│  │ attaches the X-ray.│  │ them for you.      │                    │
│  └────────────────────┘  └────────────────────┘                    │
│                                                                     │
│  ┌─ BILLING ERRORS ───┐  ┌─ RECALL DROP-OFF ──┐                    │
│  │ $50K/year lost to  │  │ $20K/year lost to  │                    │
│  │ missed charges and │  │ patients who never │                    │
│  │ wrong codes. Denta │  │ come back. Denta   │                    │
│  │ catches unposted   │  │ calls them before  │                    │
│  │ procedures daily.  │  │ they forget.       │                    │
│  └────────────────────┘  └────────────────────┘                    │
│                                                                     │
├──────────────────────────────────────────────────────────────────────┤
│  "Show me last month's P&L"                                         │
│                                                                     │
│  [ANIMATED DEMO: agent answering with real tool calls, streaming    │
│   tokens, SQL execution, chart generation, citation — NOT static]   │
│                                                                     │
├──────────────────────────────────────────────────────────────────────┤
│  Pricing: Free forever (solo) | Pro $149/mo | Custom for DSOs       │
├──────────────────────────────────────────────────────────────────────┤
│  About | Team | Blog | Careers | Legal | © 2026 Denta              │
└──────────────────────────────────────────────────────────────────────┘
```

**The hero isn't "Know your practice." It's "Your practice is losing $80,000 a year."** That's the emotional hook. The feature cards show DOLLAR AMOUNTS of what's being lost — not abstract feature descriptions.

---

## THE AGENT: WHAT IT CAN DO (everything the user can do, plus more)

The agent is wired into EVERY screen. It can:

**Information (instant, no approval):**
- Answer any KPI question with real data and citations
- Compare any two time periods
- Explain why a metric changed ("collection rate dropped because of 8 denied Delta Dental claims")
- Show any patient's full history
- Show any provider's scorecard
- Find schedule gaps and score fill candidates
- Show AR aging with specific follow-up actions
- Generate the morning huddle briefing
- Answer complex multi-hop questions ("which hygienist collected the most on Dr. Patel's patients?")

**Actions (HITL approval required):**
- Post insurance claims (single or batch)
- Draft and submit claim appeals (with denial reason analysis)
- Book appointments into open slots
- Reschedule appointments
- Cancel appointments
- Generate daysheet PDF
- Build month-close packet
- Post journal entries to QuickBooks
- Post deposits to QuickBooks
- Initiate outbound voice calls to recall patients
- Assign recall patients to call queue

**Proactive (agent initiates, not user):**
- Morning brief: production gap, cancellations, recall candidates, insurance issues
- Cancellation detected: immediately scores fill candidates
- Claim denied: immediately drafts appeal
- End of day: offers to generate daysheet and deposit
- Monday morning: weekly AR summary + production trend
- Month-end: offers to close the month

---

## IMPLEMENTATION: PASTE THIS INTO CODEX

Start from the existing codebase. Keep: auth, database, seed, API endpoints, LangGraph agent code from REAL_AGENT.md. Redesign: every React component, every page layout, every piece of copy, the copilot panel behavior, the proactive messages.

Order:
1. Rewrite `/dashboard` to match the "Good morning, Sara" design above
2. Rewrite the agent panel to show proactive messages on page load (calls /api/agent/proactive)
3. Rewrite `/schedule` to show appointments with procedure names + dollar amounts + realistic gaps
4. Rewrite `/claims` with "MONEY AT RISK" header and batch actions
5. Rewrite `/recall` with "REVENUE OPPORTUNITY" header and scored patients
6. Rewrite `/reports` with today's daysheet + month-close
7. Rewrite `/inventory` and `/payroll` with honest preview that shows real QBO data
8. Rewrite `/voice` with call queue and live transcript
9. Rewrite marketing home with "$80,000 a year" hero and dollar-amount feature cards
10. Fix the seed data so every page shows a busy, realistic practice (20+ appointments, 50+ claims, real dollar amounts)
11. Wire every "→" CTA to actually send a command to the agent and trigger the real workflow
12. Test every end-to-end workflow: fill gap, post claims, appeal denied, generate daysheet, close month

After each screen: open in the in-app browser, look at it, and ask: "Would Sara Chen trust this?" If not, fix it.

This is not a dashboard. This is not a chatbot. This is an AI agent that runs a dental practice. Build it like one.

Begin with the dashboard. Rewrite apps/web/app/dashboard/DashboardClient.tsx.