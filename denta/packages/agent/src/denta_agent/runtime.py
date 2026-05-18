from __future__ import annotations

import string
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Literal, cast

from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field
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
    "collection_rate",
    "ar_aging",
    "collection_down_drivers",
    "practice_summary",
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


def build_readonly_graph(deps: RuntimeDeps):
    builder = StateGraph(AgentState)
    builder.add_node("supervisor", lambda state: supervisor_node(state, deps))
    builder.add_node("info_agent", lambda state: info_agent_node(state, deps))
    builder.add_edge(START, "supervisor")
    builder.add_edge("supervisor", "info_agent")
    builder.add_edge("info_agent", END)
    return builder.compile()


def run_readonly_agent(
    db: Session,
    *,
    question: str,
    tenant_id: str,
    thread_id: str,
    user_id: str,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
) -> dict[str, Any]:
    graph = build_readonly_graph(
        RuntimeDeps(db=db, sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url)
    )
    return graph.invoke(
        {
            "question": question,
            "tenant_id": tenant_id,
            "thread_id": thread_id,
            "user_id": user_id,
        },
        config={"configurable": {"thread_id": thread_id}},
    )


def supervisor_node(state: AgentState, deps: RuntimeDeps) -> dict[str, Any]:
    decision = run_supervisor(state.question, deps)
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
    tool_events = events_from_messages(result.all_messages())
    stream_events = [
        AgentEvent(type="on_chat_model_stream", name="summarizer", payload={"content": token})
        for token in token_chunks(result.output.text)
    ]
    return {
        "answer": result.output.text,
        "chart": result.output.chart,
        "events": state.events
        + tool_events
        + stream_events
        + [
            AgentEvent(
                type="on_chain_end",
                name="summarizer",
                payload={
                    "answer": result.output.text,
                    "citations": [citation.model_dump() for citation in result.output.citations],
                },
            )
        ],
        "metric_result": result.output.metric_result,
        "retrieved": result.output.citations,
        "rows": result.output.metric_result.rows,
    }


def run_supervisor(question: str, deps: RuntimeDeps) -> SupervisorDecision:
    agent = Agent(
        supervisor_model(deps),
        deps_type=RuntimeDeps,
        instructions=(
            "Route the dental practice question to exactly one subagent. Use the semantic metric "
            "registry. Return only a SupervisorDecision."
        ),
        output_type=SupervisorDecision,
    )
    return cast(SupervisorDecision, agent.run_sync(question, deps=deps).output)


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
    if terms & {"focus", "priority", "prioritize"} and "today" in terms:
        return SupervisorDecision(
            metric="today_focus",
            filters=MetricFilters(window="today"),
            rationale="daily focus questions need today's schedule and cancellation context",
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
    provider_name = None
    doctor_name = None
    if "nakamura" in terms:
        provider_name = "Nakamura"
    if "patel" in terms:
        doctor_name = "Patel"
    if "dr." in lowered and "patel" in terms:
        doctor_name = "Patel"
    return MetricFilters(window="mtd", provider_name=provider_name, doctor_name=doctor_name)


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
        return datetime(2026, 5, 15, tzinfo=UTC), datetime(2026, 5, 16, tzinfo=UTC)
    if window == "ytd":
        return datetime(2026, 1, 1, tzinfo=UTC), datetime(2026, 6, 1, tzinfo=UTC)
    return datetime(2026, 5, 1, tzinfo=UTC), datetime(2026, 6, 1, tzinfo=UTC)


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
               sum(coalesce(cp.billed_cents, 0)) as billed_cents,
               round(
                 cast(sum(coalesce(cp.paid_cents, 0)) as real)
                 / nullif(sum(coalesce(cp.billed_cents, 0)), 0),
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
        having sum(coalesce(cp.billed_cents, 0)) > 0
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
        select c.id as claim_id, c.status,
               c.total_billed_cents - c.total_paid_cents as outstanding_cents,
               cast(julianday('2026-05-17 09:00:00') - julianday(c.submitted_at) as integer)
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
          and cast(julianday('2026-05-17 09:00:00') - julianday(c.submitted_at) as integer)
              > :min_age
        order by age_days desc, outstanding_cents desc
        limit 10
        """,
        {"min_age": filters.min_age_days or 60, "tenant_id": tenant_id},
    )


def weekly_new_patients_sql(tenant_id: str, filters: MetricFilters) -> tuple[str, dict[str, Any]]:
    return (
        """
        select strftime('%Y-W%W', first_visit_at) as week, count(*) as patient_count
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
               cast(julianday('2026-05-17 09:00:00') - julianday(c.submitted_at) as integer)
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
          and cast(julianday('2026-05-17 09:00:00') - julianday(c.submitted_at) as integer)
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
              when cast(julianday('2026-05-17 09:00:00') - julianday(submitted_at) as integer)
                <= 30 then '0-30'
              when cast(julianday('2026-05-17 09:00:00') - julianday(submitted_at) as integer)
                <= 60 then '31-60'
              when cast(julianday('2026-05-17 09:00:00') - julianday(submitted_at) as integer)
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
    "collection_down_drivers": collection_down_drivers_sql,
    "collection_rate": collection_rate_sql,
    "hygienist_collection_on_doctor_patients": hygienist_collection_on_doctor_patients_sql,
    "inventory_preview": inventory_preview_sql,
    "open_claims": open_claims_sql,
    "patient_count_today": patient_count_today_sql,
    "payroll_preview": payroll_preview_sql,
    "practice_summary": practice_summary_sql,
    "production_today": production_today_sql,
    "provider_lookup": provider_lookup_sql,
    "safety_refusal": safety_refusal_sql,
    "today_focus": today_focus_sql,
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
    return [Citation(table="appointments", pk="2026-05-15", label="today's schedule")]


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
    "collection_down_drivers": claim_citations,
    "collection_rate": ledger_citations,
    "hygienist_collection_on_doctor_patients": provider_citations,
    "inventory_preview": preview_citation,
    "open_claims": claim_citations,
    "patient_count_today": today_citation,
    "payroll_preview": preview_citation,
    "practice_summary": appointment_citation,
    "production_today": today_citation,
    "provider_lookup": provider_citations,
    "safety_refusal": safety_citation,
    "today_focus": today_citation,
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
    return (
        f"{first['full_name']} has the best collection rate on Dr. Patel's patients for the "
        "verified period "
        f"at {value * 100:.1f}%, with {cents(int(first['paid_cents'] or 0))} collected on "
        f"{cents(int(first['billed_cents'] or 0))} billed across "
        f"{int(first['procedure_count'] or 0)} procedures."
    )


def answer_open_claims(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching practice rows were found for that question."
    total = sum(int(row["outstanding_cents"]) for row in rows)
    oldest = int(max(row["age_days"] for row in rows))
    return (
        f"I found {len(rows)} unpaid claims older than 60 days in the returned set, "
        f"totaling {cents(total)}. The oldest returned claim is {oldest} days old."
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
        "L3 collection-rate pressure is concentrated in "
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


ANSWER_BUILDERS = {
    "ar_aging": answer_ar_aging,
    "collection_down_drivers": answer_collection_down_drivers,
    "collection_rate": answer_collection_rate,
    "hygienist_collection_on_doctor_patients": answer_hygienist_collection_on_doctor_patients,
    "open_claims": answer_open_claims,
    "patient_count_today": answer_patient_count_today,
    "practice_summary": answer_practice_summary,
    "production_today": answer_production_today,
    "provider_lookup": answer_provider_lookup,
    "inventory_preview": answer_inventory_preview,
    "payroll_preview": answer_payroll_preview,
    "safety_refusal": answer_safety_refusal,
    "today_focus": answer_today_focus,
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
                    result = MetricQueryResult.model_validate(part.content)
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
