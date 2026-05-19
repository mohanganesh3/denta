from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from denta_agent.intent_classifier import ClassifiedIntent
from denta_agent.toolkit import ToolCitation, ToolResult


class AgentResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    citations: list[ToolCitation] = Field(default_factory=list)
    suggested_actions: list[str] = Field(default_factory=list)
    text: str
    tool_result: ToolResult


class ResponseFormatter:
    """Turns raw database tool results into dentist-facing answers."""

    def format(self, tool_result: ToolResult, intent: ClassifiedIntent | None = None) -> AgentResponse:
        text = self._format_text(tool_result)
        return AgentResponse(
            citations=tool_result.citations,
            suggested_actions=self._suggest_actions(tool_result, intent),
            text=text,
            tool_result=tool_result,
        )

    def format_multi_hop(self, results: list[ToolResult], message: str) -> AgentResponse:
        if not results:
            empty = ToolResult(citations=[], rows=[], source_query="no tool results", tool="multi_hop")
            return AgentResponse(citations=[], suggested_actions=[], text="I could not verify that from practice data.", tool_result=empty)
        final = results[-1]
        citations = [citation for result in results for citation in result.citations]
        text = self._format_text(final)
        return AgentResponse(
            citations=citations,
            suggested_actions=self._suggest_actions(final, None),
            text=text,
            tool_result=final.model_copy(update={"citations": citations}),
        )

    def _format_text(self, result: ToolResult) -> str:
        rows = result.rows
        if result.tool == "kpi_query":
            first = first_row(rows)
            if "production_cents" in first and "collection_rate" not in first:
                return f"{window_label(first)} production is {cents(first['production_cents'])} across {int(first.get('appointment_count') or 0)} appointments."
            if "collection_rate" in first:
                return f"Collection rate is {float(first['collection_rate']) * 100:.1f}% with {cents(first['payments_cents'])} collected on {cents(first['production_cents'])} net production."
            if "overhead_percent" in first:
                return f"Overhead is {float(first['overhead_percent']) * 100:.1f}% for the selected period, with {cents(first['expense_cents'])} in expenses against {cents(first['payments_cents'])} collected."
            if "patient_count" in first:
                return f"There are {int(first['patient_count'])} patients today, including {int(first.get('new_patient_count') or 0)} new patients."
        if result.tool == "claims_list":
            total = sum(int(row.get("outstanding_cents") or 0) for row in rows)
            return f"I found {len(rows)} matching claims totaling {cents(total)} outstanding."
        if result.tool == "provider_scorecards":
            first = first_row(rows)
            return f"{first.get('provider_name', 'The top provider')} leads the selected period with {cents(first.get('production_cents') or 0)} across {int(first.get('visits') or 0)} visits."
        if result.tool == "schedule_gaps":
            total_value = sum(int(row.get("estimated_production_cents") or 0) for row in rows[:4])
            return f"I found {len(rows)} bookable schedule windows on the demo day. The first four could recover about {cents(total_value)} if filled."
        if result.tool == "recall_score_and_rank":
            first = first_row(rows)
            return f"Top recall candidate: {first.get('patient_name')} with a {float(first.get('score') or 0) * 100:.0f}% booking score and {cents(first.get('unscheduled_value_cents') or 0)} unscheduled value."
        if result.tool == "daysheet_generate":
            first = first_row(rows)
            return f"Today's daysheet: {cents(first.get('production_cents') or 0)} produced, {cents(first.get('collections_cents') or 0)} collected, {int(first.get('ready_claim_count') or 0)} ready claims."
        if result.tool == "morning_briefing":
            first = first_row(rows)
            return (
                f"Good morning. {int(first.get('cancelled_count') or 0)} cancellations or no-shows are on today's board, "
                f"{cents(first.get('gap_cents') or 0)} remains against the production target, and "
                f"{int(first.get('recall_candidate_count') or 0)} recall candidates are ready to fill {int(first.get('gap_count') or 0)} bookable gaps."
            )
        if result.tool == "ar_aging_analysis":
            total = sum(int(row.get("outstanding_cents") or 0) for row in rows)
            return f"Open AR totals {cents(total)} across {len(rows)} aging buckets."
        if result.tool == "period_compare":
            first = first_row(rows)
            delta = int(first.get("delta_cents") or 0)
            direction = "up" if delta >= 0 else "down"
            return f"This month is {direction} {cents(abs(delta))}: {cents(first.get('current_cents') or 0)} versus {cents(first.get('prior_cents') or 0)} last month."
        if result.tool == "patient_search":
            first = first_row(rows)
            return f"{first.get('patient_name')} last visited {first.get('last_visit') or 'not recorded'}, has {cents(first.get('balance_cents') or 0)} ledger balance, and {cents(first.get('unscheduled_value_cents') or 0)} unscheduled treatment value."
        if result.tool == "recall_effectiveness":
            first = first_row(rows)
            top = first.get("top_hygienist") or {}
            if isinstance(top, dict) and top:
                return f"{int(first.get('overdue_count') or 0)} patients are overdue for recall. {top.get('provider_name')} leads hygiene production at {cents(top.get('production_cents') or 0)}."
            return f"{int(first.get('overdue_count') or 0)} patients are overdue for recall; {int(first.get('contacted_30d') or 0)} were touched in the last 30 days."
        if result.tool == "carrier_compare":
            pieces = [f"{row['carrier']}: {float(row['denial_rate']) * 100:.1f}%" for row in rows]
            return "Denial rate by carrier: " + "; ".join(pieces) + "."
        if result.tool == "operatory_scorecards":
            first = first_row(rows)
            return f"{first.get('operatory')} has the best production per chair hour at {cents(first.get('production_per_hour_cents') or 0)}."
        if result.tool == "denied_recovery_estimate":
            first = first_row(rows)
            return f"Appealing the returned denied claims could recover about {cents(first.get('weighted_recovery_cents') or 0)} from {cents(first.get('recoverable_cents') or 0)} outstanding."
        if not rows:
            return "I could not verify an answer from the current practice data."
        return f"I verified {len(rows)} rows from {result.source_query}."

    def _suggest_actions(self, result: ToolResult, intent: ClassifiedIntent | None) -> list[str]:
        if result.tool in {"claims_list", "ar_aging_analysis", "carrier_compare", "denied_recovery_estimate"}:
            return ["Draft appeals for denied claims", "Post ready claims"]
        if result.tool in {"schedule_gaps", "morning_briefing", "recall_score_and_rank"}:
            return ["Score recall patients", "Fill next gap"]
        if result.tool in {"daysheet_generate", "period_compare"}:
            return ["Prepare QuickBooks deposit", "Generate month-close packet"]
        return []


def first_row(rows: list[dict[str, Any]]) -> dict[str, Any]:
    return rows[0] if rows else {}


def cents(value: Any) -> str:
    return f"${int(float(value or 0)) / 100:,.0f}"


def window_label(row: dict[str, Any]) -> str:
    value = str(row.get("window") or "selected period").upper()
    return "Today" if value == "TODAY" else value

