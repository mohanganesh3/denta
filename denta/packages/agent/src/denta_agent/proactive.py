from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from denta_agent.formatter import ResponseFormatter
from denta_agent.toolkit import DentalToolkit, ToolCitation
from denta_agent.time_parser import DEMO_ANCHOR, ensure_utc


class ProactiveMessage(BaseModel):
    model_config = ConfigDict(frozen=True)

    citations: list[ToolCitation] = Field(default_factory=list)
    severity: str
    suggestions: list[str] = Field(default_factory=list)
    text: str
    trigger: str


class ProactiveAgent:
    """Time and event-triggered agent prompts for the persistent copilot."""

    def __init__(self, toolkit: DentalToolkit, formatter: ResponseFormatter | None = None) -> None:
        self.formatter = formatter or ResponseFormatter()
        self.toolkit = toolkit

    def on_dashboard_load(self, current_time: datetime | None = None) -> ProactiveMessage:
        now = ensure_utc(current_time or DEMO_ANCHOR)
        if now.hour < 9:
            result = self.toolkit.morning_briefing()
            response = self.formatter.format(result)
            return ProactiveMessage(
                citations=response.citations,
                severity="morning",
                suggestions=["Call recall candidates", "Review production gap"],
                text=response.text,
                trigger="dashboard_load_before_9",
            )
        if now.hour >= 17:
            result = self.toolkit.daysheet_generate()
            response = self.formatter.format(result)
            return ProactiveMessage(
                citations=response.citations,
                severity="end_of_day",
                suggestions=["Submit ready claims", "Prepare QuickBooks deposit"],
                text=response.text,
                trigger="dashboard_load_after_17",
            )
        result = self.toolkit.kpi_query("net_production", self.toolkit_day_window())
        response = self.formatter.format(result)
        return ProactiveMessage(
            citations=response.citations,
            severity="during_day",
            suggestions=["Fill schedule gaps", "Review denied claims"],
            text=response.text,
            trigger="dashboard_load_business_hours",
        )

    def on_cancellation_detected(self, appointment_id: str) -> ProactiveMessage:
        recall = self.toolkit.recall_score(limit=3)
        response = self.formatter.format(recall)
        return ProactiveMessage(
            citations=response.citations,
            severity="alert",
            suggestions=["Call top candidate", "Hold slot for approval"],
            text=f"Appointment {appointment_id[:8]} opened a slot. {response.text}",
            trigger="appointment_cancelled",
        )

    def on_claim_denied(self, claim_id: str) -> ProactiveMessage:
        result = self.toolkit.denied_recovery_estimate()
        response = self.formatter.format(result)
        return ProactiveMessage(
            citations=response.citations,
            severity="billing",
            suggestions=["Draft appeal", "Review carrier denial pattern"],
            text=f"Claim {claim_id[:8]} is denied. {response.text}",
            trigger="claim_denied",
        )

    def on_monday_morning(self) -> ProactiveMessage:
        ar = self.toolkit.ar_aging_report()
        recall = self.toolkit.recall_effectiveness()
        ar_response = self.formatter.format(ar)
        recall_response = self.formatter.format(recall)
        return ProactiveMessage(
            citations=ar_response.citations + recall_response.citations,
            severity="weekly",
            suggestions=["Appeal denied claims", "Run recall outreach block", "Optimize next week"],
            text=f"Weekly summary. {ar_response.text} {recall_response.text}",
            trigger="monday_morning",
        )

    def toolkit_day_window(self):
        from denta_agent.time_parser import extract_time_window

        return extract_time_window("today", anchor=self.toolkit.anchor())

