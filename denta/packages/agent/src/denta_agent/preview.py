from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal, cast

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

PreviewFeature = Literal["inventory", "inbound_voice", "payroll"]


class PreviewSourceSettings(BaseModel):
    qbo_connected: bool = False
    gusto_connected: bool = False
    inbound_telephony_connected: bool = False
    sarvam_voice_connected: bool = False


class PreviewSourceStatus(BaseModel):
    label: str
    source_system: str
    state: Literal["connected", "needs_credentials", "not_wired"]
    detail: str


class PreviewExplainArgs(BaseModel):
    feature: PreviewFeature
    surface: str


class PreviewExplainResult(BaseModel):
    tool: Literal["preview_explain"] = "preview_explain"
    configured: bool
    feature: PreviewFeature
    honest_dialog: str
    source_refs: list[str]
    source_status: list[PreviewSourceStatus]
    surface: str


class PreviewDraftWorkflowArgs(BaseModel):
    feature: PreviewFeature
    source_status: list[PreviewSourceStatus]


class PreviewDraftWorkflowResult(BaseModel):
    tool: Literal["preview_draft_workflow"] = "preview_draft_workflow"
    action_label: str
    can_write: bool = False
    feature: PreviewFeature
    steps: list[str]


class PreviewAgentResult(BaseModel):
    configured: bool
    feature: PreviewFeature
    honest_dialog: str
    source_refs: list[str]
    source_status: list[PreviewSourceStatus]
    surface: str
    tool_trace: list[str] = Field(default_factory=list)
    workflow_action_label: str
    workflow_steps: list[str]


@dataclass(frozen=True)
class PreviewDeps:
    settings: PreviewSourceSettings


def build_practice_preview(
    *,
    feature: PreviewFeature,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    settings: PreviewSourceSettings | None = None,
    surface: str | None = None,
) -> PreviewAgentResult:
    resolved_settings = settings or PreviewSourceSettings()
    agent = build_preview_agent(sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url)
    result = agent.run_sync(
        "\n".join(
            [
                f"Feature: {feature}",
                f"Surface: {surface or surface_for_feature(feature)}",
            ]
        ),
        deps=PreviewDeps(settings=resolved_settings),
    )
    return cast(PreviewAgentResult, result.output)


async def build_practice_preview_async(
    *,
    feature: PreviewFeature,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    settings: PreviewSourceSettings | None = None,
    surface: str | None = None,
) -> PreviewAgentResult:
    resolved_settings = settings or PreviewSourceSettings()
    agent = build_preview_agent(sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url)
    result = await agent.run(
        "\n".join(
            [
                f"Feature: {feature}",
                f"Surface: {surface or surface_for_feature(feature)}",
            ]
        ),
        deps=PreviewDeps(settings=resolved_settings),
    )
    return cast(PreviewAgentResult, result.output)


def build_preview_agent(
    *,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
) -> Agent[PreviewDeps, PreviewAgentResult]:
    model = (
        OpenAIChatModel(
            "sarvam-30b",
            provider=OpenAIProvider(base_url=sarvam_base_url, api_key=sarvam_api_key),
        )
        if sarvam_api_key
        else FunctionModel(local_preview_model, model_name="denta-local-preview-agent")
    )
    return Agent(
        model,
        deps_type=PreviewDeps,
        instructions=(
            "You are PreviewAgent. Use preview_explain and preview_draft_workflow for every "
            "Inventory, Inbound Voice, and Payroll answer. Never imply live inventory counts, "
            "production telephony, or payroll posting are wired unless the tool state says so."
        ),
        output_type=PreviewAgentResult,
        tools=[preview_explain, preview_draft_workflow],
    )


def preview_explain(
    ctx: RunContext[PreviewDeps],
    payload: PreviewExplainArgs,
) -> PreviewExplainResult:
    """Explain what is wired for a preview feature with source references."""
    settings = ctx.deps.settings
    return PreviewExplainResult(
        configured=configured_for_feature(payload.feature, settings),
        feature=payload.feature,
        honest_dialog=dialog_for_feature(payload.feature, settings),
        source_refs=source_refs_for_feature(payload.feature, settings),
        source_status=source_status_for_feature(payload.feature, settings),
        surface=payload.surface,
    )


def preview_draft_workflow(
    ctx: RunContext[PreviewDeps],
    payload: PreviewDraftWorkflowArgs,
) -> PreviewDraftWorkflowResult:
    """Return the safe workflow shape without mutating any external system."""
    _ = ctx
    return PreviewDraftWorkflowResult(
        action_label=action_label_for_feature(payload.feature),
        feature=payload.feature,
        steps=workflow_steps_for_feature(payload.feature),
    )


def local_preview_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    prompt = user_prompt_from_messages(messages)
    feature = feature_from_prompt(prompt)
    surface = surface_from_prompt(prompt, feature)
    explain_result = last_tool_return(messages, "preview_explain", PreviewExplainResult)
    draft_result = last_tool_return(
        messages,
        "preview_draft_workflow",
        PreviewDraftWorkflowResult,
    )
    if explain_result is None:
        return tool_call(
            "preview_explain",
            {"payload": {"feature": feature, "surface": surface}},
        )
    if draft_result is None:
        return tool_call(
            "preview_draft_workflow",
            {
                "payload": {
                    "feature": feature,
                    "source_status": [
                        item.model_dump(mode="json") for item in explain_result.source_status
                    ],
                }
            },
        )
    return ModelResponse(
        parts=[
            ToolCallPart(
                info.output_tools[0].name,
                PreviewAgentResult(
                    configured=explain_result.configured,
                    feature=explain_result.feature,
                    honest_dialog=explain_result.honest_dialog,
                    source_refs=explain_result.source_refs,
                    source_status=explain_result.source_status,
                    surface=explain_result.surface,
                    tool_trace=["preview_explain", "preview_draft_workflow"],
                    workflow_action_label=draft_result.action_label,
                    workflow_steps=draft_result.steps,
                ).model_dump(mode="json"),
            )
        ]
    )


def dialog_for_feature(feature: PreviewFeature, settings: PreviewSourceSettings) -> str:
    if feature == "inventory":
        if settings.qbo_connected:
            return (
                "I don't have live operatory inventory counts wired up yet; here's what I CAN do: "
                "read QuickBooks vendor and bill history, keep scanner-based counts in our pipeline, and "
                "draft a supplier reorder workflow from accounting evidence."
            )
        return (
            "I don't have QuickBooks vendor bills wired up yet; here's what I CAN do: show the reorder "
            "workflow shape, keep live operatory inventory counts in our pipeline, and draft the "
            "supplier reorder workflow once accounting bills are connected."
        )
    if feature == "inbound_voice":
        if settings.inbound_telephony_connected:
            return (
                "I don't have unattended inbound call release approval yet; here's what I CAN do: "
                "use the wired up Sarvam voice stack for supervised inbound calls and keep the SIP "
                "bridge in our pipeline until operator takeover rules are signed off."
            )
        return (
            "I don't have production telephony wired up yet; here's what I CAN do: answer "
            "simulated calls right now with the Sarvam voice pipeline, persist transcripts, and "
            "point the Twilio SIP bridge path to docs/inbound-telephony.md."
        )
    if settings.gusto_connected:
        return (
            "I don't have payroll posting approval wired up yet; here's what I CAN do: read your "
            "real Gusto demo employees, build the dental-specific payroll preview, and export the "
            "approved totals to a QuickBooks journal entry instead."
        )
    return (
        "I don't have Gusto demo credentials wired up yet; here's what I CAN do: build the dental "
        "payroll preview shape from Open Dental hours, keep payroll posting gated, and export "
        "approved totals to a QuickBooks journal entry once accounting is connected."
    )


def source_status_for_feature(
    feature: PreviewFeature,
    settings: PreviewSourceSettings,
) -> list[PreviewSourceStatus]:
    if feature == "inventory":
        qbo_state: Literal["connected", "needs_credentials"] = (
            "connected" if settings.qbo_connected else "needs_credentials"
        )
        return [
            PreviewSourceStatus(
                detail=(
                    "QuickBooks vendor and bill history can support reorder drafting."
                    if settings.qbo_connected
                    else "QuickBooks sandbox credentials are required before vendor bills are read."
                ),
                label="Supplier spend",
                source_system="quickbooks_sandbox",
                state=qbo_state,
            ),
            PreviewSourceStatus(
                detail="Live operatory counts need a scanner or manual count flow.",
                label="Operatory counts",
                source_system="inventory_count_flow",
                state="not_wired",
            ),
        ]
    if feature == "inbound_voice":
        return [
            PreviewSourceStatus(
                detail=(
                    "Sarvam voice key is present for supervised voice turns."
                    if settings.sarvam_voice_connected
                    else "Sarvam key is needed before live speech turns leave the server."
                ),
                label="Sarvam voice stack",
                source_system="sarvam",
                state="connected" if settings.sarvam_voice_connected else "needs_credentials",
            ),
            PreviewSourceStatus(
                detail="Twilio SIP or a phone-number bridge is not connected.",
                label="Production telephony",
                source_system="twilio_sip_bridge",
                state="connected" if settings.inbound_telephony_connected else "not_wired",
            ),
        ]
    return [
        PreviewSourceStatus(
            detail=(
                "Gusto demo reads are available for employee and pay schedule review."
                if settings.gusto_connected
                else "Gusto demo credentials are required before employee rows are read."
            ),
            label="Gusto demo reads",
            source_system="gusto_demo",
            state="connected" if settings.gusto_connected else "needs_credentials",
        ),
        PreviewSourceStatus(
            detail="Payroll posting requires production approval and remains gated.",
            label="Payroll posting",
            source_system="gusto_production",
            state="not_wired",
        ),
    ]


def source_refs_for_feature(
    feature: PreviewFeature,
    settings: PreviewSourceSettings,
) -> list[str]:
    if feature == "inventory":
        return [
            "quickbooks_sandbox:Vendor",
            "quickbooks_sandbox:Bill",
            "docs:inventory-count-flow",
        ]
    if feature == "inbound_voice":
        refs = ["voice_pipeline:sarvam", "docs:inbound-telephony"]
        if settings.sarvam_voice_connected:
            refs.append("voice_pipeline:server-key-present")
        return refs
    refs = ["gusto_demo:Employees", "gusto_demo:PaySchedules", "quickbooks_sandbox:JournalEntry"]
    if settings.gusto_connected:
        refs.append("gusto_demo:credentials-present")
    return refs


def configured_for_feature(feature: PreviewFeature, settings: PreviewSourceSettings) -> bool:
    if feature == "inventory":
        return settings.qbo_connected
    if feature == "inbound_voice":
        return settings.inbound_telephony_connected and settings.sarvam_voice_connected
    return settings.gusto_connected


def workflow_steps_for_feature(feature: PreviewFeature) -> list[str]:
    if feature == "inventory":
        return [
            "Read QuickBooks vendors and bill history.",
            "Rank suppliers by reorder cadence and spend concentration.",
            "Draft the reorder list without claiming live chairside counts.",
            "Hold supplier purchase actions for operator review.",
        ]
    if feature == "inbound_voice":
        return [
            "Start an in-browser inbound call rehearsal.",
            "Run Saaras transcription and Bulbul speech through the server voice pipeline.",
            "Persist transcript rows for the operator to inspect.",
            "Stop before production telephony until the SIP bridge is connected.",
        ]
    return [
        "Read Gusto demo employees and pay schedules when credentials are present.",
        "Estimate dental pay inputs from Open Dental hours and collections.",
        "Build a payroll review packet without posting payroll.",
        "Export approved totals to a QuickBooks journal entry for accounting.",
    ]


def action_label_for_feature(feature: PreviewFeature) -> str:
    if feature == "inventory":
        return "Draft reorder workflow"
    if feature == "inbound_voice":
        return "Open call rehearsal"
    return "Build payroll review"


def surface_for_feature(feature: PreviewFeature) -> str:
    if feature == "inventory":
        return "InventoryHome"
    if feature == "inbound_voice":
        return "InboundQueue"
    return "PayrollPreview"


def feature_from_prompt(prompt: str) -> PreviewFeature:
    value = value_from_prompt(prompt, "Feature:")
    if value in {"inventory", "inbound_voice", "payroll"}:
        return cast(PreviewFeature, value)
    return "inventory"


def surface_from_prompt(prompt: str, feature: PreviewFeature) -> str:
    return value_from_prompt(prompt, "Surface:") or surface_for_feature(feature)


def value_from_prompt(prompt: str, marker: str) -> str:
    for line in prompt.splitlines():
        if line.startswith(marker):
            return line.removeprefix(marker).strip()
    return ""


def last_tool_return[T: PreviewExplainResult | PreviewDraftWorkflowResult](
    messages: list[ModelMessage],
    tool_name: str,
    model: type[T],
) -> T | None:
    for message in reversed(messages):
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, ToolReturnPart) and part.tool_name == tool_name:
                    return model.model_validate(part.content)
    return None


def user_prompt_from_messages(messages: list[ModelMessage]) -> str:
    for message in messages:
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, UserPromptPart):
                    return str(part.content)
    return ""


def tool_call(name: str, payload: dict[str, Any]) -> ModelResponse:
    return ModelResponse(parts=[ToolCallPart(name, payload)])
