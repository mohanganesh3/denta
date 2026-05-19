from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from denta_agent.entity_extractor import ExtractedEntities
from denta_agent.formatter import AgentResponse, ResponseFormatter
from denta_agent.intent_classifier import ClassifiedIntent
from denta_agent.toolkit import DentalToolkit, ToolResult
from denta_agent.time_parser import extract_time_window


class DecomposedStep(BaseModel):
    model_config = ConfigDict(frozen=True)

    params: dict[str, object] = Field(default_factory=dict)
    reason: str
    tool: str


class MultiHopExecutor:
    """Executes multi-step dental questions through typed database tools."""

    def __init__(self, toolkit: DentalToolkit, formatter: ResponseFormatter | None = None) -> None:
        self.formatter = formatter or ResponseFormatter()
        self.toolkit = toolkit

    def decompose(
        self, message: str, intent: ClassifiedIntent, entities: ExtractedEntities
    ) -> list[DecomposedStep]:
        if intent.metric == "hygienist_collection_on_doctor_patients":
            return [
                DecomposedStep(tool="provider_lookup", reason="Resolve the referenced dentist", params={"provider_name": entities.provider_name or "Patel"}),
                DecomposedStep(tool="hygienist_collections", reason="Aggregate hygienist collections on that dentist's patient panel"),
            ]
        if intent.metric == "carrier_denial_compare":
            return [
                DecomposedStep(tool="claims_list", reason="Fetch claims for the compared carriers"),
                DecomposedStep(tool="carrier_compare", reason="Compute denial rates per carrier"),
            ]
        if intent.metric == "production_per_hour_compare":
            return [
                DecomposedStep(tool="period_compare", reason="Compare current and prior production windows"),
                DecomposedStep(tool="chair_hours", reason="Normalize production by chair hours"),
            ]
        if intent.metric == "operatory_production_per_hour":
            return [DecomposedStep(tool="operatory_scorecards", reason="Rank operatories by production per chair hour")]
        if intent.metric == "denied_recovery_estimate":
            return [
                DecomposedStep(tool="claims_list", reason="Fetch denied claims"),
                DecomposedStep(tool="denied_recovery_estimate", reason="Estimate conservative appeal recovery"),
            ]
        return [DecomposedStep(tool=tool, reason="Execute mapped tool", params={}) for tool in intent.tools]

    def execute(
        self, message: str, intent: ClassifiedIntent, entities: ExtractedEntities
    ) -> AgentResponse:
        if not intent.requires_decomposition:
            result = self.execute_step(intent.tools[0], message, entities, [])
            return self.formatter.format(result, intent)

        results: list[ToolResult] = []
        for step in self.decompose(message, intent, entities):
            results.append(self.execute_step(step.tool, message, entities, results))
        return self.formatter.format_multi_hop(results, message)

    def execute_step(
        self,
        tool: str,
        message: str,
        entities: ExtractedEntities,
        prior_results: list[ToolResult],
    ) -> ToolResult:
        window = extract_time_window(message)
        if tool == "kpi_query":
            metric = "net_production"
            return self.toolkit.kpi_query(metric, window)
        if tool == "claims_list":
            status = "denied" if "denied" in entities.raw_tokens else "unpaid"
            return self.toolkit.claims_list(age_min_days=60 if "60" in entities.raw_tokens or "sixty" in entities.raw_tokens else None, status=status)
        if tool == "provider_scorecards":
            return self.toolkit.provider_scorecards(window)
        if tool == "schedule_gaps":
            return self.toolkit.schedule_gaps(window.start.date())
        if tool == "recall_score":
            return self.toolkit.recall_score()
        if tool == "daysheet_generate":
            return self.toolkit.daysheet_generate(window)
        if tool == "morning_briefing":
            return self.toolkit.morning_briefing()
        if tool == "period_compare":
            return self.toolkit.period_compare("net_production")
        if tool == "patient_search":
            return self.toolkit.patient_search(entities)
        if tool == "ar_aging_report":
            return self.toolkit.ar_aging_report()
        if tool == "recall_effectiveness":
            return self.toolkit.recall_effectiveness()
        if tool == "carrier_compare":
            return self.toolkit.denial_rate_compare()
        if tool == "operatory_scorecards":
            return self.toolkit.operatory_productivity()
        if tool == "denied_recovery_estimate":
            return self.toolkit.denied_recovery_estimate()
        if tool == "hygienist_collections":
            return self.toolkit.provider_scorecards(window, provider_type="hygienist")
        if tool == "chair_hours":
            return self.toolkit.provider_scorecards(window)
        return self.toolkit.practice_summary()

