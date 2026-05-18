from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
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
from sqlalchemy import text
from sqlalchemy.orm import Session


class SlotFindArgs(BaseModel):
    target_date: date
    duration_min: int = 60
    op_pref: str = "hygiene"


class SlotCandidate(BaseModel):
    slot_id: str
    starts_at: datetime
    ends_at: datetime
    operatory_id: str
    provider_id: str
    provider_name: str


class SlotFindResult(BaseModel):
    tool: Literal["od_appointment_slots_find"] = "od_appointment_slots_find"
    slots: list[SlotCandidate]


class RecallScoreArgs(BaseModel):
    target_date: date
    limit: int = 4
    preferred_recall_id: str | None = None


class RecallCandidate(BaseModel):
    recall_id: str
    patient_id: str
    patient_name: str
    due_at: datetime
    likely_to_book: float
    reason: str
    estimated_value_cents: int


class RecallScoreResult(BaseModel):
    tool: Literal["od_recall_score_batch"] = "od_recall_score_batch"
    candidates: list[RecallCandidate]


class AppointmentBookArgs(BaseModel):
    slot: SlotCandidate
    candidate: RecallCandidate
    appointment_type: str = "hygiene"


class AppointmentBookProposal(BaseModel):
    tool: Literal["od_appointment_create"] = "od_appointment_create"
    action: Literal["appointment_book"] = "appointment_book"
    before: dict[str, Any]
    after: dict[str, Any]
    idempotency_key: str
    resource_id: str


class SchedulingProposal(BaseModel):
    action: Literal["appointment_book"] = "appointment_book"
    before: dict[str, Any]
    after: dict[str, Any]
    idempotency_key: str
    resource: Literal["appointments"] = "appointments"
    resource_id: str
    tool_trace: list[str] = Field(default_factory=list)


@dataclass(frozen=True)
class SchedulingDeps:
    db: Session
    tenant_id: str
    user_id: str


def propose_scheduling_booking(
    db: Session,
    *,
    preferred_recall_id: str | None = None,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    target_date: date,
    tenant_id: str,
    user_id: str,
) -> SchedulingProposal:
    agent = build_scheduling_agent(
        sarvam_api_key=sarvam_api_key,
        sarvam_base_url=sarvam_base_url,
    )
    prompt = (
        f"Target date: {target_date.isoformat()}\n"
        "Duration minutes: 60\n"
        f"Preferred recall UUID: {preferred_recall_id or ''}\n"
        "Surface: Huddle"
    )
    result = agent.run_sync(
        prompt,
        deps=SchedulingDeps(db=db, tenant_id=tenant_id, user_id=user_id),
    )
    return cast(SchedulingProposal, result.output)


def build_scheduling_agent(
    *,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
) -> Agent[SchedulingDeps, SchedulingProposal]:
    model = (
        OpenAIChatModel(
            "sarvam-30b",
            provider=OpenAIProvider(base_url=sarvam_base_url, api_key=sarvam_api_key),
        )
        if sarvam_api_key
        else FunctionModel(local_scheduling_model, model_name="denta-local-scheduling-agent")
    )
    return Agent(
        model,
        deps_type=SchedulingDeps,
        instructions=(
            "You are SchedulingAgent. Find an Open Dental appointment slot, score recall "
            "patients, then call the appointment creation proposal tool. Return a "
            "SchedulingProposal only after all tools return."
        ),
        output_type=SchedulingProposal,
        tools=[od_appointment_slots_find, od_recall_score_batch, od_appointment_create],
    )


def od_appointment_slots_find(
    ctx: RunContext[SchedulingDeps], payload: SlotFindArgs
) -> SlotFindResult:
    """Find available hygiene slots from the practice appointment mirror."""
    return SlotFindResult(slots=find_open_slots(ctx.deps.db, ctx.deps.tenant_id, payload))


def od_recall_score_batch(
    ctx: RunContext[SchedulingDeps], payload: RecallScoreArgs
) -> RecallScoreResult:
    """Score recall patients using due date and unscheduled value signals."""
    return RecallScoreResult(
        candidates=score_recall_candidates(ctx.deps.db, ctx.deps.tenant_id, payload)
    )


def od_appointment_create(
    ctx: RunContext[SchedulingDeps], payload: AppointmentBookArgs
) -> AppointmentBookProposal:
    """Build an appointment write proposal; mutation waits for HITL approval."""
    key = idempotency_key(ctx.deps.tenant_id, payload.slot, payload.candidate)
    after = {
        "appointment_type": payload.appointment_type,
        "cdt_code": "D1110",
        "estimated_value_cents": payload.candidate.estimated_value_cents,
        "idempotency_key": key,
        "operatory_id": payload.slot.operatory_id,
        "patient_id": payload.candidate.patient_id,
        "patient_name": payload.candidate.patient_name,
        "provider_id": payload.slot.provider_id,
        "provider_name": payload.slot.provider_name,
        "scheduled_end": payload.slot.ends_at.isoformat(),
        "scheduled_start": payload.slot.starts_at.isoformat(),
        "status": "scheduled",
    }
    before = {
        "operatory_id": payload.slot.operatory_id,
        "slot_id": payload.slot.slot_id,
        "status": "empty_slot",
    }
    return AppointmentBookProposal(
        after=after,
        before=before,
        idempotency_key=key,
        resource_id=key,
    )


def local_scheduling_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    slot_result = last_tool_return(messages, "od_appointment_slots_find", SlotFindResult)
    recall_result = last_tool_return(messages, "od_recall_score_batch", RecallScoreResult)
    book_result = last_tool_return(messages, "od_appointment_create", AppointmentBookProposal)
    if book_result is not None:
        return ModelResponse(
            parts=[
                ToolCallPart(
                    info.output_tools[0].name,
                    SchedulingProposal(
                        after=book_result.after,
                        before=book_result.before,
                        idempotency_key=book_result.idempotency_key,
                        resource_id=book_result.resource_id,
                        tool_trace=[
                            "od_appointment_slots_find",
                            "od_recall_score_batch",
                            "od_appointment_create",
                        ],
                    ).model_dump(mode="json"),
                )
            ]
        )
    prompt = user_prompt_from_messages(messages)
    target_date = target_date_from_prompt(prompt)
    if slot_result is None:
        return ModelResponse(
            parts=[
                ToolCallPart(
                    "od_appointment_slots_find",
                    {
                        "payload": {
                            "duration_min": 60,
                            "op_pref": "hygiene",
                            "target_date": target_date,
                        }
                    },
                )
            ]
        )
    if recall_result is None:
        preferred_recall_id = preferred_recall_id_from_prompt(prompt)
        return ModelResponse(
            parts=[
                ToolCallPart(
                    "od_recall_score_batch",
                    {
                        "payload": {
                            "limit": 4,
                            "preferred_recall_id": preferred_recall_id,
                            "target_date": target_date,
                        }
                    },
                )
            ]
        )
    return ModelResponse(
        parts=[
            ToolCallPart(
                "od_appointment_create",
                {
                    "payload": {
                        "appointment_type": "hygiene",
                        "candidate": recall_result.candidates[0].model_dump(mode="json"),
                        "slot": slot_result.slots[0].model_dump(mode="json"),
                    }
                },
            )
        ]
    )


def find_open_slots(db: Session, tenant_id: str, payload: SlotFindArgs) -> list[SlotCandidate]:
    provider = (
        db.execute(
            text(
                """
            select id, full_name
            from providers
            where tenant_id = :tenant_id and type = 'hygienist'
            order by full_name
            limit 1
            """
            ),
            {"tenant_id": tenant_id},
        )
        .mappings()
        .first()
    )
    operatory = (
        db.execute(
            text(
                """
            select id
            from operatories
            where tenant_id = :tenant_id
            order by name
            limit 1
            """
            ),
            {"tenant_id": tenant_id},
        )
        .mappings()
        .first()
    )
    if provider is None or operatory is None:
        return []
    starts = [time(14, 15), time(10, 30), time(15, 30)]
    candidates: list[SlotCandidate] = []
    for start_time in starts:
        starts_at = datetime.combine(payload.target_date, start_time, tzinfo=UTC)
        ends_at = starts_at + timedelta(minutes=payload.duration_min)
        if slot_is_open(db, tenant_id, str(operatory["id"]), starts_at, ends_at):
            candidates.append(
                SlotCandidate(
                    ends_at=ends_at,
                    operatory_id=str(operatory["id"]),
                    provider_id=str(provider["id"]),
                    provider_name=str(provider["full_name"]),
                    slot_id=f"{operatory['id']}:{starts_at.isoformat()}",
                    starts_at=starts_at,
                )
            )
    return candidates


def slot_is_open(
    db: Session, tenant_id: str, operatory_id: str, starts_at: datetime, ends_at: datetime
) -> bool:
    count = db.execute(
        text(
            """
            select count(*) as count
            from appointments
            where tenant_id = :tenant_id
              and operatory_id = :operatory_id
              and status in ('scheduled', 'confirmed', 'arrived')
              and scheduled_start < :ends_at
              and scheduled_end > :starts_at
            """
        ),
        {
            "ends_at": ends_at.isoformat(),
            "operatory_id": operatory_id,
            "starts_at": starts_at.isoformat(),
            "tenant_id": tenant_id,
        },
    ).scalar_one()
    return int(count) == 0


def score_recall_candidates(
    db: Session, tenant_id: str, payload: RecallScoreArgs
) -> list[RecallCandidate]:
    rows = []
    if payload.preferred_recall_id:
        rows.extend(
            db.execute(
                text(
                    """
                    select r.id as recall_id, r.patient_id, r.due_at, p.first_name, p.last_name
                    from recall_targets r
                    join patients p on p.id = r.patient_id
                    where r.tenant_id = :tenant_id
                      and r.status = 'due'
                      and r.id = :preferred_recall_id
                    limit 1
                    """
                ),
                {
                    "preferred_recall_id": payload.preferred_recall_id,
                    "tenant_id": tenant_id,
                },
            )
            .mappings()
            .all()
        )
    rows.extend(
        db.execute(
            text(
                """
                select r.id as recall_id, r.patient_id, r.due_at, p.first_name, p.last_name
                from recall_targets r
                join patients p on p.id = r.patient_id
                where r.tenant_id = :tenant_id
                  and r.status = 'due'
                  and (:preferred_recall_id is null or r.id != :preferred_recall_id)
                order by r.due_at
                limit :limit
                """
            ),
            {
                "limit": max(payload.limit - len(rows), 0),
                "preferred_recall_id": payload.preferred_recall_id,
                "tenant_id": tenant_id,
            },
        )
        .mappings()
        .all()
    )
    candidates: list[RecallCandidate] = []
    for row in rows:
        due_at = ensure_datetime(row["due_at"])
        overdue_days = max((payload.target_date - due_at.date()).days, 0)
        score = round(min(0.92, 0.64 + min(overdue_days / 365, 0.24)), 2)
        candidates.append(
            RecallCandidate(
                due_at=due_at,
                estimated_value_cents=34000,
                likely_to_book=score,
                patient_id=str(row["patient_id"]),
                patient_name=f"{row['first_name']} {str(row['last_name'])[:1]}.",
                reason=f"{overdue_days} days past recall due date",
                recall_id=str(row["recall_id"]),
            )
        )
    return candidates


def target_date_from_prompt(prompt: str) -> date:
    marker = "Target date:"
    for line in prompt.splitlines():
        if line.startswith(marker):
            return date.fromisoformat(line.removeprefix(marker).strip())
    return datetime.now(UTC).date()


def preferred_recall_id_from_prompt(prompt: str) -> str | None:
    marker = "Preferred recall UUID:"
    for line in prompt.splitlines():
        if line.startswith(marker):
            value = line.removeprefix(marker).strip()
            return value or None
    return None


def last_tool_return(
    messages: list[ModelMessage],
    tool_name: str,
    model: type[SlotFindResult] | type[RecallScoreResult] | type[AppointmentBookProposal],
):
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


def ensure_datetime(value: object) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    if isinstance(value, str):
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
    raise TypeError("expected datetime-compatible value")


def idempotency_key(tenant_id: str, slot: SlotCandidate, candidate: RecallCandidate) -> str:
    raw = "|".join([tenant_id, slot.slot_id, candidate.patient_id, slot.starts_at.isoformat()])
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]
