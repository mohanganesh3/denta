from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import sqlglot
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session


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


class AgentState(BaseModel):
    question: str
    tenant_id: str
    thread_id: str
    user_id: str
    intent: str = ""
    plan: list[str] = Field(default_factory=list)
    retrieved: list[Citation] = Field(default_factory=list)
    sql: str = ""
    sql_params: dict[str, Any] = Field(default_factory=dict)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    chart: ChartSpec | None = None
    answer: str = ""
    events: list[AgentEvent] = Field(default_factory=list)


@dataclass(frozen=True)
class RuntimeDeps:
    db: Session


def build_readonly_graph(deps: RuntimeDeps):
    builder = StateGraph(AgentState)
    builder.add_node("router", router_node)
    builder.add_node("planner", planner_node)
    builder.add_node("retriever", lambda state: retriever_node(state, deps))
    builder.add_node("sql_drafter", sql_drafter_node)
    builder.add_node("sql_validator", sql_validator_node)
    builder.add_node("sql_executor", lambda state: sql_executor_node(state, deps))
    builder.add_node("chart_builder", chart_builder_node)
    builder.add_node("summarizer", summarizer_node)
    builder.add_edge(START, "router")
    builder.add_edge("router", "planner")
    builder.add_edge("planner", "retriever")
    builder.add_edge("retriever", "sql_drafter")
    builder.add_edge("sql_drafter", "sql_validator")
    builder.add_edge("sql_validator", "sql_executor")
    builder.add_edge("sql_executor", "chart_builder")
    builder.add_edge("chart_builder", "summarizer")
    builder.add_edge("summarizer", END)
    return builder.compile()


def run_readonly_agent(db: Session, *, question: str, tenant_id: str, thread_id: str, user_id: str):
    graph = build_readonly_graph(RuntimeDeps(db=db))
    return graph.invoke(
        {
            "question": question,
            "tenant_id": tenant_id,
            "thread_id": thread_id,
            "user_id": user_id,
        },
        config={"configurable": {"thread_id": thread_id}},
    )


def router_node(state: AgentState) -> dict[str, Any]:
    normalized = normalize(state.question)
    if {"claim", "claims"} & set(normalized):
        intent = "open_claims"
    elif "hygienist" in normalized and {"top", "highest", "most", "grossing"} & set(normalized):
        intent = "top_hygienist"
    elif "new" in normalized and "patients" in normalized and {"week", "weekly", "plot"} & set(
        normalized
    ):
        intent = "weekly_new_patients"
    elif "collection" in normalized and "rate" in normalized:
        intent = "collection_rate"
    elif "ar" in normalized and "aging" in normalized:
        intent = "ar_aging"
    else:
        intent = "practice_summary"
    return {
        "intent": intent,
        "events": state.events
        + [AgentEvent(type="on_chain_end", name="router", payload={"intent": intent})],
    }


def planner_node(state: AgentState) -> dict[str, Any]:
    steps = [
        "resolve tenant scope",
        "draft a read-only SQL statement",
        "validate the statement",
        "execute against seeded practice rows",
        "summarize with citations",
    ]
    return {
        "plan": steps,
        "events": state.events
        + [AgentEvent(type="on_chain_end", name="planner", payload={"steps": steps})],
    }


def retriever_node(state: AgentState, deps: RuntimeDeps) -> dict[str, Any]:
    rows = deps.db.execute(
        text(
            """
            select id, title
            from documents
            where tenant_id = :tenant_id
            order by id
            limit 2
            """
        ),
        {"tenant_id": state.tenant_id},
    ).mappings()
    citations = [
        Citation(table="documents", pk=str(row["id"]), label=str(row["title"])) for row in rows
    ]
    return {
        "retrieved": citations,
        "events": state.events
        + [
            AgentEvent(
                type="on_tool_end",
                name="retriever",
                payload={"citations": [citation.model_dump() for citation in citations]},
            )
        ],
    }


def sql_drafter_node(state: AgentState) -> dict[str, Any]:
    sql, params = draft_sql(state)
    return {
        "sql": sql,
        "sql_params": params,
        "events": state.events
        + [AgentEvent(type="on_tool_start", name="sql_drafter", payload={"intent": state.intent})],
    }


def sql_validator_node(state: AgentState) -> dict[str, Any]:
    parsed = sqlglot.parse_one(state.sql, read="sqlite")
    if parsed.key.upper() != "SELECT":
        raise ValueError("agent SQL must be read-only")
    tables = {table.name for table in parsed.find_all(sqlglot.expressions.Table)}
    allowed = {
        "appointments",
        "patients",
        "procedures",
        "providers",
        "ledger_entries",
        "claims",
        "claim_procedures",
        "documents",
    }
    blocked = tables - allowed
    if blocked:
        raise ValueError(f"agent SQL uses out-of-scope tables: {sorted(blocked)}")
    return {
        "events": state.events
        + [
            AgentEvent(
                type="on_tool_end",
                name="sql_validator",
                payload={"tables": sorted(tables)},
            )
        ],
    }


def sql_executor_node(state: AgentState, deps: RuntimeDeps) -> dict[str, Any]:
    rows = [
        dict(row)
        for row in deps.db.execute(text(state.sql), state.sql_params).mappings().fetchmany(1000)
    ]
    return {
        "rows": rows,
        "events": state.events
        + [
            AgentEvent(type="on_tool_start", name="sql_executor", payload={"sql": state.sql}),
            AgentEvent(
                type="on_tool_end",
                name="sql_executor",
                payload={"row_count": len(rows), "rows": rows[:5]},
            ),
        ],
    }


def chart_builder_node(state: AgentState) -> dict[str, Any]:
    chart = None
    if state.intent == "weekly_new_patients":
        chart = ChartSpec(kind="bar", title="Weekly new patients", rows=state.rows)
    return {
        "chart": chart,
        "events": state.events
        + [
            AgentEvent(
                type="on_chain_end",
                name="chart_builder",
                payload=chart.model_dump() if chart else {"kind": "none"},
            )
        ],
    }


def summarizer_node(state: AgentState) -> dict[str, Any]:
    answer, citations = summarize(state)
    stream_events = [
        AgentEvent(type="on_chat_model_stream", name="summarizer", payload={"content": token})
        for token in token_chunks(answer)
    ]
    return {
        "answer": answer,
        "retrieved": citations or state.retrieved,
        "events": state.events
        + stream_events
        + [
            AgentEvent(
                type="on_chain_end",
                name="summarizer",
                payload={
                    "answer": answer,
                    "citations": [citation.model_dump() for citation in citations],
                },
            )
        ],
    }


def draft_sql(state: AgentState) -> tuple[str, dict[str, Any]]:
    params: dict[str, Any] = {"tenant_id": state.tenant_id}
    if state.intent == "top_hygienist":
        start, end = quarter_bounds_for_text(state.question)
        params |= {"start": start.isoformat(), "end": end.isoformat()}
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
            params,
        )
    if state.intent == "open_claims":
        params["min_age"] = 60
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
            params,
        )
    if state.intent == "weekly_new_patients":
        params |= {"start": "2025-11-17T00:00:00+00:00", "end": "2026-05-18T00:00:00+00:00"}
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
            params,
        )
    if state.intent == "collection_rate":
        return collection_rate_sql(params)
    if state.intent == "ar_aging":
        return ar_aging_sql(params)
    return practice_summary_sql(params)


def collection_rate_sql(params: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    params |= {"start": "2026-01-01T00:00:00+00:00", "end": "2026-05-16T00:00:01+00:00"}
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
        params,
    )


def ar_aging_sql(params: dict[str, Any]) -> tuple[str, dict[str, Any]]:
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
        params,
    )


def practice_summary_sql(params: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    params |= {"start": "2026-01-01T00:00:00+00:00", "end": "2026-05-16T00:00:01+00:00"}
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
        params,
    )


def summarize(state: AgentState) -> tuple[str, list[Citation]]:
    if not state.rows:
        return "No matching practice rows were found for that question.", []
    first = state.rows[0]
    if state.intent == "top_hygienist":
        name = str(first["full_name"])
        amount = cents(int(first["production_cents"]))
        visits = int(first["visit_count"])
        citation = Citation(table="providers", pk=str(first["provider_id"]), label=name)
        return (
            f"{name} was the top-producing hygienist for the requested quarter with {amount} "
            f"across {visits} completed visits.",
            [citation],
        )
    if state.intent == "open_claims":
        total = sum(int(row["outstanding_cents"]) for row in state.rows)
        oldest = int(max(row["age_days"] for row in state.rows))
        citation = Citation(table="claims", pk=str(first["claim_id"]), label=str(first["claim_id"]))
        return (
            f"I found {len(state.rows)} unpaid claims older than 60 days in the returned set, "
            f"totaling {cents(total)}. The oldest returned claim is {oldest} days old.",
            [citation],
        )
    if state.intent == "weekly_new_patients":
        total = sum(int(row["patient_count"]) for row in state.rows)
        first_week = state.rows[0]["week"]
        last_week = state.rows[-1]["week"]
        return (
            f"Weekly new-patient flow totals {total} patients from {first_week} through "
            f"{last_week}. I built a chart from the weekly SQL result.",
            [Citation(table="patients", pk=str(first_week), label="weekly first visits")],
        )
    if state.intent == "collection_rate":
        value = float(first["collection_rate"])
        return (
            f"Collection rate is {value * 100:.1f}% for the current year-to-date period.",
            [Citation(table="ledger_entries", pk="collection-rate-ytd", label="ledger payments")],
        )
    if state.intent == "ar_aging":
        total = sum(int(row["outstanding_cents"]) for row in state.rows)
        return (
            f"Open AR in the returned aging buckets totals {cents(total)}.",
            [Citation(table="claims", pk="ar-aging-open", label="open claims")],
        )
    return (
        f"The practice completed {first['completed_visits']} visits for "
        f"{first['visited_patients']} distinct patients in the current year-to-date period.",
        [Citation(table="appointments", pk="practice-summary-ytd", label="completed visits")],
    )


def normalize(question: str) -> set[str]:
    words = set(re.findall(r"[a-z0-9]+", question.lower()))
    replacements = {
        "hygenist": "hygienist",
        "hygiene": "hygienist",
        "produsing": "producing",
        "prod": "producing",
        "qtr": "quarter",
        "qrter": "quarter",
    }
    return {replacements.get(word, word) for word in words}


def quarter_bounds_for_text(question: str) -> tuple[datetime, datetime]:
    normalized = normalize(question)
    if "q4" in normalized:
        return datetime(2025, 10, 1, tzinfo=UTC), datetime(2026, 1, 1, tzinfo=UTC)
    if "q1" in normalized or "quarter" in normalized:
        return datetime(2026, 1, 1, tzinfo=UTC), datetime(2026, 4, 1, tzinfo=UTC)
    return datetime(2026, 1, 1, tzinfo=UTC), datetime(2026, 4, 1, tzinfo=UTC)


def token_chunks(answer: str) -> list[str]:
    words = answer.split(" ")
    chunks = []
    for index in range(0, len(words), 4):
        chunks.append(" ".join(words[index : index + 4]) + (" " if index + 4 < len(words) else ""))
    return chunks


def cents(value: int) -> str:
    return f"${value / 100:,.0f}"
