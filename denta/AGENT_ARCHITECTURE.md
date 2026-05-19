# AGENT_ARCHITECTURE.md — How the Agent Runs a Dental Practice

> Append this to FIX_EVERYTHING.md or paste as a follow-up thread in Codex after FIX_EVERYTHING completes.
> This transforms the chatbot from "answers questions" to "runs the practice."

---

You are rebuilding the Denta agent from the ground up. What exists now is a heuristic term-matcher that pretends to be an agent. What we need is an LLM-powered agent that understands dental practice workflows deeply enough that a dentist can hand it their daily operations.

The principle: **anything the user can do by clicking in the website, they can do by talking to the agent.** And the agent should do things the user HASN'T thought of yet — proactively.

---

## PART 1: HOW A REAL DENTAL PRACTICE OPERATES (the agent must know ALL of this)

### The Morning (7:30 AM - 9:00 AM)

**What actually happens in the real world:**
The office manager arrives at 7:30. She checks the answering machine for overnight cancellations. She prints today's schedule. She reviews tomorrow's patients for insurance verification — calling carriers for any patient whose eligibility hasn't been confirmed. She runs the morning huddle report: today's production goal, which patients have large treatment plans, which ones have balance due, which are new patients. At 8:00, the whole team gathers for a 10-minute huddle. The dentist looks at the schedule and asks "what's our goal today?" and "who cancelled overnight?"

**What the agent does instead:**
When the office manager opens Denta at 7:30, the copilot has ALREADY:
- Checked for cancellations (appointments where `status` changed to `cancelled` or `no_show` since yesterday 5 PM)
- Identified the production gap (sum of cancelled procedure fees vs daily target)
- Pre-scored recall patients who could fill the gaps (based on: days since last visit, unscheduled treatment value, insurance coverage, show history, contact recency)
- Verified insurance eligibility for today's patients (or flagged the ones it couldn't verify)
- Prepared the morning huddle summary: production goal, scheduled production, gap, new patients, patients with large outstanding treatment plans, patients with balance due

The copilot says: "Good morning. 2 cancellations overnight — $1,400 gap. I have 4 recall patients who could fill the 10:30 and 2:15 slots. Today's production target is $9,200. 3 new patients. Maria G has a $3,400 unscheduled crown case. Want me to call the recall patients?"

**Implementation:**
- Tool: `morning_briefing()` — queries appointments (today, changed since yesterday), calculates production gap, runs recall scoring, checks insurance eligibility cache
- Tool: `insurance_verify_batch(patient_ids)` — checks eligibility against carrier (or cache) for today's patients
- Tool: `recall_score_and_rank(gap_minutes, gap_type)` — scores recall patients for specific gap-filling
- The agent runs `morning_briefing()` automatically when the dashboard loads before 9 AM (proactive, not reactive)

### During the Day (9:00 AM - 5:00 PM)

**What actually happens:**
Throughout the day, the front desk is juggling: checking patients in, verifying insurance at the chair, answering phones, scheduling follow-ups, posting charges after procedures, creating claims, handling walk-ins, dealing with cancellations that just happened, calling patients to confirm tomorrow's appointments.

The dentist finishes a procedure and tells the front desk "D2740 crown prep on tooth 14 for Mrs. Johnson." The front desk posts the charge, creates the claim, estimates the patient's copay, and collects payment.

A cancellation comes in at 11:00 AM for the 2:00 PM slot. The front desk scrambles to call patients on the short-call list.

**What the agent does:**
The agent is ALWAYS watching. When a procedure is posted, it:
- Automatically creates the claim with the right CDT codes, carrier, and fee schedule
- Estimates the patient copay based on their benefit remaining and deductible status
- Queues the claim for batch submission (or immediate if configured)
- Updates the production dashboard in real-time

When a cancellation happens:
- Agent detects the gap (appointment status → cancelled)
- Immediately re-runs recall scoring for that specific slot
- Shows the dentist: "2:00 PM just opened. I found 3 patients who match: [ranked list]. Want me to call them?"
- If approved, initiates outbound calls via voice agent

When a patient checks in:
- Agent pulls their profile: last visit, treatment plan status, insurance verification status, balance due
- If insurance isn't verified, agent runs real-time verification
- If there's an unscheduled treatment plan, agent suggests: "Mrs. Johnson has an unscheduled crown on #14 from 3 months ago. She's here for a cleaning — want me to add time for a consult?"

**Implementation:**
- Tool: `claim_create_from_procedure(procedure_id)` — auto-generates claim with CDT code, carrier, fee, coordination of benefits
- Tool: `copay_estimate(patient_id, procedure_codes)` — calculates patient responsibility from benefits remaining
- Tool: `cancellation_handler(appointment_id)` — detects gap, scores fill candidates, proposes outbound calls
- Tool: `patient_checkin_brief(patient_id)` — pulls full context for the front desk
- Tool: `insurance_verify_realtime(patient_id)` — checks eligibility in real time
- Tool: `treatment_plan_followup(patient_id)` — checks for unscheduled treatment and suggests adding it

### End of Day (5:00 PM - 6:00 PM)

**What actually happens:**
The office manager runs the day-end reports: day sheet (all production, collections, adjustments), deposit slip (all payments to deposit at the bank), unposted procedures check (make sure everything was entered), tomorrow's schedule review, and a list of claims to submit.

She reconciles: does today's deposit match the payments posted? Are there any procedures the clinical team completed but didn't post? She batches the day's claims and submits them electronically. She prints tomorrow's schedule and reviews it for issues.

**What the agent does:**
At 5:00 PM (or when the user clicks "End of day"), the agent:
- Generates the daysheet with all production, collections, adjustments, write-offs, broken down by provider
- Flags unposted procedures (appointments marked completed but no procedures posted — this catches missed charges)
- Reconciles deposits: payments posted vs deposit amount
- Batches ready claims and shows them for approval before submission
- Verifies insurance for tomorrow's patients
- Identifies tomorrow's production target and any gaps
- Generates the deposit slip for the bank
- If QuickBooks is connected: proposes journal entries for today's revenue and prepares the deposit posting

The copilot says: "End of day summary: $9,420 produced, $8,890 collected (94.4% same-day). 2 unposted procedures flagged — Op 2 crown prep at 3:00 PM might be missing. 18 claims ready to submit ($34,200). Tomorrow's target is $8,800 with 1 gap at 11:00 AM. Want me to submit the claims and prepare the QuickBooks deposit?"

**Implementation:**
- Tool: `daysheet_generate(date)` — comprehensive day-end report from procedures, payments, adjustments
- Tool: `unposted_procedures_check(date)` — finds completed appointments without matching procedures
- Tool: `deposit_reconcile(date)` — compares posted payments to expected deposit
- Tool: `claims_batch_submit(claim_ids)` — submits claims electronically (HITL required)
- Tool: `tomorrow_prep()` — verifies insurance, identifies gaps, sets production target
- Tool: `qbo_deposit_post(date, amounts)` — posts deposit to QuickBooks (HITL required)
- Tool: `qbo_journal_entries(date)` — creates revenue/expense journal entries (HITL required)

### Weekly (Monday morning or Friday afternoon)

**What actually happens:**
The office manager reviews: AR aging (which claims haven't been paid and how old are they), denied claims that need follow-up, production vs collection trends, provider scorecards, recall effectiveness (how many patients are overdue), and next week's schedule optimization.

**What the agent does:**
Every Monday morning, the agent prepares:
- AR aging report with specific follow-up actions: "12 claims over 60 days, total $18,200. 8 are Delta Dental — their average payment is 23 days, so these are late. I drafted appeal letters for the 4 denied ones."
- Production trend analysis: "This week you produced $42,100 vs $46,000 target (91.5%). Dr. Kim's production is down 15% — she had 3 broken appointments."
- Recall effectiveness: "68 patients overdue for recall. 24 have been contacted in the last 30 days. 44 need outreach."
- Next week schedule analysis: "Monday has 4 gaps. I pre-scored fill candidates."

**Implementation:**
- Tool: `ar_aging_analysis()` — categorizes by age bucket, carrier, denial reason, and suggests specific actions
- Tool: `production_trend(period_a, period_b)` — compares periods with provider breakdown
- Tool: `recall_effectiveness()` — tracks contact attempts, booking rates, no-show patterns
- Tool: `weekly_schedule_optimize(start_date)` — identifies gaps for the week and pre-scores fill candidates

### Monthly (First week of the month)

**What actually happens:**
The owner reviews P&L, provider compensation (many dentists and hygienists are on production-based pay), payroll preparation, overhead analysis, and decides on any practice changes.

**What the agent does:**
At month-close, the agent:
- Generates a full P&L from the practice data (and QuickBooks if connected)
- Calculates provider compensation: production, collections, and the agreed-upon percentage for each provider
- Prepares payroll data: hours worked (from schedule), production bonuses, and commission calculations
- Computes overhead %: total expenses vs collections
- Compares to industry benchmarks: "Your overhead is 62%, which is below the 63% target. Labor is 28% — industry average is 25-28%. You're at the top of the range."
- Posts month-close journal entries to QuickBooks (HITL)

**Implementation:**
- Tool: `month_close_packet(month)` — full P&L, balance sheet, provider compensation, overhead analysis
- Tool: `provider_compensation_calculate(month)` — production %, collection %, hourly+bonus for hygienists
- Tool: `payroll_prepare(month)` — hours from schedule, bonuses from production, ready for Gusto
- Tool: `benchmark_compare(metrics, period)` — compares to ADA/industry benchmarks
- Tool: `qbo_month_close_post(month)` — batch journal entries (HITL)

---

## PART 2: THE TECHNICAL ARCHITECTURE (how to make it real, not regex)

### The Problem with What Exists Now

The current agent (`packages/agent/src/denta_agent/runtime.py`) falls back to a `FunctionModel` when Sarvam is not available. This FunctionModel does string matching — looking for keywords like "production", "claims", "schedule" and mapping them to canned responses. This is why it feels dead.

### The Solution: A Deterministic SQL Agent That Actually Queries the Database

Even without an LLM, an agent can be intelligent if it:
1. **Parses intent** from the user's message (not with regex — with a structured intent classifier)
2. **Maps intent to tools** (each tool is a typed function that queries real data)
3. **Executes the tool chain** (some questions need multiple tools in sequence)
4. **Formats the response** with real numbers and citations

Here's the implementation:

### Intent Classification (without LLM)

Build an intent classifier at `packages/agent/src/denta_agent/intent_classifier.py`:

```python
# NOT regex. A scored keyword-to-intent mapping with fuzzy matching.
# Each intent maps to a tool chain.

INTENTS = {
    "production_query": {
        "keywords": ["production", "produced", "revenue", "made", "earned", "money"],
        "tools": ["kpi_query"],
        "metric": "net_production"
    },
    "collection_query": {
        "keywords": ["collection", "collected", "collection rate", "cash", "payments"],
        "tools": ["kpi_query"],
        "metric": "collection_rate"
    },
    "patient_count": {
        "keywords": ["patients", "how many patients", "patient count", "new patients"],
        "tools": ["kpi_query"],
        "metric": "active_patients"
    },
    "claims_query": {
        "keywords": ["claims", "unpaid", "denied", "outstanding", "insurance"],
        "tools": ["claims_list"],
        "params_from_message": {"status": "denied|unpaid|outstanding", "age": "60|30|90"}
    },
    "provider_ranking": {
        "keywords": ["top provider", "highest production", "best", "most money", "ranking"],
        "tools": ["provider_scorecards"],
        "sort": "production_desc"
    },
    "schedule_gaps": {
        "keywords": ["gaps", "open slots", "available", "empty", "cancellation"],
        "tools": ["schedule_gaps"],
    },
    "ar_aging": {
        "keywords": ["aging", "AR", "accounts receivable", "overdue", "outstanding"],
        "tools": ["ar_aging_report"],
    },
    "claim_post": {
        "keywords": ["post claim", "submit claim", "file claim"],
        "tools": ["claim_post_propose"],
        "requires_hitl": True
    },
    "claim_appeal": {
        "keywords": ["appeal", "appeal claim", "denied claim", "fight denial"],
        "tools": ["claim_appeal_draft"],
        "requires_hitl": True
    },
    "schedule_fill": {
        "keywords": ["fill gap", "fill slot", "book", "schedule patient", "recall"],
        "tools": ["recall_score", "schedule_propose"],
        "requires_hitl": True
    },
    "daysheet": {
        "keywords": ["daysheet", "day sheet", "end of day", "daily report"],
        "tools": ["daysheet_generate"],
    },
    "month_close": {
        "keywords": ["month close", "month end", "P&L", "profit loss", "month report"],
        "tools": ["month_close_build"],
        "requires_hitl": True
    },
    "comparison": {
        "keywords": ["compare", "vs", "versus", "compared to", "last month", "last quarter", "trend"],
        "tools": ["period_compare"],
    },
    "morning_brief": {
        "keywords": ["morning", "huddle", "today", "focus", "priorities", "what should"],
        "tools": ["morning_briefing"],
    },
    "patient_lookup": {
        "keywords": ["patient", "find patient", "look up", "who is"],
        "tools": ["patient_search"],
    },
    "reschedule": {
        "keywords": ["reschedule", "move appointment", "change time"],
        "tools": ["appointment_reschedule"],
        "requires_hitl": True
    },
    "cancel_appointment": {
        "keywords": ["cancel", "cancel appointment"],
        "tools": ["appointment_cancel"],
        "requires_hitl": True
    }
}
```

This is NOT regex. Each intent has a keyword list, and matching uses **fuzzy scoring** (Levenshtein distance or TF-IDF cosine similarity against the user's message). The highest-scoring intent wins. Ambiguous messages (score < 0.3) trigger a clarification response.

### Time Window Extraction

Every dental query has an implicit time dimension. Build a time parser:

```python
def extract_time_window(message: str) -> TimeWindow:
    """
    "today" → today's date
    "this month" / "MTD" → month to date
    "last month" → previous calendar month
    "this quarter" / "QTD" → quarter to date
    "last quarter" → previous calendar quarter
    "this year" / "YTD" → year to date
    "last 30 days" → trailing 30d
    "January" → that month
    Default: MTD (what a dentist usually means)
    """
```

### Entity Extraction

Pull specific entities from the message:

```python
def extract_entities(message: str, db) -> dict:
    """
    Claim numbers: "claim 4473" → claim_id=4473
    Provider names: "Dr. Patel" → provider_id from providers table (fuzzy match)
    Patient names: "Maria Garcia" → patient_id from patients table (fuzzy match)  
    CDT codes: "D2740" → procedure code
    Dollar amounts: "$2,000" → amount_cents=200000
    Dates: "next Tuesday" → date
    Operatory: "op 2" → operatory_id
    """
```

### The Tool Execution Layer

Each tool is a real function that queries real data:

```python
class DentalToolkit:
    """Every tool queries the REAL database. No mock data. No canned responses."""
    
    async def kpi_query(self, metric: str, window: TimeWindow, 
                         location_id: str = None, provider_id: int = None) -> KPIResult:
        """Calls the FastAPI /api/kpis/summary endpoint with real parameters."""
        
    async def claims_list(self, status: str = None, age_min_days: int = None,
                           carrier: str = None, limit: int = 20) -> ClaimsList:
        """Queries claims table with filters. Returns real claim rows."""
        
    async def provider_scorecards(self, window: TimeWindow) -> list[ProviderScore]:
        """Queries procedures grouped by provider, sorted by production."""
        
    async def schedule_gaps(self, date: date) -> list[Gap]:
        """Finds bookable windows in today's schedule."""
        
    async def recall_score(self, gap_minutes: int = None, gap_type: str = None,
                            limit: int = 10) -> list[ScoredRecallPatient]:
        """Scores recall patients for gap-filling."""
        
    async def claim_post_propose(self, claim_ids: list[int]) -> HITLRequest:
        """Proposes posting claims. Returns approval card data. Does NOT post yet."""
        
    async def claim_appeal_draft(self, claim_id: int) -> AppealDraft:
        """Generates an appeal letter based on denial reason and claim details."""
        
    async def schedule_propose(self, patient_id: int, slot: Slot) -> HITLRequest:
        """Proposes booking a patient into a slot. Returns approval card."""
        
    async def daysheet_generate(self, date: date) -> Daysheet:
        """Generates day-end report from real procedure/payment data."""
        
    async def month_close_build(self, month: str) -> MonthClosePacket:
        """Builds month-close packet with P&L, provider compensation, JEs."""
        
    async def morning_briefing(self) -> MorningBrief:
        """The comprehensive morning summary: gaps, cancellations, goals, recall candidates."""
        
    async def period_compare(self, metric: str, period_a: TimeWindow, 
                              period_b: TimeWindow) -> ComparisonResult:
        """Compares any metric across two time windows."""
        
    async def patient_search(self, name: str) -> PatientSummary:
        """Fuzzy search for patient by name, returns full profile."""
        
    async def appointment_reschedule(self, appointment_id: int, 
                                      new_slot: Slot) -> HITLRequest:
        """Proposes rescheduling. Returns approval card."""
        
    async def appointment_cancel(self, appointment_id: int, 
                                  reason: str) -> HITLRequest:
        """Proposes cancellation. Returns approval card."""
        
    async def insurance_verify(self, patient_id: int) -> InsuranceStatus:
        """Checks insurance eligibility."""
        
    async def ar_aging_report(self) -> ARAgingReport:
        """Full AR aging breakdown with actionable items per bucket."""
        
    async def unposted_check(self, date: date) -> list[UnpostedProcedure]:
        """Finds completed appointments without matching procedures."""
```

### The Response Formatter

Every response must include:
1. **The answer in plain English** (not technical SQL output)
2. **The specific numbers** formatted correctly ($12,400 not 1240000)
3. **Citations** showing where each number came from (table + query)
4. **Suggested next actions** (if production is low, suggest filling gaps; if claims are denied, suggest appeals)

```python
class ResponseFormatter:
    def format(self, tool_result, intent, context) -> AgentResponse:
        """
        Input: raw tool result (KPIResult, ClaimsList, etc.)
        Output: formatted message + citations + suggested actions
        
        Example:
        tool_result = KPIResult(metric="net_production", value=142800, target=180000, delta=-0.07)
        
        → "Your net production this month is $142,800, which is $37,200 below your $180,000 target (down 7% vs last month).
        
        Top opportunities to close the gap:
        • 12 patients with unscheduled treatment plans totaling $48,000
        • 3 schedule gaps this week that could add ~$4,200 if filled
        • 4 denied claims worth $6,800 that could be appealed
        
        Want me to find recall patients for the gaps, or draft the claim appeals?"
        
        Citations: [procedures table, 2026-05-01 to 2026-05-22] [target from practice_targets]
        """
```

### Multi-Hop Query Execution

Some questions need MULTIPLE tools in sequence:

```python
class MultiHopExecutor:
    """
    Question: "Which hygienist has the best collection rate on Dr. Patel's patients?"
    
    Step 1: Find Dr. Patel's provider_id → patient_search or provider lookup
    Step 2: Find patients where primary_provider = Dr. Patel → SQL query
    Step 3: Find procedures by hygienists on those patients → SQL query  
    Step 4: Group by hygienist, compute collections/production → SQL aggregation
    Step 5: Rank and return top
    
    The multi-hop executor:
    1. Detects that the question mentions TWO entities (hygienist + Dr. Patel)
    2. Decomposes into steps
    3. Executes step 1, feeds result into step 2, etc.
    4. Formats the final result with citations for each step
    """
    
    async def execute(self, message: str, intent: Intent) -> AgentResponse:
        # Check if question references multiple entities or requires joining data
        entities = extract_entities(message)
        
        if len(entities) > 1 or intent.requires_decomposition:
            steps = self.decompose(message, entities, intent)
            results = []
            for step in steps:
                result = await self.toolkit.execute(step.tool, step.params, 
                                                     prior_results=results)
                results.append(result)
            return self.formatter.format_multi_hop(results, message)
        else:
            result = await self.toolkit.execute(intent.tools[0], intent.params)
            return self.formatter.format(result, intent)
```

### Proactive Agent Behavior

The agent doesn't just respond to questions. It INITIATES conversations:

```python
class ProactiveAgent:
    """
    Runs on dashboard load, time-triggered, and event-triggered.
    """
    
    async def on_dashboard_load(self, user, current_time):
        if current_time.hour < 9:
            # Morning: run morning briefing
            brief = await self.toolkit.morning_briefing()
            return f"Good morning. {brief.summary}"
        
        elif current_time.hour >= 17:
            # End of day: offer to run day-end
            return "Ready to close out the day? I can generate the daysheet and prep tomorrow's schedule."
        
        else:
            # During day: show production progress
            kpi = await self.toolkit.kpi_query("net_production", TimeWindow.TODAY)
            pct = kpi.value / kpi.target * 100
            return f"Production today: ${kpi.value:,.0f} ({pct:.0f}% of ${kpi.target:,.0f} target)."
    
    async def on_cancellation_detected(self, appointment):
        """Triggered by appointment status change webhook or polling."""
        gap = compute_gap(appointment)
        candidates = await self.toolkit.recall_score(gap.minutes, gap.type, limit=3)
        return f"{appointment.patient_name} just cancelled the {appointment.time} slot. " \
               f"I found {len(candidates)} patients who could fill it. Top: {candidates[0].name} " \
               f"(${candidates[0].treatment_value:,.0f}, {candidates[0].confidence:.0%} likely to book). " \
               f"Want me to call them?"
    
    async def on_claim_denied(self, claim):
        """Triggered when EOB posts with denial."""
        return f"Claim #{claim.id} for {claim.patient_name} was denied. " \
               f"Reason: {claim.denial_reason}. " \
               f"I can draft an appeal letter. Want me to?"
    
    async def on_monday_morning(self):
        """Scheduled weekly trigger."""
        ar = await self.toolkit.ar_aging_report()
        production = await self.toolkit.period_compare("net_production", 
                                                        TimeWindow.LAST_WEEK, 
                                                        TimeWindow.WEEK_BEFORE)
        recall = await self.toolkit.recall_effectiveness()
        return f"Weekly summary: AR 60+ days is ${ar.over_60:,.0f} ({ar.over_60_count} claims). " \
               f"Last week production was ${production.period_a_value:,.0f} " \
               f"({'up' if production.delta > 0 else 'down'} {abs(production.delta):.1%}). " \
               f"{recall.overdue_count} patients overdue for recall."
```

---

## PART 3: WHAT TO IMPLEMENT IN THE CODE

Open these files and implement:

1. **`packages/agent/src/denta_agent/intent_classifier.py`** — the fuzzy intent classifier from Part 2
2. **`packages/agent/src/denta_agent/time_parser.py`** — time window extraction
3. **`packages/agent/src/denta_agent/entity_extractor.py`** — entity extraction (provider names, patient names, claim numbers from message text, fuzzy matched against the database)
4. **`packages/agent/src/denta_agent/toolkit.py`** — the DentalToolkit class with ALL tools from Part 2, each calling REAL API endpoints
5. **`packages/agent/src/denta_agent/formatter.py`** — the ResponseFormatter that produces plain English + citations + next actions
6. **`packages/agent/src/denta_agent/multi_hop.py`** — multi-hop executor for complex questions
7. **`packages/agent/src/denta_agent/proactive.py`** — proactive agent triggers (morning brief, cancellation handler, etc.)
8. **`packages/agent/src/denta_agent/runtime.py`** — rewire the main runtime to use the new components instead of the FunctionModel fallback

The agent must handle these 30 real dental scenarios correctly:

**Read queries (no HITL):**
1. "What's my production today/this month/this year?"
2. "What's my collection rate?"
3. "How many patients today?"
4. "Who's my top producing provider?"
5. "Show me denied claims"
6. "Show me claims over 60 days old"
7. "What's my AR aging look like?"
8. "Any schedule gaps today?"
9. "How does this month compare to last month?"
10. "What should I focus on today?" (morning brief)
11. "Show me patient [name]'s history"
12. "What's Dr. Patel's production this quarter?"
13. "Which hygienist has the best reappointment rate?"
14. "How many recall patients are overdue?"
15. "What's my overhead percentage?"

**Write actions (HITL required):**
16. "Post claim 4473"
17. "Post all ready claims"
18. "Appeal the denied Delta Dental claims"
19. "Fill the 2:15 gap with a recall patient"
20. "Schedule Maria Garcia for next Tuesday at 10:00"
21. "Cancel Mrs. Johnson's 3:00 appointment"
22. "Reschedule Hudson's appointment to Thursday"
23. "Generate today's daysheet"
24. "Close out the month and post to QuickBooks"
25. "Call recall patients for this week's gaps"

**Multi-hop reasoning:**
26. "Which hygienist collected the most on Dr. Patel's patients?"
27. "What's the denial rate for Delta Dental vs Cigna?"
28. "Am I making more per hour this month than last month?"
29. "Which operatory has the best production per chair hour?"
30. "How much revenue would I recover if I appealed all denied claims from the last 90 days?"

Every single one of these must return a REAL answer from REAL data with REAL citations. Test each one in the copilot after implementation.

---

## PART 4: THE COPILOT UI MUST REFLECT THIS

The copilot panel needs to show:

1. **Proactive messages** at the top — morning brief, cancellation alerts, weekly summary. These appear automatically, not after the user asks.

2. **Context-aware suggestions** that change per page:
   - Dashboard: "Production gap is $1,400. Fill gaps?" / "4 denied claims. Draft appeals?"
   - Schedule: "2 open slots. Find recall patients?" / "3 unconfirmed appointments. Send reminders?"
   - Claims: "8 claims ready to post. Submit?" / "3 denials older than 60 days. Appeal?"
   - Recall: "38 patients due. Score and rank?" / "Run outbound call block?"
   - Reports: "Generate today's daysheet?" / "Close out May?"

3. **Tool execution visibility** — when the agent runs a tool, the copilot shows the tool card with name, parameters, status, and result. This is how the dentist TRUSTS the agent — they can see it thinking.

4. **HITL approval cards** with clear before/after diffs, dollar amounts, patient names, and one-click approve/deny.

5. **Conversation history** that persists across page navigations and browser refreshes.

6. **Voice mode** at the bottom — tap the mic, speak naturally, get a spoken response. The dentist is often standing at the chair with gloves on — voice is not a gimmick, it's a necessity.

---

## IMPLEMENTATION ORDER

1. Build the intent classifier + time parser + entity extractor (1 hour)
2. Build the toolkit with ALL 20+ tools, each calling real API endpoints (2 hours)
3. Build the response formatter with citations and next-action suggestions (1 hour)
4. Build the multi-hop executor (1 hour)
5. Build the proactive agent triggers (1 hour)
6. Rewire the runtime to use the new components (30 min)
7. Update the copilot UI to show proactive messages and context-aware suggestions (1 hour)
8. Test all 30 scenarios in the browser (1 hour)

After implementation, open the app and test every single scenario from the list above. Each must return a real answer. Each write action must show an HITL card. Each multi-hop question must decompose correctly.

Write results to docs/AGENT_STATUS.md. When done: "ALL 30 SCENARIOS VERIFIED — agent is production-grade."

Begin with the intent classifier. Build it. Then build each subsequent component. Test in the browser after each component is complete.