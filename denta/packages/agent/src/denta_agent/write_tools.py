from __future__ import annotations

import string
from dataclasses import dataclass
from typing import Any, Literal, cast

from pydantic import BaseModel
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

WriteActionName = Literal[
    "assign_recall",
    "appointment_book",
    "draft_patient_sms",
    "mark_claim_appealed",
    "post_claim",
    "qbo_journalentry_create",
    "reschedule_appointment",
]


@dataclass
class WriteDeps:
    tenant_id: str
    user_id: str
    role_names: list[str]


class ClaimAction(BaseModel):
    claim_id: str


class AppointmentAction(BaseModel):
    appointment_id: str
    scheduled_start: str


class RecallAction(BaseModel):
    recall_id: str
    assignee_user_id: str


class PatientSmsAction(BaseModel):
    patient_id: str
    body: str


class WriteActionProposal(BaseModel):
    action: WriteActionName
    resource_id: str
    payload: dict[str, Any]
    rationale: str


class WriteToolResult(BaseModel):
    tool: WriteActionName
    resource_id: str
    payload: dict[str, Any]
    tenant_id: str


WRITE_TOOL_ACTIONS = frozenset(
    {
        "assign_recall",
        "appointment_book",
        "draft_patient_sms",
        "mark_claim_appealed",
        "post_claim",
        "qbo_journalentry_create",
        "reschedule_appointment",
    }
)


WRITE_ACTION_PROFILES: dict[WriteActionName, set[str]] = {
    "assign_recall": {"assign", "recall", "recare", "due", "queue"},
    "draft_patient_sms": {"draft", "sms", "text", "message", "patient"},
    "mark_claim_appealed": {"appeal", "claim", "denial", "denied", "carrier"},
    "post_claim": {"post", "submit", "send", "claim", "insurance"},
    "reschedule_appointment": {
        "appointment",
        "booking",
        "date",
        "move",
        "reschedule",
        "schedule",
        "slot",
    },
}


def post_claim(ctx: RunContext[WriteDeps], payload: ClaimAction) -> WriteToolResult:
    """Prepare a claim posting action for human approval."""
    return WriteToolResult(
        payload={"claim_id": payload.claim_id},
        resource_id=payload.claim_id,
        tenant_id=ctx.deps.tenant_id,
        tool="post_claim",
    )


def mark_claim_appealed(ctx: RunContext[WriteDeps], payload: ClaimAction) -> WriteToolResult:
    """Prepare a claim appeal action for human approval."""
    return WriteToolResult(
        payload={"claim_id": payload.claim_id},
        resource_id=payload.claim_id,
        tenant_id=ctx.deps.tenant_id,
        tool="mark_claim_appealed",
    )


def reschedule_appointment(
    ctx: RunContext[WriteDeps], payload: AppointmentAction
) -> WriteToolResult:
    """Prepare an appointment reschedule action for human approval."""
    return WriteToolResult(
        payload={
            "appointment_id": payload.appointment_id,
            "scheduled_start": payload.scheduled_start,
        },
        resource_id=payload.appointment_id,
        tenant_id=ctx.deps.tenant_id,
        tool="reschedule_appointment",
    )


def assign_recall(ctx: RunContext[WriteDeps], payload: RecallAction) -> WriteToolResult:
    """Prepare a recall assignment action for human approval."""
    return WriteToolResult(
        payload={
            "assignee_user_id": payload.assignee_user_id,
            "recall_id": payload.recall_id,
        },
        resource_id=payload.recall_id,
        tenant_id=ctx.deps.tenant_id,
        tool="assign_recall",
    )


def draft_patient_sms(ctx: RunContext[WriteDeps], payload: PatientSmsAction) -> WriteToolResult:
    """Prepare a patient SMS draft for human approval."""
    return WriteToolResult(
        payload={
            "body": payload.body,
            "patient_id": payload.patient_id,
        },
        resource_id=payload.patient_id,
        tenant_id=ctx.deps.tenant_id,
        tool="draft_patient_sms",
    )


def propose_write_action(
    message: str,
    *,
    deps: WriteDeps,
    resource_id: str,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
) -> WriteActionProposal:
    agent = build_write_agent(sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url)
    prompt = (
        f"User message: {message}\n"
        f"Resource UUID: {resource_id}\n"
        f"Actor User ID: {deps.user_id}\n"
        "Call exactly one typed write tool before returning WriteActionProposal."
    )
    return cast(WriteActionProposal, agent.run_sync(prompt, deps=deps).output)


def build_write_agent(
    *,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
) -> Agent[WriteDeps, WriteActionProposal]:
    model = (
        OpenAIChatModel(
            "sarvam-30b",
            provider=OpenAIProvider(base_url=sarvam_base_url, api_key=sarvam_api_key),
        )
        if sarvam_api_key
        else FunctionModel(local_write_model, model_name="denta-local-write-agent")
    )
    return Agent(
        model,
        deps_type=WriteDeps,
        instructions=(
            "You are the write-intent subagent. You must call exactly one registered typed tool "
            "for claim, appointment, recall, or patient communication writes. Return a "
            "WriteActionProposal only after the tool returns."
        ),
        output_type=WriteActionProposal,
        tools=[
            post_claim,
            mark_claim_appealed,
            reschedule_appointment,
            assign_recall,
            draft_patient_sms,
        ],
    )


def local_write_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    tool_return = last_tool_return(messages)
    if tool_return is not None:
        result = WriteToolResult.model_validate(tool_return)
        return ModelResponse(
            parts=[
                ToolCallPart(
                    info.output_tools[0].name,
                    WriteActionProposal(
                        action=result.tool,
                        payload=result.payload,
                        rationale=f"typed tool {result.tool} produced the approval proposal",
                        resource_id=result.resource_id,
                    ).model_dump(mode="json"),
                )
            ]
        )
    prompt = user_prompt_from_messages(messages)
    resource_id = resource_id_from_prompt(prompt)
    action = action_from_profile(prompt)
    tool_args = TOOL_ARG_BUILDERS[action](resource_id, prompt, info)
    return ModelResponse(parts=[ToolCallPart(action, tool_args)])


def action_from_profile(text_value: str) -> WriteActionName:
    terms = terms_from_text(text_value)
    return max(
        WRITE_ACTION_PROFILES,
        key=lambda name: len(terms & WRITE_ACTION_PROFILES[name]),
    )


def claim_tool_args(resource_id: str, _prompt: str, _info: AgentInfo) -> dict[str, Any]:
    return {"payload": {"claim_id": resource_id}}


def appointment_tool_args(resource_id: str, _prompt: str, _info: AgentInfo) -> dict[str, Any]:
    return {"payload": {"appointment_id": resource_id, "scheduled_start": "next_available"}}


def recall_tool_args(resource_id: str, prompt: str, _info: AgentInfo) -> dict[str, Any]:
    user_id = actor_id_from_prompt(prompt)
    return {"payload": {"assignee_user_id": user_id, "recall_id": resource_id}}


def sms_tool_args(resource_id: str, _prompt: str, _info: AgentInfo) -> dict[str, Any]:
    return {
        "payload": {
            "body": "Please call the office to confirm your appointment.",
            "patient_id": resource_id,
        }
    }


TOOL_ARG_BUILDERS = {
    "assign_recall": recall_tool_args,
    "draft_patient_sms": sms_tool_args,
    "mark_claim_appealed": claim_tool_args,
    "post_claim": claim_tool_args,
    "reschedule_appointment": appointment_tool_args,
}


def resource_id_from_prompt(prompt: str) -> str:
    marker = "Resource UUID:"
    for line in prompt.splitlines():
        if line.startswith(marker):
            return line.removeprefix(marker).strip()
    return ""


def actor_id_from_prompt(prompt: str) -> str:
    marker = "Actor User ID:"
    for line in prompt.splitlines():
        if line.startswith(marker):
            return line.removeprefix(marker).strip()
    return ""


def terms_from_text(text_value: str) -> set[str]:
    translator = str.maketrans({char: " " for char in string.punctuation})
    raw_terms = text_value.lower().translate(translator).split()
    replacements = {"rescheduled": "reschedule", "texting": "text", "submitted": "submit"}
    return {replacements.get(term, term) for term in raw_terms}


def user_prompt_from_messages(messages: list[ModelMessage]) -> str:
    for message in messages:
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, UserPromptPart):
                    return str(part.content)
    return ""


def last_tool_return(messages: list[ModelMessage]) -> object | None:
    for message in reversed(messages):
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, ToolReturnPart):
                    return part.content
    return None
