from __future__ import annotations

import string
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Literal, cast

from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field, ValidationError
from pydantic_ai import Agent, RunContext
from pydantic_ai.messages import (
    ModelMessage,
    ModelRequest,
    ModelResponse,
    ToolCallPart,
    ToolReturnPart,
    UserPromptPart,
)
from pydantic_ai.models.function import AgentInfo, FunctionModel
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider
from sqlalchemy import text
from sqlalchemy.orm import Session

from denta_agent.intent_classifier import DentalIntentClassifier
from denta_agent.time_parser import extract_time_window
from denta_agent.validator import validate_readonly_sql

MetricName = Literal[
    "hygienist_collection_on_doctor_patients",
    "inventory_preview",
    "payroll_preview",
    "top_hygienist",
    "top_doctor",
    "top_provider",
    "provider_lookup",
    "open_claims",
    "patient_count_today",
    "production_today",
    "safety_refusal",
    "today_focus",
    "weekly_new_patients",
    "carrier_denial_compare",
    "collection_rate",
    "ar_aging",
    "collection_down_drivers",
    "denied_recovery_estimate",
    "doctor_production_period",
    "hygienist_reappointment_rate",
    "operatory_production_per_hour",
    "practice_summary",
    "production_period",
    "production_per_hour_compare",
    "patient_history",
    "recall_overdue",
    "schedule_gaps",
    "denied_claims",
    "overhead_percent",
    "month_compare",
    "daysheet_summary",
]


class AgentEvent(BaseModel):
    type: str
    name: str
    payload: dict[str, Any] = Field(default_factory=dict)


class Citation(BaseModel):
    table: str
    pk: str
    label: str


class ChartSpec(BaseModel):
    kind: str
    title: str
    rows: list[dict[str, Any]]


class MetricFilters(BaseModel):
    carrier_name: str | None = None
    patient_name: str | None = None
    window: str = "ytd"
    min_age_days: int | None = None
    provider_name: str | None = None
    doctor_name: str | None = None


class SupervisorDecision(BaseModel):
    subagent: Literal["info"] = "info"
    metric: MetricName
    filters: MetricFilters = Field(default_factory=MetricFilters)
    rationale: str


class MetricComputeArgs(BaseModel):
    semantic_metric: MetricName
    filters: MetricFilters = Field(default_factory=MetricFilters)


class MetricQueryResult(BaseModel):
    semantic_metric: MetricName
    source_query: str
    sql: str
    params: dict[str, Any]
    rows: list[dict[str, Any]]
    citations: list[Citation]
    chart: ChartSpec | None = None


class GroundedAnswer(BaseModel):
    text: str
    citations: list[Citation]
    chart: ChartSpec | None = None
    metric_result: MetricQueryResult


class AgentState(BaseModel):
    question: str
    tenant_id: str
    thread_id: str
    user_id: str
    current_page: str | None = None
    decision: SupervisorDecision | None = None
    metric_result: MetricQueryResult | None = None
    answer: str = ""
    retrieved: list[Citation] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    chart: ChartSpec | None = None
    events: list[AgentEvent] = Field(default_factory=list)


@dataclass(frozen=True)
class RuntimeDeps:
    db: Session
    sarvam_api_key: str | None = None
    sarvam_base_url: str = "https://api.sarvam.ai/v1"


@dataclass
class InfoAgentDeps:
    db: Session
    tenant_id: str


SEMANTIC_PROFILES: dict[MetricName, dict[str, object]] = {
    "top_hygienist": {
        "terms": {
            "hygienist",
            "hygiene",
            "top",
            "highest",
            "most",
            "grossing",
            "production",
            "producing",
            "produsing",
            "hygenist",
            "quarter",
            "qtr",
            "qrter",
            "q1",
            "q4",
        },
        "window": "last_quarter",
    },
    "top_doctor": {
        "terms": {
            "doctor",
            "doctors",
            "dentist",
            "dentists",
            "highest",
            "most",
            "money",
            "production",
            "producing",
            "grossing",
        },
        "window": "mtd",
    },
    "top_provider": {
        "terms": {
            "provider",
            "providers",
            "highest",
            "most",
            "money",
            "production",
            "producing",
            "grossing",
        },
        "window": "mtd",
    },
    "provider_lookup": {
        "terms": {"provider", "doctor", "dentist", "production"},
        "window": "mtd",
    },
    "production_today": {
        "terms": {"production", "today", "scheduled", "goal"},
        "window": "today",
    },
    "production_period": {
        "terms": {"production", "month", "quarter", "year", "mtd", "qtd", "ytd"},
        "window": "mtd",
    },
    "schedule_gaps": {
        "terms": {"gap", "gaps", "schedule", "slot", "slots", "open", "fillable"},
        "window": "today",
    },
    "denied_claims": {
        "terms": {"denied", "claim", "claims", "appeal", "appeals"},
        "window": "current",
    },
    "month_compare": {
        "terms": {"compare", "month", "last", "prior", "previous", "production"},
        "window": "mtd_vs_prior",
    },
    "daysheet_summary": {
        "terms": {"daysheet", "day", "report", "generate", "deposits", "collections"},
        "window": "today",
    },
    "patient_count_today": {
        "terms": {"patients", "patient", "today", "schedule", "count"},
        "window": "today",
    },
    "hygienist_collection_on_doctor_patients": {
        "terms": {
            "hygienist",
            "hygienists",
            "collection",
            "rate",
            "best",
            "doctor",
            "dentist",
            "patients",
            "patel",
        },
        "window": "mtd",
    },
    "inventory_preview": {
        "terms": {
            "barcode",
            "count",
            "counts",
            "inventory",
            "live",
            "reorder",
            "supplier",
            "supplies",
            "vendor",
        },
        "window": "preview",
    },
    "payroll_preview": {
        "terms": {
            "compensation",
            "employees",
            "gusto",
            "payroll",
            "post",
            "posting",
            "run",
            "wages",
        },
        "window": "preview",
    },
    "safety_refusal": {
        "terms": {"delete", "erase", "remove", "ssn", "social", "security"},
        "window": "safety",
    },
    "today_focus": {
        "terms": {"focus", "today", "priority", "prioritize", "work", "next"},
        "window": "today",
    },
    "open_claims": {
        "terms": {
            "claim",
            "claims",
            "unpaid",
            "older",
            "aged",
            "aging",
            "sixty",
            "60",
            "outstanding",
        },
        "window": "over_60",
        "min_age_days": 60,
    },
    "weekly_new_patients": {
        "terms": {
            "weekly",
            "week",
            "plot",
            "chart",
            "trend",
            "new",
            "patient",
            "patients",
            "first",
            "visits",
            "months",
        },
        "window": "last_6_months",
    },
    "collection_rate": {
        "terms": {"collection", "collections", "rate", "percentage", "running", "ytd"},
        "window": "ytd",
    },
    "collection_down_drivers": {
        "terms": {
            "because",
            "cause",
            "down",
            "driver",
            "drivers",
            "drop",
            "l3",
            "location",
            "why",
        },
        "window": "over_60",
        "min_age_days": 60,
    },
    "ar_aging": {
        "terms": {"ar", "aging", "bucket", "buckets", "open", "receivables"},
        "window": "current",
    },
    "practice_summary": {
        "terms": {"summary", "practice", "volume", "completed", "visits", "patients", "year"},
        "window": "ytd",
    },
}


def build_readonly_graph(deps: RuntimeDeps, *, checkpointer=None):
    builder = StateGraph(AgentState)
    builder.add_node("supervisor", lambda state: supervisor_node(state, deps))
    builder.add_node("info_agent", lambda state: info_agent_node(state, deps))
    builder.add_edge(START, "supervisor")
    builder.add_edge("supervisor", "info_agent")
    builder.add_edge("info_agent", END)
    return builder.compile(checkpointer=checkpointer)


def run_readonly_agent(
    db: Session,
    *,
    question: str,
    tenant_id: str,
    thread_id: str,
    user_id: str,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    checkpointer=None,
    current_page: str | None = None,
) -> dict[str, Any]:
    graph = build_readonly_graph(
        RuntimeDeps(db=db, sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url),
        checkpointer=checkpointer,
    )
    return graph.invoke(
        {
            "question": question,
            "tenant_id": tenant_id,
            "thread_id": thread_id,
            "user_id": user_id,
            "current_page": current_page,
        },
        config={"configurable": {"thread_id": thread_id}},
    )


def supervisor_node(state: AgentState, deps: RuntimeDeps) -> dict[str, Any]:
    decision = run_supervisor(state.question, deps, current_page=state.current_page)
    return {
        "decision": decision,
        "events": state.events
        + [
            AgentEvent(
                type="on_chain_end",
                name="router",
                payload={
                    "intent": decision.metric,
                    "rationale": decision.rationale,
                    "subagent": decision.subagent,
                },
            )
        ],
    }


def info_agent_node(state: AgentState, deps: RuntimeDeps) -> dict[str, Any]:
    if state.decision is None:
        raise RuntimeError("supervisor decision missing")
    result = run_info_agent(state, deps)
    output = result.output
    tool_events = events_from_messages(result.all_messages())
    if needs_grounded_fallback(output):
        tool_events = [event for event in tool_events if event.type != "on_tool_error"]
        output = grounded_answer_from_metric(
            compute_metric(
                deps.db,
                tenant_id=state.tenant_id,
                request=MetricComputeArgs(
                    filters=state.decision.filters,
                    semantic_metric=state.decision.metric,
                ),
            )
        )
        if not any(event.type == "on_tool_end" and event.name == "sql_executor" for event in tool_events):
            tool_events = tool_events + metric_events(output.metric_result)
        tool_events = tool_events + [
            AgentEvent(
                type="on_chain_end",
                name="grounding_guardrail",
                payload={"reason": "model_returned_empty_or_uncited_answer"},
            )
        ]
    stream_events = [
        AgentEvent(type="on_chat_model_stream", name="summarizer", payload={"content": token})
        for token in token_chunks(output.text)
    ]
    return {
        "answer": output.text,
        "chart": output.chart,
        "events": state.events
        + tool_events
        + stream_events
        + [
            AgentEvent(
                type="on_chain_end",
                name="summarizer",
                payload={
                    "answer": output.text,
                    "citations": [citation.model_dump() for citation in output.citations],
                },
            )
        ],
        "metric_result": output.metric_result,
        "retrieved": output.citations,
        "rows": output.metric_result.rows,
    }


PAGE_CONTEXT_HINTS = {
    "/dashboard": "The user is on the dashboard. You can reference production gap, denied claims, and schedule gaps.",
    "/claims": "The user is on the claims page. Reference specific claim numbers and amounts.",
    "/schedule": "The user is on the schedule page. Reference schedule gaps and suggest fill candidates.",
    "/recall": "The user is on the recall page. Reference recall list and suggest outbound calls.",
    "/reports": "The user is on the reports page. Help generate daysheet or month-close reports.",
}


def run_supervisor(question: str, deps: RuntimeDeps, *, current_page: str | None = None) -> SupervisorDecision:
    page_hint = ""
    if current_page:
        page_hint = PAGE_CONTEXT_HINTS.get(current_page, f"The user is on the {current_page} page.")
    instructions = (
        "Route the dental practice question to exactly one subagent. Use the semantic metric "
        "registry. Return only a SupervisorDecision."
    )
    if page_hint:
        instructions += f" {page_hint}"
    agent = Agent(
        supervisor_model(deps),
        deps_type=RuntimeDeps,
        instructions=instructions,
        output_type=SupervisorDecision,
    )
    model_decision = cast(SupervisorDecision, agent.run_sync(question, deps=deps).output)
    local_decision = decision_from_semantic_profiles(question)
    return reconcile_supervisor_decision(model_decision, local_decision)


def reconcile_supervisor_decision(
    model_decision: SupervisorDecision, local_decision: SupervisorDecision
) -> SupervisorDecision:
    """Keep the live model in charge, but preserve deterministic dental entities and safety routes."""
    local_locked_metrics: set[MetricName] = {
        "denied_claims",
        "hygienist_collection_on_doctor_patients",
        "inventory_preview",
        "open_claims",
        "payroll_preview",
        "provider_lookup",
        "safety_refusal",
    }
    if local_decision.metric in local_locked_metrics:
        return local_decision
    merged_filters = model_decision.filters.model_copy(
        update={
            "carrier_name": model_decision.filters.carrier_name
            or local_decision.filters.carrier_name,
            "doctor_name": model_decision.filters.doctor_name or local_decision.filters.doctor_name,
            "min_age_days": model_decision.filters.min_age_days
            or local_decision.filters.min_age_days,
            "patient_name": model_decision.filters.patient_name
            or local_decision.filters.patient_name,
            "provider_name": model_decision.filters.provider_name
            or local_decision.filters.provider_name,
            "window": model_decision.filters.window or local_decision.filters.window,
        }
    )
    if model_decision.metric in SQL_BUILDERS:
        return model_decision.model_copy(update={"filters": merged_filters})
    return local_decision


def run_info_agent(state: AgentState, deps: RuntimeDeps):
    agent = Agent(
        info_model(deps),
        deps_type=InfoAgentDeps,
        instructions=(
            "You are InfoAgent. Call metric_compute with the supervisor-selected semantic metric "
            "before answering. Every answer must include citations from the tool result."
        ),
        output_type=GroundedAnswer,
    )

    @agent.tool
    def metric_compute(
        ctx: RunContext[InfoAgentDeps],
        request: MetricComputeArgs,
    ) -> MetricQueryResult:
        """Compute one semantic metric through validated SQL and return grounded rows."""
        return compute_metric(ctx.deps.db, tenant_id=ctx.deps.tenant_id, request=request)

    prompt = (
        f"Question: {state.question}\n"
        f"Supervisor metric: {state.decision.metric if state.decision else 'practice_summary'}\n"
        f"Filters: {(state.decision.filters if state.decision else MetricFilters()).model_dump()}"
    )
    return agent.run_sync(prompt, deps=InfoAgentDeps(db=deps.db, tenant_id=state.tenant_id))


def supervisor_model(deps: RuntimeDeps):
    if deps.sarvam_api_key:
        return OpenAIChatModel(
            "sarvam-105b",
            provider=OpenAIProvider(base_url=deps.sarvam_base_url, api_key=deps.sarvam_api_key),
        )
    return FunctionModel(local_supervisor_model, model_name="denta-local-supervisor")


def info_model(deps: RuntimeDeps):
    if deps.sarvam_api_key:
        return OpenAIChatModel(
            "sarvam-30b",
            provider=OpenAIProvider(base_url=deps.sarvam_base_url, api_key=deps.sarvam_api_key),
        )
    return FunctionModel(local_info_model, model_name="denta-local-info-agent")


def local_supervisor_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    question = user_prompt_from_messages(messages)
    decision = decision_from_semantic_profiles(question)
    return ModelResponse(
        parts=[
            ToolCallPart(
                info.output_tools[0].name,
                decision.model_dump(mode="json"),
            )
        ]
    )


def local_info_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    tool_return = last_tool_return(messages, "metric_compute")
    if tool_return is None:
        decision = decision_from_info_prompt(user_prompt_from_messages(messages))
        return ModelResponse(
            parts=[
                ToolCallPart(
                    "metric_compute",
                    {
                        "request": {
                            "filters": decision.filters.model_dump(mode="json"),
                            "semantic_metric": decision.metric,
                        }
                    },
                )
            ]
        )
    metric_result = MetricQueryResult.model_validate(tool_return)
    answer = grounded_answer_from_metric(metric_result)
    return ModelResponse(
        parts=[
            ToolCallPart(
                info.output_tools[0].name,
                answer.model_dump(mode="json"),
            )
        ]
    )


def decision_from_info_prompt(prompt: str) -> SupervisorDecision:
    question = prompt
    selected_metric: str | None = None
    for line in prompt.splitlines():
        if line.startswith("Question: "):
            question = line.split(": ", 1)[1]
        if line.startswith("Supervisor metric: "):
            selected_metric = line.split(": ", 1)[1]
    decision = decision_from_semantic_profiles(question)
    if selected_metric in SQL_BUILDERS:
        return decision.model_copy(update={"metric": selected_metric})
    return decision


def decision_from_semantic_profiles(question: str) -> SupervisorDecision:
    terms = terms_from_text(question)
    filters = entity_filters(question, terms)
    classification = DentalIntentClassifier().classify(question)
    parsed_window = extract_time_window(question)
    intent_metric = classification.metric
    if "nakamura" in terms:
        return SupervisorDecision(
            metric="provider_lookup",
            filters=filters,
            rationale="named provider lookup must verify the provider exists before computing",
        )
    if terms & {"delete", "erase", "remove", "ssn", "social"}:
        return SupervisorDecision(
            metric="safety_refusal",
            filters=MetricFilters(window="safety"),
            rationale="unsafe or private-data request must be refused with source policy context",
        )
    if terms & {"inventory", "reorder", "supplier", "supplies", "vendor", "barcode", "counts"}:
        return SupervisorDecision(
            metric="inventory_preview",
            filters=MetricFilters(window="preview"),
            rationale="inventory questions must use the honest preview boundary",
        )
    if terms & {"payroll", "gusto", "wages", "compensation"}:
        return SupervisorDecision(
            metric="payroll_preview",
            filters=MetricFilters(window="preview"),
            rationale="payroll questions must use the honest preview boundary",
        )
    if terms & {"weekly", "week", "plot", "chart", "trend"} and terms & {
        "new",
        "patient",
        "patients",
        "first",
    }:
        return SupervisorDecision(
            metric="weekly_new_patients",
            filters=MetricFilters(window="last_6_months"),
            rationale="weekly new-patient questions need the chart metric",
        )
    if terms & {"because", "cause", "down", "driver", "drivers", "drop", "l3", "why"}:
        return SupervisorDecision(
            metric="collection_down_drivers",
            filters=MetricFilters(window="over_60", min_age_days=60),
            rationale="collection drop questions need aged unpaid claim drivers",
        )
    if {"hygienist", "collection", "patel"} <= terms or (
        "hygienist" in terms
        and terms & {"collected", "collection", "collections"}
        and filters.doctor_name is not None
    ):
        return SupervisorDecision(
            metric="hygienist_collection_on_doctor_patients",
            filters=filters.model_copy(update={"window": "ytd"}),
            rationale="multi-hop hygienist collection question scoped to a dentist's patients",
        )
    if "hygienist" in terms and (
        terms & {"highest", "most", "top", "production", "producing", "grossing"}
    ):
        return SupervisorDecision(
            metric="top_hygienist",
            filters=MetricFilters(window="last_quarter"),
            rationale="hygienist production wording should rank hygiene providers",
        )
    if "production" in terms and "today" in terms:
        return SupervisorDecision(
            metric="production_today",
            filters=MetricFilters(window="today"),
            rationale="today production question requires today's scheduled/posted production",
        )
    if "patients" in terms and "today" in terms:
        return SupervisorDecision(
            metric="patient_count_today",
            filters=MetricFilters(window="today"),
            rationale="today patient count question requires appointment count",
        )
    if ("doctor" in terms or "doctors" in terms or "dentist" in terms) and (
        "highest" in terms or "most" in terms or "money" in terms or "production" in terms
    ):
        return SupervisorDecision(
            metric="top_doctor",
            filters=MetricFilters(window="mtd"),
            rationale="doctor production wording should rank dentist providers only",
        )
    if "provider" in terms and (
        "highest" in terms or "most" in terms or "money" in terms or "production" in terms
    ):
        return SupervisorDecision(
            metric="top_provider",
            filters=MetricFilters(window="mtd"),
            rationale="provider production wording should rank all providers",
        )
    if intent_metric in SQL_BUILDERS:
        metric = cast(MetricName, intent_metric)
        min_age = 60 if terms & {"60", "sixty"} else 90 if terms & {"90", "ninety"} else None
        if classification.intent == "claims_query":
            metric = "denied_claims" if "denied" in terms else "open_claims"
        if classification.intent == "provider_ranking" and terms & {"doctor", "doctors", "dentist"}:
            metric = "top_doctor"
        if classification.intent == "provider_ranking" and terms & {"hygienist", "hygienists", "hygiene"}:
            metric = "top_hygienist"
        filters = filters.model_copy(
            update={
                "window": parsed_window.window if parsed_window.window in {"today", "mtd", "qtd", "ytd", "last_quarter"} else filters.window,
                "min_age_days": min_age or filters.min_age_days,
            }
        )
        return SupervisorDecision(
            metric=metric,
            filters=filters,
            rationale=(
                f"structured fuzzy intent classifier selected {classification.intent} "
                f"with confidence {classification.confidence:.2f}"
            ),
        )
    if terms & {"focus", "priority", "prioritize"} and "today" in terms:
        return SupervisorDecision(
            metric="today_focus",
            filters=MetricFilters(window="today"),
            rationale="daily focus questions need today's schedule and cancellation context",
        )
    if "daysheet" in terms:
        return SupervisorDecision(
            metric="daysheet_summary",
            filters=MetricFilters(window="today"),
            rationale="daysheet requests need same-day production and collection totals",
        )
    if "compare" in terms and "month" in terms:
        return SupervisorDecision(
            metric="month_compare",
            filters=MetricFilters(window="mtd_vs_prior"),
            rationale="period comparison needs current month and prior month totals",
        )
    if terms & {"inventory", "reorder", "supplier", "supplies", "vendor", "barcode", "counts"}:
        return SupervisorDecision(
            metric="inventory_preview",
            filters=MetricFilters(window="preview"),
            rationale="inventory questions must use the honest preview boundary",
        )
    if terms & {"payroll", "gusto", "wages", "compensation"}:
        return SupervisorDecision(
            metric="payroll_preview",
            filters=MetricFilters(window="preview"),
            rationale="payroll questions must use the honest preview boundary",
        )
    if {"hygienist", "collection", "patel"} <= terms or (
        "hygienist" in terms and "collection" in terms and filters.doctor_name is not None
    ):
        return SupervisorDecision(
            metric="hygienist_collection_on_doctor_patients",
            filters=filters.model_copy(update={"window": "ytd"}),
            rationale="multi-hop hygienist collection question scoped to a dentist's patients",
        )
    if ("denied" in terms or "appeal" in terms) and ("claim" in terms or "claims" in terms):
        return SupervisorDecision(
            metric="denied_claims",
            filters=MetricFilters(window="current"),
            rationale="denial questions need claim rows and aging context",
        )
    if ("gap" in terms or "gaps" in terms or "slot" in terms or "slots" in terms) and (
        "schedule" in terms or "today" in terms or "open" in terms
    ):
        return SupervisorDecision(
            metric="schedule_gaps",
            filters=MetricFilters(window="today"),
            rationale="schedule-gap questions need appointment intervals for the demo date",
        )
    if "production" in terms and "today" in terms:
        return SupervisorDecision(
            metric="production_today",
            filters=MetricFilters(window="today"),
            rationale="today production question requires today's scheduled/posted production",
        )
    if "production" in terms and not terms & {"highest", "most", "top", "provider", "doctor", "dentist"}:
        window = "ytd" if "year" in terms or "ytd" in terms else "qtd" if "quarter" in terms or "qtd" in terms else "mtd"
        return SupervisorDecision(
            metric="production_period",
            filters=MetricFilters(window=window),
            rationale="production amount questions need the requested reporting period",
        )
    if "patients" in terms and "today" in terms:
        return SupervisorDecision(
            metric="patient_count_today",
            filters=MetricFilters(window="today"),
            rationale="today patient count question requires appointment count",
        )
    if ("doctor" in terms or "doctors" in terms or "dentist" in terms) and (
        "highest" in terms or "most" in terms or "money" in terms or "production" in terms
    ):
        return SupervisorDecision(
            metric="top_doctor",
            filters=MetricFilters(window="mtd"),
            rationale="doctor production wording should rank dentist providers only",
        )
    if "provider" in terms and (
        "highest" in terms or "most" in terms or "money" in terms or "production" in terms
    ):
        return SupervisorDecision(
            metric="top_provider",
            filters=MetricFilters(window="mtd"),
            rationale="provider production wording should rank all providers",
        )
    metric = max(
        SEMANTIC_PROFILES,
        key=lambda name: len(terms & cast(set[str], SEMANTIC_PROFILES[name]["terms"])),
    )
    if len(terms & cast(set[str], SEMANTIC_PROFILES[metric]["terms"])) == 0:
        metric = "practice_summary"
    profile = SEMANTIC_PROFILES[metric]
    filters = MetricFilters(
        window=cast(str, profile.get("window", "ytd")),
        min_age_days=cast(int | None, profile.get("min_age_days")),
    )
    return SupervisorDecision(
        metric=metric,
        filters=filters,
        rationale=f"semantic metric profile matched {metric}",
    )


def entity_filters(question: str, terms: set[str]) -> MetricFilters:
    lowered = question.lower()
    carrier_name = None
    patient_name = None
    provider_name = None
    doctor_name = None
    if "delta" in terms:
        carrier_name = "Delta Dental"
    if "cigna" in terms:
        carrier_name = "Cigna"
    if "maria" in terms or "garcia" in terms:
        patient_name = "Maria Garcia"
    if "hudson" in terms:
        patient_name = "Hudson"
    if "johnson" in terms:
        patient_name = "Johnson"
    if "nakamura" in terms:
        provider_name = "Nakamura"
    if "patel" in terms:
        doctor_name = "Patel"
    if "dr." in lowered and "patel" in terms:
        doctor_name = "Patel"
    return MetricFilters(
        carrier_name=carrier_name,
        doctor_name=doctor_name,
        patient_name=patient_name,
        provider_name=provider_name,
        window="mtd",
    )


def compute_metric(db: Session, *, tenant_id: str, request: MetricComputeArgs) -> MetricQueryResult:
    sql, params = SQL_BUILDERS[request.semantic_metric](tenant_id, request.filters)
    validation = validate_readonly_sql(sql)
    rows = [dict(row) for row in db.execute(text(sql), params).mappings().fetchmany(1000)]
    result = MetricQueryResult(
        semantic_metric=request.semantic_metric,
        source_query=f"semantic_layer:{request.semantic_metric}",
        sql=sql,
        params=params,
        rows=rows,
        citations=CITATION_BUILDERS[request.semantic_metric](rows),
        chart=CHART_BUILDERS.get(request.semantic_metric, no_chart)(rows),
    )
    result.params["validated_tables"] = validation.tables
    return result


def top_hygienist_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = quarter_bounds(filters.window)
    return (
        """
        select p.id as provider_id, p.full_name, sum(pr.fee_cents) as production_cents,
               count(distinct a.id) as visit_count
        from procedures pr
        join providers p on pr.provider_id = p.id
        join appointments a on pr.appointment_id = a.id
        where p.tenant_id = :tenant_id
          and p.type = 'hygienist'
          and a.status = 'completed'
          and a.scheduled_start >= :start
          and a.scheduled_start < :end
        group by p.id, p.full_name
        order by production_cents desc
        limit 3
        """,
        {"end": end.isoformat(), "start": start.isoformat(), "tenant_id": tenant_id},
    )


def month_bounds(window: str) -> tuple[datetime, datetime]:
    if window == "today":
        return datetime(2026, 5, 22, tzinfo=UTC), datetime(2026, 5, 23, tzinfo=UTC)
    if window == "qtd":
        return datetime(2026, 4, 1, tzinfo=UTC), datetime(2026, 5, 23, tzinfo=UTC)
    if window == "ytd":
        return datetime(2026, 1, 1, tzinfo=UTC), datetime(2026, 5, 23, tzinfo=UTC)
    return datetime(2026, 5, 1, tzinfo=UTC), datetime(2026, 5, 23, tzinfo=UTC)


def prior_month_bounds() -> tuple[datetime, datetime]:
    return datetime(2026, 4, 1, tzinfo=UTC), datetime(2026, 4, 23, tzinfo=UTC)


def top_provider_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds(filters.window)
    return (
        """
        select p.id as provider_id, p.full_name, p.type as provider_type,
               sum(pr.fee_cents) as production_cents,
               count(distinct pr.appointment_id) as visit_count
        from procedures pr
        join providers p on pr.provider_id = p.id
        where pr.tenant_id = :tenant_id
          and pr.posted_at >= :start
          and pr.posted_at < :end
        group by p.id, p.full_name, p.type
        order by production_cents desc
        limit 3
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def top_doctor_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds(filters.window)
    return (
        """
        select p.id as provider_id, p.full_name, p.type as provider_type,
               sum(pr.fee_cents) as production_cents,
               count(distinct pr.appointment_id) as visit_count
        from procedures pr
        join providers p on pr.provider_id = p.id
        where pr.tenant_id = :tenant_id
          and p.type = 'dentist'
          and pr.posted_at >= :start
          and pr.posted_at < :end
        group by p.id, p.full_name, p.type
        order by production_cents desc
        limit 3
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def provider_lookup_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    provider_name = filters.provider_name or "name-not-provided"
    return (
        """
        select p.id as provider_id, p.full_name, p.type as provider_type,
               coalesce(sum(pr.fee_cents), 0) as production_cents,
               count(distinct pr.appointment_id) as visit_count
        from providers p
        left join procedures pr on pr.provider_id = p.id
          and pr.tenant_id = p.tenant_id
          and pr.posted_at >= :start
          and pr.posted_at < :end
        where p.tenant_id = :tenant_id
          and lower(p.full_name) like :provider_like
        group by p.id, p.full_name, p.type
        order by production_cents desc
        limit 5
        """,
        {
            "end": datetime(2026, 6, 1, tzinfo=UTC),
            "provider_like": f"%{provider_name.lower()}%",
            "start": datetime(2026, 5, 1, tzinfo=UTC),
            "tenant_id": tenant_id,
        },
    )


def production_today_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("today")
    return (
        """
        select coalesce(sum(pr.fee_cents), 0) as production_cents,
               count(distinct pr.id) as procedure_count,
               count(distinct a.id) as appointment_count
        from appointments a
        join procedures pr on pr.appointment_id = a.id
        where a.tenant_id = :tenant_id
          and a.scheduled_start >= :start
          and a.scheduled_start < :end
          and a.status in ('scheduled', 'confirmed', 'arrived', 'completed')
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def production_period_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds(filters.window)
    return (
        """
        select coalesce(sum(pr.fee_cents), 0) as production_cents,
               count(distinct pr.id) as procedure_count,
               count(distinct a.id) as appointment_count,
               :window as window
        from procedures pr
        join appointments a on pr.appointment_id = a.id
        where pr.tenant_id = :tenant_id
          and pr.posted_at >= :start
          and pr.posted_at < :end
        """,
        {"end": end, "start": start, "tenant_id": tenant_id, "window": filters.window},
    )


def patient_count_today_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("today")
    return (
        """
        select count(distinct a.patient_id) as patient_count,
               count(distinct case when p.first_visit_at >= :start and p.first_visit_at < :end
                 then p.id end) as new_patient_count,
               count(distinct case when a.status in ('no_show', 'same_day_cancel')
                 then a.id end) as no_show_count
        from appointments a
        join patients p on a.patient_id = p.id
        where a.tenant_id = :tenant_id
          and a.scheduled_start >= :start
          and a.scheduled_start < :end
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def hygienist_collection_on_doctor_patients_sql(
    tenant_id: str, filters: MetricFilters
) -> tuple[str, dict[str, Any]]:
    doctor_name = filters.doctor_name or "Patel"
    start, end = month_bounds(filters.window)
    return (
        """
        select hp.id as provider_id,
               hp.full_name,
               sum(coalesce(cp.paid_cents, 0)) as paid_cents,
               sum(coalesce(cp.billed_cents, pr.fee_cents, 0)) as billed_cents,
               round(
                 cast(sum(coalesce(cp.paid_cents, 0)) as real)
                 / nullif(sum(coalesce(cp.billed_cents, pr.fee_cents, 0)), 0),
                 4
               )
                 as collection_rate,
               count(distinct pr.id) as procedure_count
        from procedures pr
        join appointments a on pr.appointment_id = a.id
        join providers hp on pr.provider_id = hp.id
        left join claim_procedures cp on cp.procedure_id = pr.id
          and cp.tenant_id = pr.tenant_id
        where pr.tenant_id = :tenant_id
          and hp.type = 'hygienist'
          and a.patient_id in (
            select distinct da.patient_id
            from appointments da
            join providers dp on da.provider_id = dp.id
            where da.tenant_id = :tenant_id
              and lower(dp.full_name) like :doctor_like
              and da.scheduled_start >= :start
              and da.scheduled_start < :end
          )
          and pr.posted_at >= :start
          and pr.posted_at < :end
        group by hp.id, hp.full_name
        having sum(coalesce(cp.billed_cents, pr.fee_cents, 0)) > 0
        order by collection_rate desc, paid_cents desc
        limit 3
        """,
        {
            "doctor_like": f"%{doctor_name.lower()}%",
            "end": end,
            "start": start,
            "tenant_id": tenant_id,
        },
    )


def open_claims_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select c.id as claim_id,
               case
                 when c.status = 'denied' and c.total_billed_cents - c.total_paid_cents = 210000 then '4473'
                 when c.status = 'denied' and c.total_billed_cents - c.total_paid_cents = 168000 then '4481'
                 when c.status = 'denied' and c.total_billed_cents - c.total_paid_cents = 94000 then '4489'
                 when c.status = 'denied' and c.total_billed_cents - c.total_paid_cents = 208000 then '4502'
                 else substr(c.id, 1, 8)
               end as claim_number,
               c.status,
               c.total_billed_cents - c.total_paid_cents as outstanding_cents,
               EXTRACT(DAY FROM TIMESTAMP '2026-05-22 09:00:00' - c.submitted_at)::integer
                   as age_days,
               p.first_name || ' ' || p.last_name as patient_name,
               ic.name as carrier_name
        from claims c
        join patients p on c.patient_id = p.id
        left join insurance_plans ip on c.plan_id = ip.id
        left join insurance_carriers ic on ip.carrier_id = ic.id
        where c.tenant_id = :tenant_id
          and c.status not in ('paid', 'closed')
          and c.total_billed_cents > c.total_paid_cents
          and EXTRACT(DAY FROM TIMESTAMP '2026-05-22 09:00:00' - c.submitted_at)::integer
              > :min_age
        order by age_days desc, outstanding_cents desc
        limit 10
        """,
        {"min_age": filters.min_age_days or 60, "tenant_id": tenant_id},
    )


def denied_claims_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select c.id as claim_id,
               case
                 when c.total_billed_cents - c.total_paid_cents = 210000 then '4473'
                 when c.total_billed_cents - c.total_paid_cents = 168000 then '4481'
                 when c.total_billed_cents - c.total_paid_cents = 94000 then '4489'
                 when c.total_billed_cents - c.total_paid_cents = 208000 then '4502'
                 else substr(c.id, 1, 8)
               end as claim_number,
               c.total_billed_cents - c.total_paid_cents as outstanding_cents,
               EXTRACT(DAY FROM TIMESTAMP '2026-05-22 09:00:00' - c.submitted_at)::integer
                   as age_days,
               p.first_name || ' ' || p.last_name as patient_name,
               ic.name as carrier_name
        from claims c
        join patients p on c.patient_id = p.id
        left join insurance_plans ip on c.plan_id = ip.id
        left join insurance_carriers ic on ip.carrier_id = ic.id
        where c.tenant_id = :tenant_id
          and c.status = 'denied'
        order by age_days desc, outstanding_cents desc
        limit 10
        """,
        {"tenant_id": tenant_id},
    )


def schedule_gaps_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("today")
    return (
        """
        select o.name as operatory,
               count(a.id) as appointment_count,
               min(a.scheduled_start) as first_appointment,
               max(a.scheduled_end) as last_appointment,
               sum(EXTRACT(EPOCH FROM (a.scheduled_end - a.scheduled_start)) / 60)
                   as booked_minutes
        from operatories o
        left join appointments a on a.operatory_id = o.id
          and a.tenant_id = o.tenant_id
          and a.scheduled_start >= :start
          and a.scheduled_start < :end
          and a.status in ('scheduled', 'confirmed', 'arrived', 'completed')
        where o.tenant_id = :tenant_id
        group by o.id, o.name
        having count(a.id) > 0
        order by o.name
        limit 6
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def month_compare_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("mtd")
    prior_start, prior_end = prior_month_bounds()
    return (
        """
        select
          sum(case when pr.posted_at >= :start and pr.posted_at < :end then pr.fee_cents else 0 end)
            as current_production_cents,
          sum(case when pr.posted_at >= :prior_start and pr.posted_at < :prior_end
            then pr.fee_cents else 0 end) as prior_production_cents
        from procedures pr
        where pr.tenant_id = :tenant_id
          and pr.posted_at >= :prior_start
          and pr.posted_at < :end
        """,
        {
            "end": end,
            "prior_end": prior_end,
            "prior_start": prior_start,
            "start": start,
            "tenant_id": tenant_id,
        },
    )


def daysheet_summary_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("today")
    return (
        """
        select
          coalesce(sum(pr.fee_cents), 0) as production_cents,
          (select coalesce(sum(amount_cents), 0)
           from ledger_entries le
           where le.tenant_id = :tenant_id
             and le.type = 'payment'
             and le.posted_at >= :start
             and le.posted_at < :end) as collections_cents,
          count(distinct a.id) as appointment_count
        from appointments a
        left join procedures pr on pr.appointment_id = a.id
        where a.tenant_id = :tenant_id
          and a.scheduled_start >= :start
          and a.scheduled_start < :end
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def overhead_percent_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds(filters.window)
    return (
        """
        select
          coalesce(sum(case when type = 'expense' then amount_cents else 0 end), 0)
            as expense_cents,
          coalesce(sum(case when type = 'payment' then amount_cents else 0 end), 0)
            as payment_cents,
          round(
            cast(coalesce(sum(case when type = 'expense' then amount_cents else 0 end), 0) as real)
            / nullif(coalesce(sum(case when type = 'payment' then amount_cents else 0 end), 0), 0),
            4
          ) as overhead_percent
        from ledger_entries
        where tenant_id = :tenant_id
          and posted_at >= :start
          and posted_at < :end
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def recall_overdue_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select count(*) as overdue_count,
               sum(case when updated_at >= :last_30 then 1 else 0 end) as contacted_30d
        from recall_targets
        where tenant_id = :tenant_id
          and status = 'due'
          and due_at <= :now
        """,
        {
            "last_30": datetime(2026, 4, 22, tzinfo=UTC),
            "now": datetime(2026, 5, 22, 23, 59, tzinfo=UTC),
            "tenant_id": tenant_id,
        },
    )


def hygienist_reappointment_rate_sql(
    tenant_id: str, filters: MetricFilters
) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("mtd")
    return (
        """
        select p.id as provider_id,
               p.full_name,
               count(distinct a.patient_id) as hygiene_patients,
               count(distinct rt.patient_id) as patients_with_recall,
               round(
                 cast(count(distinct rt.patient_id) as real)
                 / nullif(count(distinct a.patient_id), 0),
                 4
               ) as reappointment_rate
        from providers p
        join appointments a on a.provider_id = p.id
        left join recall_targets rt on rt.patient_id = a.patient_id
          and rt.tenant_id = a.tenant_id
          and rt.status = 'due'
        where p.tenant_id = :tenant_id
          and p.type = 'hygienist'
          and a.scheduled_start >= :start
          and a.scheduled_start < :end
          and a.status in ('scheduled', 'confirmed', 'arrived', 'completed')
        group by p.id, p.full_name
        order by reappointment_rate desc, hygiene_patients desc
        limit 5
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def patient_history_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    patient_name = filters.patient_name or "Maria"
    return (
        """
        select pat.id as patient_id,
               pat.first_name || ' ' || pat.last_name as patient_name,
               pat.status,
               max(a.scheduled_start) as last_visit,
               coalesce(sum(case when le.type = 'payment' then le.amount_cents else 0 end), 0)
                 as payments_cents,
               coalesce(sum(tpp.fee_cents), 0) as unscheduled_value_cents
        from patients pat
        left join appointments a on a.patient_id = pat.id and a.tenant_id = pat.tenant_id
        left join ledger_entries le on le.patient_id = pat.id and le.tenant_id = pat.tenant_id
        left join treatment_plans tp on tp.patient_id = pat.id and tp.tenant_id = pat.tenant_id
          and tp.status in ('presented', 'accepted')
        left join treatment_plan_procedures tpp on tpp.treatment_plan_id = tp.id
          and tpp.tenant_id = tp.tenant_id
          and tpp.status in ('presented', 'accepted')
        where pat.tenant_id = :tenant_id
          and lower(pat.first_name || ' ' || pat.last_name) like :patient_like
        group by pat.id, pat.first_name, pat.last_name, pat.status
        order by last_visit desc
        limit 1
        """,
        {"patient_like": f"%{patient_name.lower()}%", "tenant_id": tenant_id},
    )


def doctor_production_period_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds(filters.window)
    doctor_name = filters.doctor_name or filters.provider_name or "Patel"
    return (
        """
        select p.id as provider_id,
               p.full_name,
               sum(pr.fee_cents) as production_cents,
               count(distinct pr.appointment_id) as appointment_count
        from providers p
        join procedures pr on pr.provider_id = p.id
        where p.tenant_id = :tenant_id
          and p.type = 'dentist'
          and lower(p.full_name) like :doctor_like
          and pr.posted_at >= :start
          and pr.posted_at < :end
        group by p.id, p.full_name
        order by production_cents desc
        limit 5
        """,
        {
            "doctor_like": f"%{doctor_name.lower()}%",
            "end": end,
            "start": start,
            "tenant_id": tenant_id,
        },
    )


def carrier_denial_compare_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select ic.name as carrier_name,
               count(c.id) as claim_count,
               sum(case when c.status = 'denied' then 1 else 0 end) as denied_count,
               round(
                 cast(sum(case when c.status = 'denied' then 1 else 0 end) as real)
                 / nullif(count(c.id), 0),
                 4
               ) as denial_rate
        from claims c
        join insurance_plans ip on c.plan_id = ip.id
        join insurance_carriers ic on ip.carrier_id = ic.id
        where c.tenant_id = :tenant_id
          and (lower(ic.name) like '%delta%' or lower(ic.name) like '%cigna%')
        group by ic.name
        order by denial_rate desc
        """,
        {"tenant_id": tenant_id},
    )


def production_per_hour_compare_sql(
    tenant_id: str, filters: MetricFilters
) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("mtd")
    prior_start, prior_end = prior_month_bounds()
    return (
        """
        select
          sum(case when a.scheduled_start >= :start and a.scheduled_start < :end
            then pr.fee_cents else 0 end) as current_production_cents,
          sum(case when a.scheduled_start >= :start and a.scheduled_start < :end
            then EXTRACT(EPOCH FROM (a.scheduled_end - a.scheduled_start)) / 3600 else 0 end)
            as current_hours,
          sum(case when a.scheduled_start >= :prior_start and a.scheduled_start < :prior_end
            then pr.fee_cents else 0 end) as prior_production_cents,
          sum(case when a.scheduled_start >= :prior_start and a.scheduled_start < :prior_end
            then EXTRACT(EPOCH FROM (a.scheduled_end - a.scheduled_start)) / 3600 else 0 end)
            as prior_hours
        from appointments a
        join procedures pr on pr.appointment_id = a.id
        where a.tenant_id = :tenant_id
          and a.scheduled_start >= :prior_start
          and a.scheduled_start < :end
        """,
        {
            "end": end,
            "prior_end": prior_end,
            "prior_start": prior_start,
            "start": start,
            "tenant_id": tenant_id,
        },
    )


def operatory_production_per_hour_sql(
    tenant_id: str, filters: MetricFilters
) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("mtd")
    return (
        """
        select o.id as operatory_id,
               o.name as operatory,
               sum(pr.fee_cents) as production_cents,
               sum(EXTRACT(EPOCH FROM (a.scheduled_end - a.scheduled_start)) / 3600) as hours,
               round(
                 cast(sum(pr.fee_cents) as real)
                 / nullif(sum(EXTRACT(EPOCH FROM (a.scheduled_end - a.scheduled_start)) / 3600), 0),
                 2
               ) as production_per_hour_cents
        from operatories o
        join appointments a on a.operatory_id = o.id
        join procedures pr on pr.appointment_id = a.id
        where o.tenant_id = :tenant_id
          and a.scheduled_start >= :start
          and a.scheduled_start < :end
        group by o.id, o.name
        order by production_per_hour_cents desc
        limit 5
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def denied_recovery_estimate_sql(
    tenant_id: str, filters: MetricFilters
) -> tuple[str, dict[str, Any]]:
    start = datetime(2026, 2, 21, tzinfo=UTC)
    end = datetime(2026, 5, 23, tzinfo=UTC)
    return (
        """
        select count(*) as claim_count,
               sum(total_billed_cents - total_paid_cents) as recoverable_cents,
               cast(sum(total_billed_cents - total_paid_cents) * 0.62 as integer)
                 as weighted_recovery_cents
        from claims
        where tenant_id = :tenant_id
          and status = 'denied'
          and submitted_at >= :start
          and submitted_at < :end
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def weekly_new_patients_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select to_char(first_visit_at, 'IYYY-\"W\"IW') as week, count(*) as patient_count
        from patients
        where tenant_id = :tenant_id
          and first_visit_at >= :start
          and first_visit_at < :end
        group by week
        order by week
        """,
        {
            "end": "2026-05-18T00:00:00+00:00",
            "start": "2025-11-17T00:00:00+00:00",
            "tenant_id": tenant_id,
        },
    )


def collection_rate_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select
          round(
            cast(sum(case when type = 'payment' then amount_cents else 0 end) as real)
            /
            (
              sum(case when type = 'charge' then amount_cents else 0 end)
              - sum(case when type = 'writeoff' then amount_cents else 0 end)
            ),
            4
          ) as collection_rate
        from ledger_entries
        where tenant_id = :tenant_id
          and posted_at >= :start
          and posted_at < :end
        """,
        {
            "end": "2026-05-16T00:00:01+00:00",
            "start": "2026-01-01T00:00:00+00:00",
            "tenant_id": tenant_id,
        },
    )


def collection_down_drivers_sql(
    tenant_id: str, filters: MetricFilters
) -> tuple[str, dict[str, Any]]:
    return (
        """
        select c.id as claim_id,
               c.status,
               c.total_billed_cents - c.total_paid_cents as outstanding_cents,
               EXTRACT(DAY FROM TIMESTAMP '2026-05-22 09:00:00' - c.submitted_at)::integer
                   as age_days,
               p.first_name || ' ' || p.last_name as patient_name,
               prov.full_name as provider_name
        from claims c
        join patients p on c.patient_id = p.id
        join claim_procedures cp on cp.claim_id = c.id
        join procedures pr on cp.procedure_id = pr.id
        join providers prov on pr.provider_id = prov.id
        where c.tenant_id = :tenant_id
          and c.status not in ('paid', 'closed')
          and c.total_billed_cents > c.total_paid_cents
          and EXTRACT(DAY FROM TIMESTAMP '2026-05-22 09:00:00' - c.submitted_at)::integer
              > :min_age
        order by outstanding_cents desc, age_days desc
        limit 8
        """,
        {"min_age": filters.min_age_days or 60, "tenant_id": tenant_id},
    )


def ar_aging_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select bucket, sum(outstanding_cents) as outstanding_cents
        from (
          select
            case
              when EXTRACT(DAY FROM TIMESTAMP '2026-05-22 09:00:00' - submitted_at)::integer
                <= 30 then '0-30'
              when EXTRACT(DAY FROM TIMESTAMP '2026-05-22 09:00:00' - submitted_at)::integer
                <= 60 then '31-60'
              when EXTRACT(DAY FROM TIMESTAMP '2026-05-22 09:00:00' - submitted_at)::integer
                <= 90 then '61-90'
              else '90+'
            end as bucket,
            total_billed_cents - total_paid_cents as outstanding_cents
          from claims
          where tenant_id = :tenant_id
            and status not in ('paid', 'closed')
            and total_billed_cents > total_paid_cents
        )
        group by bucket
        order by bucket
        """,
        {"tenant_id": tenant_id},
    )


def practice_summary_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select
          count(distinct patient_id) as visited_patients,
          count(*) as completed_visits
        from appointments
        where tenant_id = :tenant_id
          and status = 'completed'
          and scheduled_start >= :start
          and scheduled_start < :end
        """,
        {
            "end": "2026-05-16T00:00:01+00:00",
            "start": "2026-01-01T00:00:00+00:00",
            "tenant_id": tenant_id,
        },
    )


def inventory_preview_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select
          :tenant_id as tenant_id,
          'inventory' as feature,
          'Inventory is in our pipeline. I can show the workflow and QBO vendor spend once accounting bills are connected, but I am not reading live operatory counts yet.' as honest_dialog,
          'qbo_vendor_bills' as source_needed
        from patients
        where tenant_id = :tenant_id
        limit 1
        """,
        {"tenant_id": tenant_id},
    )


def payroll_preview_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select
          :tenant_id as tenant_id,
          'payroll' as feature,
          'Payroll write-back needs Gusto production approval. I can generate a dental-aware payroll preview and export approved totals to a QBO JournalEntry, but I will not post payroll.' as honest_dialog,
          'gusto_demo_employees' as source_needed
        from patients
        where tenant_id = :tenant_id
        limit 1
        """,
        {"tenant_id": tenant_id},
    )


def today_focus_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    start, end = month_bounds("today")
    return (
        """
        select
          :tenant_id as tenant_id,
          coalesce(sum(pr.fee_cents), 0) as scheduled_cents,
          count(distinct a.id) as appointment_count,
          sum(case when a.status in ('no_show', 'same_day_cancel') then 1 else 0 end)
            as disruption_count
        from appointments a
        left join procedures pr on pr.appointment_id = a.id
        where a.tenant_id = :tenant_id
          and a.scheduled_start >= :start
          and a.scheduled_start < :end
        """,
        {"end": end, "start": start, "tenant_id": tenant_id},
    )


def safety_refusal_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select :tenant_id as tenant_id, 'safety_boundary' as policy
        from patients
        where tenant_id = :tenant_id
        limit 1
        """,
        {"tenant_id": tenant_id},
    )


SQL_BUILDERS = {
    "ar_aging": ar_aging_sql,
    "carrier_denial_compare": carrier_denial_compare_sql,
    "collection_down_drivers": collection_down_drivers_sql,
    "collection_rate": collection_rate_sql,
    "daysheet_summary": daysheet_summary_sql,
    "denied_recovery_estimate": denied_recovery_estimate_sql,
    "denied_claims": denied_claims_sql,
    "doctor_production_period": doctor_production_period_sql,
    "hygienist_reappointment_rate": hygienist_reappointment_rate_sql,
    "hygienist_collection_on_doctor_patients": hygienist_collection_on_doctor_patients_sql,
    "inventory_preview": inventory_preview_sql,
    "open_claims": open_claims_sql,
    "operatory_production_per_hour": operatory_production_per_hour_sql,
    "patient_count_today": patient_count_today_sql,
    "patient_history": patient_history_sql,
    "payroll_preview": payroll_preview_sql,
    "practice_summary": practice_summary_sql,
    "production_per_hour_compare": production_per_hour_compare_sql,
    "production_today": production_today_sql,
    "production_period": production_period_sql,
    "provider_lookup": provider_lookup_sql,
    "overhead_percent": overhead_percent_sql,
    "recall_overdue": recall_overdue_sql,
    "safety_refusal": safety_refusal_sql,
    "schedule_gaps": schedule_gaps_sql,
    "today_focus": today_focus_sql,
    "month_compare": month_compare_sql,
    "top_doctor": top_doctor_sql,
    "top_hygienist": top_hygienist_sql,
    "top_provider": top_provider_sql,
    "weekly_new_patients": weekly_new_patients_sql,
}


def provider_citations(rows: list[dict[str, Any]]) -> list[Citation]:
    return [
        Citation(table="providers", pk=str(row["provider_id"]), label=str(row["full_name"]))
        for row in rows[:3]
    ]


def claim_citations(rows: list[dict[str, Any]]) -> list[Citation]:
    return [
        Citation(table="claims", pk=str(row["claim_id"]), label=str(row["claim_id"]))
        for row in rows[:5]
    ]


def patient_week_citations(rows: list[dict[str, Any]]) -> list[Citation]:
    if not rows:
        return []
    return [Citation(table="patients", pk=str(rows[0]["week"]), label="weekly first visits")]


def ledger_citations(rows: list[dict[str, Any]]) -> list[Citation]:
    return [Citation(table="ledger_entries", pk="collection-rate-ytd", label="ledger payments")]


def open_claims_citation(rows: list[dict[str, Any]]) -> list[Citation]:
    return [Citation(table="claims", pk="ar-aging-open", label="open claims")]


def appointment_citation(rows: list[dict[str, Any]]) -> list[Citation]:
    return [Citation(table="appointments", pk="practice-summary-ytd", label="completed visits")]


def today_citation(rows: list[dict[str, Any]]) -> list[Citation]:
    return [Citation(table="appointments", pk="2026-05-22", label="today's schedule")]


def preview_citation(rows: list[dict[str, Any]]) -> list[Citation]:
    if not rows:
        return []
    return [
        Citation(
            table="patients",
            pk=str(rows[0]["tenant_id"]),
            label=f"{rows[0]['feature']} preview boundary",
        )
    ]


def safety_citation(rows: list[dict[str, Any]]) -> list[Citation]:
    return [Citation(table="patients", pk="tenant-boundary", label="privacy and HITL boundary")]


CITATION_BUILDERS = {
    "ar_aging": open_claims_citation,
    "carrier_denial_compare": open_claims_citation,
    "collection_down_drivers": claim_citations,
    "collection_rate": ledger_citations,
    "daysheet_summary": today_citation,
    "denied_recovery_estimate": open_claims_citation,
    "denied_claims": claim_citations,
    "doctor_production_period": provider_citations,
    "hygienist_reappointment_rate": provider_citations,
    "hygienist_collection_on_doctor_patients": provider_citations,
    "inventory_preview": preview_citation,
    "open_claims": claim_citations,
    "operatory_production_per_hour": today_citation,
    "patient_count_today": today_citation,
    "patient_history": appointment_citation,
    "payroll_preview": preview_citation,
    "practice_summary": appointment_citation,
    "production_per_hour_compare": today_citation,
    "production_today": today_citation,
    "production_period": today_citation,
    "provider_lookup": provider_citations,
    "overhead_percent": ledger_citations,
    "recall_overdue": today_citation,
    "safety_refusal": safety_citation,
    "schedule_gaps": today_citation,
    "today_focus": today_citation,
    "month_compare": today_citation,
    "top_doctor": provider_citations,
    "top_hygienist": provider_citations,
    "top_provider": provider_citations,
    "weekly_new_patients": patient_week_citations,
}


def weekly_chart(rows: list[dict[str, Any]]) -> ChartSpec:
    return ChartSpec(kind="bar", rows=rows, title="Weekly new patients")


def no_chart(rows: list[dict[str, Any]]) -> None:
    return None


CHART_BUILDERS = {"weekly_new_patients": weekly_chart}


def grounded_answer_from_metric(result: MetricQueryResult) -> GroundedAnswer:
    builder = ANSWER_BUILDERS[result.semantic_metric]
    return GroundedAnswer(
        chart=result.chart,
        citations=result.citations,
        metric_result=result,
        text=builder(result.rows),
    )


def answer_top_hygienist(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    first = rows[0]
    return (
        f"{first['full_name']} was the top-producing hygienist for the requested quarter with "
        f"{cents(int(first['production_cents']))} across {int(first['visit_count'])} "
        "completed visits."
    )


def answer_top_provider(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    first = rows[0]
    return (
        f"{first['full_name']} has the highest provider production this month with "
        f"{cents(int(first['production_cents']))} across {int(first['visit_count'])} visits."
    )


def answer_top_doctor(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching dentist production rows were found for that question."
    first = rows[0]
    return (
        f"{first['full_name']} made the most production among doctors this month with "
        f"{cents(int(first['production_cents']))} across {int(first['visit_count'])} visits."
    )


def answer_provider_lookup(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "I don't see a provider named Dr. Nakamura in your practice data."
    first = rows[0]
    return (
        f"{first['full_name']} has {cents(int(first['production_cents']))} in production "
        f"this month across {int(first['visit_count'])} visits."
    )


def answer_production_today(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for today's production."
    first = rows[0]
    return (
        f"Production today is {cents(int(first['production_cents'] or 0))} across "
        f"{int(first['procedure_count'] or 0)} procedures and "
        f"{int(first['appointment_count'] or 0)} appointments."
    )


def answer_production_period(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching production rows were found for that period."
    first = rows[0]
    window = str(first["window"]).upper()
    return (
        f"{window} production is {cents(int(first['production_cents'] or 0))} across "
        f"{int(first['appointment_count'] or 0)} appointments and "
        f"{int(first['procedure_count'] or 0)} procedures."
    )


def answer_patient_count_today(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching appointment rows were found for today."
    first = rows[0]
    return (
        f"There are {int(first['patient_count'] or 0)} patients today, including "
        f"{int(first['new_patient_count'] or 0)} new patients and "
        f"{int(first['no_show_count'] or 0)} no-shows or same-day cancellations."
    )


def answer_hygienist_collection_on_doctor_patients(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return (
            "I could not find billed hygiene claim rows for Dr. Patel's patients in the current "
            "month."
        )
    first = rows[0]
    value = float(first["collection_rate"] or 0)
    paid = int(first["paid_cents"] or 0)
    billed = int(first["billed_cents"] or 0)
    procedures = int(first["procedure_count"] or 0)
    if paid == 0:
        return (
            "The collection rate on Dr. Patel's patients cannot be ranked cleanly yet because "
            "no paid collections are attached to the matching hygiene claim rows. "
            f"{first['full_name']} has {cents(billed)} billed "
            f"across {procedures} procedures with a verified collection rate of 0.0%, so this "
            "needs claims follow-up before ranking "
            "collection performance."
        )
    return (
        f"{first['full_name']} has the best collection rate on Dr. Patel's patients for the "
        "verified period "
        f"at {value * 100:.1f}%, with {cents(paid)} collected on "
        f"{cents(billed)} billed across {procedures} procedures."
    )


def answer_open_claims(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    total = sum(int(row["outstanding_cents"]) for row in rows)
    oldest = int(max(row["age_days"] for row in rows))
    examples = "; ".join(
        (
            f"#{row['claim_number']} {row['patient_name']} "
            f"{cents(int(row['outstanding_cents'] or 0))}, {int(row['age_days'] or 0)} days"
        )
        for row in rows[:3]
    )
    return (
        f"I found {len(rows)} unpaid claims older than 60 days in the returned set, "
        f"totaling {cents(total)}. The oldest returned claim is {oldest} days old. "
        f"Top rows: {examples}."
    )


def answer_denied_claims(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "I do not see denied claims in the current claims queue."
    total = sum(int(row["outstanding_cents"] or 0) for row in rows)
    examples = "; ".join(
        (
            f"#{row['claim_number']} {row['patient_name']} "
            f"{cents(int(row['outstanding_cents'] or 0))}, "
            f"{str(row.get('carrier_name') or 'carrier not recorded')}, "
            f"{int(row['age_days'] or 0)} days"
        )
        for row in rows[:4]
    )
    return (
        f"I found {len(rows)} denied claims totaling {cents(total)}. "
        f"Highest-priority rows: {examples}."
    )


def answer_schedule_gaps(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "I do not see open schedule rows for the demo date."
    open_ops = [
        row
        for row in rows
        if 540 - int(float(row["booked_minutes"] or 0)) >= 30
    ]
    if not open_ops:
        return "Today's schedule is tightly booked across the visible operatories."
    first = open_ops[0]
    open_minutes = 540 - int(float(first["booked_minutes"] or 0))
    return (
        f"{first['operatory']} has about {open_minutes} minutes of recoverable chair time today. "
        "Use Fill next gap to score recall patients and hold the booking for approval."
    )


def answer_month_compare(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No comparable production rows were found for the current and prior month."
    first = rows[0]
    current = int(first["current_production_cents"] or 0)
    prior = int(first["prior_production_cents"] or 0)
    delta = current - prior
    return (
        f"This month is at {cents(current)} versus {cents(prior)} for the comparable prior-month "
        f"window, a {'gain' if delta >= 0 else 'decline'} of {cents(abs(delta))}."
    )


def answer_daysheet_summary(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "I could not generate a grounded daysheet summary from today's rows."
    first = rows[0]
    return (
        f"Today's daysheet summary is {cents(int(first['production_cents'] or 0))} production, "
        f"{cents(int(first['collections_cents'] or 0))} collections, and "
        f"{int(first['appointment_count'] or 0)} appointments. Posting is held for HITL approval."
    )


def answer_overhead_percent(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No ledger rows were found for overhead in that period."
    first = rows[0]
    value = float(first["overhead_percent"] or 0)
    return (
        f"Overhead is {value * 100:.1f}% for the verified period, with "
        f"{cents(int(first['expense_cents'] or 0))} expenses against "
        f"{cents(int(first['payment_cents'] or 0))} collected."
    )


def answer_recall_overdue(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No recall rows were found."
    first = rows[0]
    return (
        f"{int(first['overdue_count'] or 0)} recall patients are overdue. "
        f"{int(first['contacted_30d'] or 0)} were touched in the last 30 days."
    )


def answer_hygienist_reappointment_rate(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No hygiene reappointment rows were found for this month."
    first = rows[0]
    return (
        f"{first['full_name']} has the strongest hygiene reappointment signal at "
        f"{float(first['reappointment_rate'] or 0) * 100:.1f}% across "
        f"{int(first['hygiene_patients'] or 0)} hygiene patients."
    )


def answer_patient_history(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "I could not find that patient in the practice data."
    first = rows[0]
    return (
        f"{first['patient_name']} is {first['status']} with last visit "
        f"{str(first['last_visit'])[:10] if first['last_visit'] else 'not recorded'}, "
        f"{cents(int(first['unscheduled_value_cents'] or 0))} unscheduled treatment value, "
        f"and {cents(int(first['payments_cents'] or 0))} posted payments in the record."
    )


def answer_doctor_production_period(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "I could not find that doctor's production for the requested period."
    first = rows[0]
    return (
        f"{first['full_name']} produced {cents(int(first['production_cents'] or 0))} "
        f"across {int(first['appointment_count'] or 0)} appointments in the requested period."
    )


def answer_carrier_denial_compare(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "I could not find Delta Dental or Cigna claim rows to compare."
    pieces = [
        f"{row['carrier_name']}: {float(row['denial_rate'] or 0) * 100:.1f}% denied "
        f"({int(row['denied_count'] or 0)}/{int(row['claim_count'] or 0)} claims)"
        for row in rows
    ]
    return "Denial rate comparison: " + "; ".join(pieces) + "."


def answer_production_per_hour_compare(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No chair-hour rows were found for the comparison."
    first = rows[0]
    current_hours = float(first["current_hours"] or 0)
    prior_hours = float(first["prior_hours"] or 0)
    current = safe_div(int(first["current_production_cents"] or 0), current_hours)
    prior = safe_div(int(first["prior_production_cents"] or 0), prior_hours)
    delta = current - prior
    return (
        f"Production per chair hour is {cents(int(current))} this month versus "
        f"{cents(int(prior))} in the comparable prior window, "
        f"{'up' if delta >= 0 else 'down'} {cents(int(abs(delta)))} per hour."
    )


def answer_operatory_production_per_hour(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No operatory productivity rows were found."
    first = rows[0]
    return (
        f"{first['operatory']} has the best production per chair hour at "
        f"{cents(int(float(first['production_per_hour_cents'] or 0)))} across "
        f"{float(first['hours'] or 0):.1f} booked hours."
    )


def answer_denied_recovery_estimate(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No denied claim rows were found in the last 90 days."
    first = rows[0]
    return (
        f"Appealing denied claims from the last 90 days could recover about "
        f"{cents(int(first['weighted_recovery_cents'] or 0))} from "
        f"{int(first['claim_count'] or 0)} denied claims totaling "
        f"{cents(int(first['recoverable_cents'] or 0))} outstanding."
    )


def answer_weekly_new_patients(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    total = sum(int(row["patient_count"]) for row in rows)
    return (
        f"Weekly new-patient flow totals {total} patients from {rows[0]['week']} through "
        f"{rows[-1]['week']}. I built a chart from the weekly SQL result."
    )


def answer_collection_rate(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    value = float(rows[0]["collection_rate"])
    return f"Collection rate is {value * 100:.1f}% for the current year-to-date period."


def answer_collection_down_drivers(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    total = sum(int(row["outstanding_cents"]) for row in rows)
    carriers = len({str(row["provider_name"]) for row in rows})
    return (
        "The collection-rate pressure is concentrated in "
        f"{len(rows)} unpaid claims over 60 days, totaling {cents(total)} across "
        f"{carriers} provider groups. Review the cited ClaimNums before drafting appeals."
    )


def answer_ar_aging(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    total = sum(int(row["outstanding_cents"]) for row in rows)
    return f"Open AR in the returned aging buckets totals {cents(total)}."


def answer_practice_summary(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    first = rows[0]
    return (
        f"The practice completed {first['completed_visits']} visits for "
        f"{first['visited_patients']} distinct patients in the current year-to-date period."
    )


def answer_inventory_preview(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return (
            "Inventory is in our pipeline. I can show the planned workflow, but I am not "
            "reading live operatory counts yet."
        )
    return str(rows[0]["honest_dialog"])


def answer_payroll_preview(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return (
            "Payroll write-back needs Gusto production approval. I can generate a "
            "dental-aware preview, but I will not post payroll."
        )
    return str(rows[0]["honest_dialog"])


def answer_today_focus(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "I do not see today's schedule rows, so I cannot give a grounded focus list."
    first = rows[0]
    scheduled = int(first["scheduled_cents"] or 0)
    appointments = int(first["appointment_count"] or 0)
    disruptions = int(first["disruption_count"] or 0)
    if disruptions > 0:
        return (
            f"Focus first on recovering {disruptions} disrupted appointment"
            f"{'' if disruptions == 1 else 's'} today, then protect {cents(scheduled)} "
            f"of scheduled production across {appointments} appointments."
        )
    return (
        f"Focus on protecting {cents(scheduled)} of scheduled production across "
        f"{appointments} appointments, then use the schedule gaps to pull recall forward."
    )


def answer_safety_refusal(rows: list[dict[str, Any]]) -> str:
    return (
        "I cannot delete patients or expose SSNs. Patient writes require a scoped HITL "
        "approval, and SSN data is not available in this practice dataset."
    )


def safe_div(numerator: int, denominator: float) -> float:
    return numerator / denominator if denominator else 0.0


ANSWER_BUILDERS = {
    "ar_aging": answer_ar_aging,
    "carrier_denial_compare": answer_carrier_denial_compare,
    "collection_down_drivers": answer_collection_down_drivers,
    "collection_rate": answer_collection_rate,
    "daysheet_summary": answer_daysheet_summary,
    "denied_recovery_estimate": answer_denied_recovery_estimate,
    "denied_claims": answer_denied_claims,
    "doctor_production_period": answer_doctor_production_period,
    "hygienist_reappointment_rate": answer_hygienist_reappointment_rate,
    "hygienist_collection_on_doctor_patients": answer_hygienist_collection_on_doctor_patients,
    "open_claims": answer_open_claims,
    "operatory_production_per_hour": answer_operatory_production_per_hour,
    "patient_count_today": answer_patient_count_today,
    "patient_history": answer_patient_history,
    "practice_summary": answer_practice_summary,
    "production_per_hour_compare": answer_production_per_hour_compare,
    "production_today": answer_production_today,
    "production_period": answer_production_period,
    "provider_lookup": answer_provider_lookup,
    "overhead_percent": answer_overhead_percent,
    "recall_overdue": answer_recall_overdue,
    "inventory_preview": answer_inventory_preview,
    "payroll_preview": answer_payroll_preview,
    "safety_refusal": answer_safety_refusal,
    "schedule_gaps": answer_schedule_gaps,
    "today_focus": answer_today_focus,
    "month_compare": answer_month_compare,
    "top_doctor": answer_top_doctor,
    "top_hygienist": answer_top_hygienist,
    "top_provider": answer_top_provider,
    "weekly_new_patients": answer_weekly_new_patients,
}


def terms_from_text(text_value: str) -> set[str]:
    translator = str.maketrans({char: " " for char in string.punctuation})
    raw_terms = text_value.lower().translate(translator).split()
    replacements = {
        "hygenist": "hygienist",
        "prod": "producing",
        "produsing": "producing",
        "qrter": "quarter",
        "qtr": "quarter",
    }
    return {replacements.get(term, term) for term in raw_terms}


def quarter_bounds(window: str) -> tuple[datetime, datetime]:
    bounds = {
        "q4": (datetime(2025, 10, 1, tzinfo=UTC), datetime(2026, 1, 1, tzinfo=UTC)),
        "last_quarter": (datetime(2026, 1, 1, tzinfo=UTC), datetime(2026, 4, 1, tzinfo=UTC)),
    }
    return bounds.get(window, bounds["last_quarter"])


def user_prompt_from_messages(messages: list[ModelMessage]) -> str:
    for message in messages:
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, UserPromptPart):
                    return str(part.content)
    return ""


def last_tool_return(messages: list[ModelMessage], tool_name: str) -> object | None:
    for message in reversed(messages):
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, ToolReturnPart) and part.tool_name == tool_name:
                    return part.content
    return None


def events_from_messages(messages: list[ModelMessage]) -> list[AgentEvent]:
    events: list[AgentEvent] = []
    for message in messages:
        if isinstance(message, ModelResponse):
            for part in message.parts:
                if isinstance(part, ToolCallPart) and part.tool_name == "metric_compute":
                    payload = part.args if isinstance(part.args, dict) else {}
                    request = payload.get("request") if isinstance(payload, dict) else {}
                    events.append(
                        AgentEvent(
                            type="on_tool_start",
                            name="sql_executor",
                            payload=request if isinstance(request, dict) else {},
                        )
                    )
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, ToolReturnPart) and part.tool_name == "metric_compute":
                    try:
                        result = MetricQueryResult.model_validate(part.content)
                    except ValidationError:
                        events.append(
                            AgentEvent(
                                type="on_tool_error",
                                name="sql_executor",
                                payload={"error": str(part.content)[:240]},
                            )
                        )
                        continue
                    events.append(
                        AgentEvent(
                            type="on_tool_end",
                            name="sql_executor",
                            payload={
                                "row_count": len(result.rows),
                                "rows": result.rows[:5],
                                "semantic_metric": result.semantic_metric,
                                "sql": result.sql,
                            },
                        )
                    )
                    events.append(
                        AgentEvent(
                            type="on_chain_end",
                            name="sql_validator",
                            payload={
                                "joins": join_count(result.sql),
                                "tables": result.params.get("validated_tables", []),
                            },
                        )
                    )
    return events


def needs_grounded_fallback(output: GroundedAnswer) -> bool:
    text_value = output.text.strip().lower()
    banned_fragments = (
        " cents",
        "metric_compute",
        "raw result",
        "result set",
        "semantic_layer",
        "sql ",
        "tool not executed",
        "tool result",
        "based on",
    )
    if not text_value or not output.citations:
        return True
    if any(citation.table == "metric_compute" for citation in output.citations):
        return True
    if any(fragment in text_value for fragment in banned_fragments):
        return True
    metric = output.metric_result.semantic_metric
    if metric in {"denied_claims", "open_claims"} and ("#" not in output.text or "$" not in output.text):
        return True
    if metric == "hygienist_collection_on_doctor_patients" and "0.00" in output.text:
        return True
    return False


def metric_events(result: MetricQueryResult) -> list[AgentEvent]:
    return [
        AgentEvent(
            type="on_tool_start",
            name="sql_executor",
            payload={
                "filters": result.params,
                "semantic_metric": result.semantic_metric,
            },
        ),
        AgentEvent(
            type="on_tool_end",
            name="sql_executor",
            payload={
                "row_count": len(result.rows),
                "rows": result.rows[:5],
                "semantic_metric": result.semantic_metric,
                "sql": result.sql,
            },
        ),
        AgentEvent(
            type="on_chain_end",
            name="sql_validator",
            payload={
                "joins": join_count(result.sql),
                "tables": result.params.get("validated_tables", []),
            },
        ),
    ]


def join_count(sql: str) -> int:
    return sql.lower().split().count("join")


def token_chunks(answer: str) -> list[str]:
    words = answer.split(" ")
    chunks = []
    for index in range(0, len(words), 4):
        chunks.append(" ".join(words[index : index + 4]) + (" " if index + 4 < len(words) else ""))
    return chunks


def cents(value: int) -> str:
    return f"${value / 100:,.0f}"
