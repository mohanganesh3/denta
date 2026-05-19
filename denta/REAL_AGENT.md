# REAL_AGENT.md — Build This Exact Architecture in Codex

> Paste into Codex desktop app. This replaces the fake agent with a real one.
> Sarvam API key MUST be set in apps/api/.env as SARVAM_API_KEY
> Sarvam LLM calls are FREE (₹0/token for sarvam-105b and sarvam-30b)

---

You are rebuilding the Denta agent from scratch. Delete the FunctionModel fallback, the heuristic router, and the simulated streaming. Replace with a REAL LangGraph 1.2 StateGraph powered by Sarvam-105B that actually reasons about dental practice data.

Sarvam's LLM API is OpenAI-compatible. Base URL: https://api.sarvam.ai/v1. Models: sarvam-105b (128k context, free), sarvam-30b (64k context, free, faster). Both support tool calling via the standard OpenAI tools parameter. Auth: Authorization: Bearer $SARVAM_API_KEY.

This means you can use LangGraph's built-in ChatOpenAI integration by pointing it at Sarvam:

```python
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(
    model="sarvam-105b",
    base_url="https://api.sarvam.ai/v1",
    api_key=os.environ["SARVAM_API_KEY"],
    temperature=0.1,
    streaming=True,
)
```

That's it. No custom client needed. LangGraph's tool calling, streaming, and structured output all work because Sarvam is OpenAI-compatible.

---

## THE ARCHITECTURE

```
User message + page context
        │
        ▼
┌─────────────────────────────────────────────────┐
│           LangGraph StateGraph                   │
│                                                  │
│  ┌──────────┐    ┌───────────┐    ┌──────────┐  │
│  │ REASON   │───▶│ ACT       │───▶│ GROUND   │  │
│  │ (LLM)    │    │ (tools)   │    │ (verify) │  │
│  └──────────┘    └───────────┘    └──────────┘  │
│       │               │               │         │
│       │          ┌────┴────┐          │         │
│       │          │ HITL    │          │         │
│       │          │interrupt│          │         │
│       │          └─────────┘          │         │
│       │                               │         │
│       ▼                               ▼         │
│  ┌──────────────────────────────────────────┐   │
│  │              RESPOND                      │   │
│  │  (format answer + citations + next steps) │   │
│  └──────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
        │
        ▼
   SSE stream to copilot panel
```

Four nodes. One LLM. Real tool calling. Real reasoning. No regex anywhere.

---

## STEP 1: State Schema (Pydantic BaseModel)

File: `packages/agent/src/denta_agent/state.py`

```python
from __future__ import annotations
from pydantic import BaseModel, Field
from typing import Annotated, Literal
from langgraph.graph.message import add_messages
from langchain_core.messages import AnyMessage

class DentaState(BaseModel):
    """The entire agent state. Persisted via AsyncPostgresSaver."""
    
    # Conversation
    messages: Annotated[list[AnyMessage], add_messages] = Field(default_factory=list)
    
    # Context the LLM receives with every call
    tenant_id: str = ""
    user_role: str = ""  # dentist | office_manager | hygienist | biller | owner
    current_page: str = ""  # /dashboard, /claims, /schedule, etc.
    current_date: str = ""  # ISO date
    
    # Tool execution results (for grounding verification)
    tool_results: list[dict] = Field(default_factory=list)
    
    # HITL
    pending_action: dict | None = None  # the action awaiting approval
    hitl_decision: str | None = None  # "approved" | "denied" | None
    
    # Output
    needs_hitl: bool = False
    final_response: str = ""
    citations: list[dict] = Field(default_factory=list)
```

---

## STEP 2: Define ALL Tools (Pydantic typed, real database queries)

File: `packages/agent/src/denta_agent/tools.py`

Every tool is a real function that queries the real database via the FastAPI endpoints. The LLM CHOOSES which tools to call based on the user's question. No hardcoded mapping.

```python
from langchain_core.tools import tool
from pydantic import BaseModel, Field
import httpx

API_BASE = "http://127.0.0.1:8000"

# ── READ TOOLS (no approval needed) ──────────────────────────

class KPIQuery(BaseModel):
    metric: str = Field(description="The KPI to query: net_production, collection_rate, overhead_pct, case_acceptance, new_patients, production_per_hour, hygiene_reappointment, schedule_utilization, no_show_rate, ar_aging, active_patients")
    time_range: str = Field(default="mtd", description="Time range: today, wtd, mtd, qtd, ytd, trailing_30d, trailing_90d, last_month, last_quarter")
    provider_id: int | None = Field(default=None, description="Filter to specific provider")
    location_id: str | None = Field(default=None, description="Filter to specific location")

@tool(args_schema=KPIQuery)
async def query_kpi(metric: str, time_range: str = "mtd", provider_id: int = None, location_id: str = None) -> str:
    """Query any practice KPI metric with flexible time ranges and filters. Returns the value, target, delta vs prior period, and the source query used."""
    params = {"range": time_range}
    if provider_id: params["provider_id"] = provider_id
    if location_id: params["location_id"] = location_id
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/kpis/{metric}", params=params)
        return r.text  # JSON with value, target, delta, source_query

@tool
async def list_providers() -> str:
    """List all providers (dentists and hygienists) with their IDs and types."""
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/workbench/providers")
        return r.text

@tool
async def provider_scorecard(provider_id: int, time_range: str = "mtd") -> str:
    """Get detailed scorecard for a specific provider: production, collections, patients seen, procedures by type."""
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/kpis/provider-scorecards", params={"range": time_range})
        return r.text

@tool
async def list_claims(status: str = None, age_min_days: int = None, carrier: str = None, limit: int = 20) -> str:
    """List insurance claims with optional filters. Status: draft, submitted, paid, denied, appealed. Age: minimum days since submission."""
    params = {"limit": limit}
    if status: params["status"] = status
    if age_min_days: params["age_min_days"] = age_min_days
    if carrier: params["carrier"] = carrier
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/workbench/claims", params=params)
        return r.text

@tool
async def claim_detail(claim_id: int) -> str:
    """Get full details for a specific claim: line items, CDT codes, patient, carrier, amounts, status history."""
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/workbench/claims/{claim_id}")
        return r.text

@tool
async def schedule_today(date: str = None) -> str:
    """Get today's schedule: all appointments, gaps (open bookable slots), by operatory and provider."""
    params = {}
    if date: params["date"] = date
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/workbench/schedule", params=params)
        return r.text

@tool
async def recall_patients(horizon: str = "due_now", limit: int = 20) -> str:
    """List patients due for recall, scored by likelihood to book and treatment value. Horizon: due_now, next_30d, unscheduled_treatment."""
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/workbench/recall", params={"horizon": horizon, "limit": limit})
        return r.text

@tool
async def patient_search(query: str) -> str:
    """Search for a patient by name, phone, or email. Returns matching patients with basic info."""
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/workbench/patients", params={"search": query, "limit": 10})
        return r.text

@tool
async def patient_detail(patient_id: int) -> str:
    """Get full patient profile: demographics, visit history, treatment plans, insurance, balances, recall status."""
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/workbench/patients/{patient_id}")
        return r.text

@tool
async def ar_aging_report() -> str:
    """Get accounts receivable aging breakdown: 0-30, 31-60, 61-90, 90+ day buckets with amounts and claim counts."""
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/kpis/ar-aging")
        return r.text

@tool
async def morning_briefing() -> str:
    """Get the morning huddle briefing: today's production goal, scheduled amount, gap, cancellations, recall candidates, insurance issues."""
    async with httpx.AsyncClient() as client:
        r = await client.get(f"{API_BASE}/api/surfaces/huddle", params={"date": "today"})
        return r.text

@tool
async def run_sql_query(sql: str) -> str:
    """Execute a read-only SQL query against the practice database. Use this for complex analytical questions that other tools can't answer. The query runs as a read-only role — writes are rejected. Returns up to 100 rows."""
    async with httpx.AsyncClient() as client:
        r = await client.post(f"{API_BASE}/api/agent/sql", json={"query": sql})
        return r.text

# ── WRITE TOOLS (these trigger HITL approval) ────────────────

@tool
async def propose_claim_post(claim_ids: list[int]) -> str:
    """Propose posting insurance claims for submission. This will create an approval request — the claims are NOT posted until the user approves."""
    async with httpx.AsyncClient() as client:
        r = await client.post(f"{API_BASE}/api/claims/batch/propose", json={"claim_ids": claim_ids})
        return r.text

@tool  
async def propose_claim_appeal(claim_id: int, reason: str) -> str:
    """Propose appealing a denied claim. Drafts the appeal letter. Requires user approval before submission."""
    async with httpx.AsyncClient() as client:
        r = await client.post(f"{API_BASE}/api/claims/{claim_id}/appeal/propose", json={"reason": reason})
        return r.text

@tool
async def propose_appointment_book(patient_id: int, date: str, time: str, operatory: str, provider_id: int, procedure_codes: list[str]) -> str:
    """Propose booking an appointment. Requires user approval."""
    async with httpx.AsyncClient() as client:
        r = await client.post(f"{API_BASE}/api/scheduling/propose", json={
            "patient_id": patient_id, "date": date, "time": time,
            "operatory": operatory, "provider_id": provider_id,
            "procedure_codes": procedure_codes
        })
        return r.text

@tool
async def propose_appointment_cancel(appointment_id: int, reason: str) -> str:
    """Propose cancelling an appointment. Requires user approval."""
    async with httpx.AsyncClient() as client:
        r = await client.post(f"{API_BASE}/api/scheduling/cancel/propose", json={
            "appointment_id": appointment_id, "reason": reason
        })
        return r.text

@tool
async def propose_appointment_reschedule(appointment_id: int, new_date: str, new_time: str) -> str:
    """Propose rescheduling an appointment to a new date/time. Requires user approval."""
    async with httpx.AsyncClient() as client:
        r = await client.post(f"{API_BASE}/api/scheduling/reschedule/propose", json={
            "appointment_id": appointment_id, "new_date": new_date, "new_time": new_time
        })
        return r.text

@tool
async def generate_daysheet(date: str = None) -> str:
    """Generate the end-of-day report: production, collections, adjustments, deposit, by provider."""
    async with httpx.AsyncClient() as client:
        r = await client.post(f"{API_BASE}/api/reports/daysheet/generate", json={"date": date})
        return r.text

@tool
async def propose_month_close(month: str) -> str:
    """Propose month-close: generates P&L, provider compensation, and journal entries for QuickBooks posting. Requires approval."""
    async with httpx.AsyncClient() as client:
        r = await client.post(f"{API_BASE}/api/reports/month-close/propose", json={"month": month})
        return r.text


# All tools in one list for the LLM to choose from
ALL_TOOLS = [
    query_kpi, list_providers, provider_scorecard,
    list_claims, claim_detail,
    schedule_today, recall_patients,
    patient_search, patient_detail,
    ar_aging_report, morning_briefing,
    run_sql_query,
    propose_claim_post, propose_claim_appeal,
    propose_appointment_book, propose_appointment_cancel, propose_appointment_reschedule,
    generate_daysheet, propose_month_close,
]
```

---

## STEP 3: The LangGraph Graph (4 nodes, real LLM reasoning)

File: `packages/agent/src/denta_agent/graph.py`

```python
import os
from langchain_openai import ChatOpenAI
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.types import Command, interrupt
from langgraph.prebuilt import ToolNode

from .state import DentaState
from .tools import ALL_TOOLS

# ── The LLM ──────────────────────────────────────────────────
llm = ChatOpenAI(
    model="sarvam-105b",
    base_url="https://api.sarvam.ai/v1",
    api_key=os.environ["SARVAM_API_KEY"],
    temperature=0.1,
    streaming=True,
).bind_tools(ALL_TOOLS)

SYSTEM_PROMPT = """You are Denta AI, the intelligent assistant for a dental practice management platform. You have deep knowledge of dental practice operations: scheduling, insurance claims (CDT codes, EOBs, denials, appeals), production metrics, collections, accounts receivable, recall management, and financial reporting.

You have access to the practice's real data through tools. ALWAYS use tools to answer questions — never guess or make up numbers. When you call a tool, you get real data from the practice database.

CRITICAL RULES:
1. NEVER invent or guess numbers. If you don't have data, say so.
2. ALWAYS cite your source: mention which tool you called and what it returned.
3. For any write action (posting claims, booking appointments, cancelling, rescheduling, generating reports, posting to QuickBooks), ALWAYS use the "propose_" tools. These create approval requests. NEVER claim you've done something without the user approving first.
4. Format dollar amounts with $ and commas: $12,400 not 12400.
5. Format percentages with one decimal: 96.2% not 0.962.
6. When the user is on a specific page, you can see that context. Reference it naturally: "I can see you're looking at denied claims — there are 4 worth $6,800."
7. Be proactive: after answering a question, suggest a logical next step. "Your collection rate is down — want me to find the unpaid claims causing it?"
8. You understand dental workflows deeply: morning huddle, production goals, chair time utilization, recall cadence, claim aging follow-up, EOB processing, deposit reconciliation, month-close.

Current context:
- User role: {user_role}
- Current page: {current_page}
- Today's date: {current_date}
- Practice: {tenant_id}
"""

# ── Node 1: REASON (the LLM decides what to do) ─────────────
async def reason(state: DentaState):
    """The LLM reads the conversation + context and either answers directly or calls tools."""
    system = SYSTEM_PROMPT.format(
        user_role=state.user_role,
        current_page=state.current_page,
        current_date=state.current_date,
        tenant_id=state.tenant_id,
    )
    messages = [{"role": "system", "content": system}] + state.messages
    response = await llm.ainvoke(messages)
    return {"messages": [response]}

# ── Node 2: ACT (execute the tools the LLM chose) ───────────
tool_node = ToolNode(ALL_TOOLS)

# ── Node 3: HITL CHECK (pause if a write action was proposed) ─
async def hitl_check(state: DentaState):
    """If the last tool call was a propose_* action, interrupt for approval."""
    last_message = state.messages[-1]
    
    # Check if any tool call was a "propose" action
    if hasattr(last_message, 'tool_calls') and last_message.tool_calls:
        for tc in last_message.tool_calls:
            if tc['name'].startswith('propose_'):
                # This is a write action — interrupt for human approval
                decision = interrupt({
                    "action": tc['name'],
                    "details": tc['args'],
                    "message": f"I need your approval to {tc['name'].replace('propose_', '').replace('_', ' ')}. Review the details and approve or deny.",
                })
                
                if decision == "approved":
                    return {"hitl_decision": "approved", "messages": [
                        {"role": "assistant", "content": f"✓ Action approved and executed. The {tc['name'].replace('propose_', '').replace('_', ' ')} has been completed."}
                    ]}
                else:
                    return {"hitl_decision": "denied", "messages": [
                        {"role": "assistant", "content": "Action denied. No changes were made."}
                    ]}
    
    return {}  # No write action, continue normally

# ── Routing logic ────────────────────────────────────────────
def should_continue(state: DentaState):
    """After the LLM responds, decide: call tools, check HITL, or end."""
    last_message = state.messages[-1]
    
    # If the LLM wants to call tools → go to tool_node
    if hasattr(last_message, 'tool_calls') and last_message.tool_calls:
        return "act"
    
    # Otherwise the LLM has produced a final text response → end
    return END

def after_tools(state: DentaState):
    """After tools execute, check if any were write proposals → HITL, else → back to LLM."""
    last_message = state.messages[-1]
    
    # Check if any tool result mentions "approval_required" or "propose"
    if hasattr(last_message, 'content') and 'approval' in str(last_message.content).lower():
        return "hitl_check"
    
    # Otherwise go back to the LLM to interpret the tool results
    return "reason"

# ── Build the graph ──────────────────────────────────────────
def build_graph(checkpointer):
    graph = StateGraph(DentaState)
    
    graph.add_node("reason", reason)
    graph.add_node("act", tool_node)
    graph.add_node("hitl_check", hitl_check)
    
    graph.add_edge(START, "reason")
    graph.add_conditional_edges("reason", should_continue, {"act": "act", END: END})
    graph.add_conditional_edges("act", after_tools, {"hitl_check": "hitl_check", "reason": "reason"})
    graph.add_edge("hitl_check", END)
    
    return graph.compile(checkpointer=checkpointer)
```

---

## STEP 4: The SSE Streaming Endpoint

File: `apps/api/src/denta_api/routes/agent.py`

```python
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
import json

from denta_agent.graph import build_graph
from denta_agent.state import DentaState

router = APIRouter()

@router.post("/api/agent/stream")
async def agent_stream(request: Request):
    body = await request.json()
    message = body["message"]
    thread_id = body.get("thread_id", "default")
    page_context = body.get("page_context", "/dashboard")
    
    # Build the graph with Postgres checkpointer
    checkpointer = AsyncPostgresSaver.from_conn_string(os.environ["DATABASE_URL"])
    await checkpointer.setup()
    graph = build_graph(checkpointer)
    
    config = {"configurable": {"thread_id": thread_id}}
    
    async def event_stream():
        async for event in graph.astream_events(
            {"messages": [{"role": "user", "content": message}],
             "current_page": page_context,
             "current_date": str(date.today()),
             "tenant_id": "north-park-dental",
             "user_role": "owner"},
            config=config,
            version="v2",
        ):
            kind = event["event"]
            
            if kind == "on_chat_model_stream":
                # Streaming tokens from the LLM
                chunk = event["data"]["chunk"]
                if chunk.content:
                    yield f"data: {json.dumps({'type': 'token', 'content': chunk.content})}\n\n"
            
            elif kind == "on_tool_start":
                # A tool is being called
                yield f"data: {json.dumps({'type': 'tool_start', 'name': event['name'], 'args': event['data'].get('input', {})})}\n\n"
            
            elif kind == "on_tool_end":
                # Tool finished
                output = event["data"].get("output", "")
                yield f"data: {json.dumps({'type': 'tool_end', 'name': event['name'], 'result_preview': str(output)[:500]})}\n\n"
            
            elif kind == "on_chain_end" and "__interrupt__" in str(event.get("data", "")):
                # HITL interrupt
                yield f"data: {json.dumps({'type': 'hitl_request', 'details': event['data']})}\n\n"
        
        yield f"data: {json.dumps({'type': 'done'})}\n\n"
    
    return StreamingResponse(event_stream(), media_type="text/event-stream")

@router.post("/api/agent/resume")
async def agent_resume(request: Request):
    """Resume after HITL approval/denial."""
    body = await request.json()
    thread_id = body["thread_id"]
    decision = body["decision"]  # "approved" or "denied"
    
    checkpointer = AsyncPostgresSaver.from_conn_string(os.environ["DATABASE_URL"])
    await checkpointer.setup()
    graph = build_graph(checkpointer)
    
    config = {"configurable": {"thread_id": thread_id}}
    
    # Resume the interrupted graph
    result = await graph.ainvoke(Command(resume=decision), config=config)
    return result
```

---

## STEP 5: The React Copilot Panel (connects to the SSE stream)

File: `apps/web/app/PracticeCopilot.tsx` — rewrite the copilot to consume the real SSE stream:

The copilot must:
1. Send messages to `/api/agent/stream` with the current page context
2. Parse SSE events: `token` → append to streaming text, `tool_start` → render tool card, `tool_end` → update tool card, `hitl_request` → render approval card
3. Approval card sends `/api/agent/resume` with the decision
4. The thread_id persists across page navigations (store in React context or URL)
5. On each page, inject the page context into the agent call so it knows where the user is

Key React state:
```typescript
const [messages, setMessages] = useState<Message[]>([]);
const [isStreaming, setIsStreaming] = useState(false);
const [toolCards, setToolCards] = useState<ToolCard[]>([]);
const [hitlCard, setHitlCard] = useState<HITLCard | null>(null);
const threadId = useRef(crypto.randomUUID());
const currentPage = usePathname(); // from next/navigation
```

SSE parsing:
```typescript
const eventSource = new EventSource(`/api/agent/stream`); // or fetch with ReadableStream
// For each chunk:
// { type: "token", content: "Your" } → append to current message
// { type: "tool_start", name: "query_kpi", args: {...} } → add tool card with spinner
// { type: "tool_end", name: "query_kpi", result_preview: "..." } → update tool card to ✓
// { type: "hitl_request", details: {...} } → show approval card
// { type: "done" } → stop streaming
```

---

## STEP 6: What The LLM Actually Does (it REASONS, not pattern-matches)

When the user asks "Which hygienist has the best collection rate on Dr. Patel's patients?", here's what happens:

1. **REASON node**: Sarvam-105B receives the question + system prompt (dental domain knowledge) + all available tools. It THINKS (chain-of-thought) and decides: "I need to find Dr. Patel's patients, then find hygiene procedures on those patients, then compute collection rates per hygienist. I'll use run_sql_query for this complex analytical question."

2. **ACT node**: The LLM calls `run_sql_query` with:
```sql
SELECT p.full_name AS hygienist, 
       SUM(le.amount_cents) FILTER (WHERE le.type = 'payment') AS collected,
       SUM(proc.fee_cents) AS produced,
       ROUND(SUM(le.amount_cents) FILTER (WHERE le.type = 'payment')::numeric / 
             NULLIF(SUM(proc.fee_cents), 0) * 100, 1) AS collection_rate
FROM procedures proc
JOIN appointments a ON proc.appointment_id = a.id
JOIN patients pat ON a.patient_id = pat.id
JOIN providers doc ON pat.primary_provider_id = doc.id
JOIN providers p ON proc.provider_id = p.id
LEFT JOIN ledger_entries le ON le.reference_id = proc.id
WHERE doc.full_name ILIKE '%patel%'
  AND p.provider_type = 'hygienist'
  AND proc.posted_at >= date_trunc('quarter', CURRENT_DATE - interval '3 months')
  AND proc.posted_at < date_trunc('quarter', CURRENT_DATE)
GROUP BY p.full_name
ORDER BY collection_rate DESC
LIMIT 5
```

3. **Back to REASON**: The tool returns the rows. The LLM reads them and formats: "Nora Singh RDH had the highest collection rate (97.2%) on Dr. Patel's patients last quarter, collecting $28,400 of $29,220 in net production."

4. **RESPOND**: The copilot streams this to the user with a citation chip showing the SQL query and row count.

**This is real reasoning.** The LLM wrote that SQL query. It wasn't a template. It wasn't a keyword match. Sarvam-105B is a 106B-parameter model with a 128k context window and a Tau2 agentic score of 68.3 — it can handle multi-hop dental analytics queries.

---

## STEP 7: Proactive Behavior (agent initiates, not just responds)

Add a `proactive_message` function that runs when the dashboard loads:

```python
async def get_proactive_message(page: str, date: str) -> str | None:
    """Generate a proactive suggestion based on current page and time."""
    
    if page == "/dashboard":
        # Run morning briefing tool
        brief = await morning_briefing.ainvoke({})
        # Let the LLM summarize it into a proactive message
        response = await llm.ainvoke([
            {"role": "system", "content": "You are Denta AI. Summarize this morning briefing into a 2-sentence proactive message for the dentist. Be specific with numbers. Suggest one action."},
            {"role": "user", "content": f"Morning briefing data: {brief}"}
        ])
        return response.content
    
    elif page == "/claims":
        claims = await list_claims.ainvoke({"status": "denied"})
        response = await llm.ainvoke([
            {"role": "system", "content": "Summarize denied claims into one proactive sentence. Include count and total amount."},
            {"role": "user", "content": f"Denied claims: {claims}"}
        ])
        return response.content
    
    elif page == "/schedule":
        gaps = await schedule_today.ainvoke({})
        response = await llm.ainvoke([
            {"role": "system", "content": "Summarize today's schedule gaps into one proactive sentence. Suggest filling with recall patients."},
            {"role": "user", "content": f"Schedule data: {gaps}"}
        ])
        return response.content
    
    return None
```

Wire this to an endpoint `/api/agent/proactive?page=...` that the copilot calls on page load.

---

## STEP 8: Verify It Works — Test These 15 Conversations

After building, open the copilot and test each one. Every answer must come from a real tool call with real data.

1. "What's my production this month?" → calls query_kpi, returns real $
2. "What's my collection rate?" → calls query_kpi, returns real %
3. "Show me denied claims" → calls list_claims(status="denied"), returns real claim list
4. "Which provider produced the most this month?" → calls provider_scorecard, returns ranked list
5. "Any gaps in today's schedule?" → calls schedule_today, returns real gaps
6. "Post claim 4473" → calls propose_claim_post → HITL card appears → approve → confirmed
7. "Appeal the denied Delta Dental claims" → calls list_claims then propose_claim_appeal → HITL
8. "Fill the 10:30 gap with a recall patient" → calls recall_patients + propose_appointment_book → HITL
9. "What should I focus on today?" → calls morning_briefing, returns comprehensive summary
10. "Compare this month to last month" → calls query_kpi twice with different ranges
11. "Generate today's daysheet" → calls generate_daysheet, returns report
12. "Close out the month and post to QuickBooks" → calls propose_month_close → HITL
13. "Find patient Garcia" → calls patient_search, returns matches
14. "What's Dr. Patel's production per hour?" → calls query_kpi with provider filter
15. "Which hygienist has the best collection rate on Dr. Patel's patients?" → calls run_sql_query with a multi-join SQL → returns grounded answer

Each test: verify the tool cards appear in the copilot, verify the numbers are real (match the dashboard), verify citations are present, verify HITL works for write actions.

---

## IMPLEMENTATION ORDER

1. Install: `pip install langchain-openai langgraph[postgres] --break-system-packages`
2. Set SARVAM_API_KEY in apps/api/.env
3. Create state.py with DentaState
4. Create tools.py with ALL 19 tools
5. Create graph.py with the 4-node StateGraph
6. Rewrite the /api/agent/stream endpoint to use the real graph
7. Add /api/agent/resume for HITL
8. Add /api/agent/proactive for proactive messages
9. Rewrite the React copilot to consume real SSE events
10. Test all 15 conversations in the browser

Estimated time: 3-4 hours for a complete rebuild. The existing API endpoints (kpis, workbench, claims, scheduling, reports) already exist — the tools just call them. The LLM does the reasoning. LangGraph does the orchestration. Pydantic does the typing. Sarvam does the thinking.

No regex. No keyword matching. No if-else. Real LLM reasoning with real tool calling over real dental practice data.

Begin. Create packages/agent/src/denta_agent/state.py first.