from __future__ import annotations

from dataclasses import dataclass

from pydantic import BaseModel
from pydantic_ai import Agent, RunContext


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


WRITE_TOOL_ACTIONS = frozenset(
    {
        "assign_recall",
        "draft_patient_sms",
        "mark_claim_appealed",
        "post_claim",
        "reschedule_appointment",
    }
)

write_agent = Agent(deps_type=WriteDeps)


@write_agent.tool
def post_claim(ctx: RunContext[WriteDeps], payload: ClaimAction) -> dict[str, str]:
    """Prepare a claim posting action for human approval."""
    return {"claim_id": payload.claim_id, "tenant_id": ctx.deps.tenant_id, "tool": "post_claim"}


@write_agent.tool
def mark_claim_appealed(ctx: RunContext[WriteDeps], payload: ClaimAction) -> dict[str, str]:
    """Prepare a claim appeal action for human approval."""
    return {
        "claim_id": payload.claim_id,
        "tenant_id": ctx.deps.tenant_id,
        "tool": "mark_claim_appealed",
    }


@write_agent.tool
def reschedule_appointment(
    ctx: RunContext[WriteDeps], payload: AppointmentAction
) -> dict[str, str]:
    """Prepare an appointment reschedule action for human approval."""
    return {
        "appointment_id": payload.appointment_id,
        "scheduled_start": payload.scheduled_start,
        "tenant_id": ctx.deps.tenant_id,
        "tool": "reschedule_appointment",
    }


@write_agent.tool
def assign_recall(ctx: RunContext[WriteDeps], payload: RecallAction) -> dict[str, str]:
    """Prepare a recall assignment action for human approval."""
    return {
        "assignee_user_id": payload.assignee_user_id,
        "recall_id": payload.recall_id,
        "tenant_id": ctx.deps.tenant_id,
        "tool": "assign_recall",
    }


@write_agent.tool
def draft_patient_sms(ctx: RunContext[WriteDeps], payload: PatientSmsAction) -> dict[str, str]:
    """Prepare a patient SMS draft for human approval."""
    return {
        "body": payload.body,
        "patient_id": payload.patient_id,
        "tenant_id": ctx.deps.tenant_id,
        "tool": "draft_patient_sms",
    }
