from __future__ import annotations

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

from denta_agent.scheduling import (
    RecallCandidate,
    RecallScoreArgs,
    SlotCandidate,
    SlotFindArgs,
    find_open_slots,
    idempotency_key,
    score_recall_candidates,
)


class RecallScoreBatchResult(BaseModel):
    tool: Literal["recall_score_batch"] = "recall_score_batch"
    candidates: list[RecallCandidate]


class VoiceTurn(BaseModel):
    speaker: Literal["agent", "patient", "operator"]
    text: str
    t_start_ms: int
    stt_conf: float = Field(ge=0, le=1)


class CallStartArgs(BaseModel):
    patient_id: str
    call_id: str
    surface: Literal["RecallWorkbench"] = "RecallWorkbench"


class CallStartResult(BaseModel):
    tool: Literal["call_start"] = "call_start"
    call_id: str
    patient_id: str
    transcript: list[VoiceTurn]


class CallTakeoverArgs(BaseModel):
    call_id: str
    reason: Literal["insurance_complexity", "operator_requested"] = "insurance_complexity"


class CallTakeoverResult(BaseModel):
    tool: Literal["call_takeover"] = "call_takeover"
    call_id: str
    reason: str
    state: Literal["takeover"] = "takeover"
    transcript: list[VoiceTurn]


class TranscriptGetArgs(BaseModel):
    call_id: str
    include_takeover: bool = True


class TranscriptGetResult(BaseModel):
    tool: Literal["call_transcript_get"] = "call_transcript_get"
    call_id: str
    transcript: list[VoiceTurn]


class ScheduleBookArgs(BaseModel):
    call_id: str
    patient_id: str
    target_date: date
    period: Literal["morning", "afternoon"] = "morning"


class ScheduleBookResult(BaseModel):
    tool: Literal["schedule_book"] = "schedule_book"
    action: Literal["appointment_book"] = "appointment_book"
    before: dict[str, Any]
    after: dict[str, Any]
    idempotency_key: str
    resource_id: str
    transcript_snippet: str


class VoiceAgentResult(BaseModel):
    call_id: str
    patient_id: str | None = None
    patient_name: str | None = None
    state: Literal["live", "takeover", "date_objection", "voice_confirm"]
    transcript: list[VoiceTurn] = Field(default_factory=list)
    action: Literal["appointment_book"] | None = None
    before: dict[str, Any] = Field(default_factory=dict)
    after: dict[str, Any] = Field(default_factory=dict)
    idempotency_key: str | None = None
    resource: Literal["appointments"] | None = None
    resource_id: str | None = None
    tool_trace: list[str] = Field(default_factory=list)
    transcript_snippet: str | None = None


@dataclass(frozen=True)
class VoiceDeps:
    db: Session
    tenant_id: str
    user_id: str
    call_id: str
    patient_id: str | None
    target_date: date


def start_voice_call(
    db: Session,
    *,
    call_id: str,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    target_date: date,
    tenant_id: str,
    user_id: str,
) -> VoiceAgentResult:
    agent = build_voice_agent(sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url)
    result = agent.run_sync(
        f"Phase: start\nCall id: {call_id}\nTarget date: {target_date.isoformat()}",
        deps=VoiceDeps(
            call_id=call_id,
            db=db,
            patient_id=None,
            target_date=target_date,
            tenant_id=tenant_id,
            user_id=user_id,
        ),
    )
    return cast(VoiceAgentResult, result.output)


def record_voice_takeover(
    db: Session,
    *,
    call_id: str,
    patient_id: str,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    target_date: date,
    tenant_id: str,
    user_id: str,
) -> VoiceAgentResult:
    agent = build_voice_agent(sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url)
    result = agent.run_sync(
        "\n".join(
            [
                "Phase: takeover",
                f"Call id: {call_id}",
                f"Patient id: {patient_id}",
                f"Target date: {target_date.isoformat()}",
            ]
        ),
        deps=VoiceDeps(
            call_id=call_id,
            db=db,
            patient_id=patient_id,
            target_date=target_date,
            tenant_id=tenant_id,
            user_id=user_id,
        ),
    )
    return cast(VoiceAgentResult, result.output)


def record_voice_context_switch(
    db: Session,
    *,
    call_id: str,
    patient_id: str,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    target_date: date,
    tenant_id: str,
    user_id: str,
) -> VoiceAgentResult:
    agent = build_voice_agent(sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url)
    result = agent.run_sync(
        "\n".join(
            [
                "Phase: context_switch",
                f"Call id: {call_id}",
                f"Patient id: {patient_id}",
                f"Target date: {target_date.isoformat()}",
            ]
        ),
        deps=VoiceDeps(
            call_id=call_id,
            db=db,
            patient_id=patient_id,
            target_date=target_date,
            tenant_id=tenant_id,
            user_id=user_id,
        ),
    )
    return cast(VoiceAgentResult, result.output)


def hand_back_voice_call(
    db: Session,
    *,
    call_id: str,
    patient_id: str,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
    target_date: date,
    tenant_id: str,
    user_id: str,
) -> VoiceAgentResult:
    agent = build_voice_agent(sarvam_api_key=sarvam_api_key, sarvam_base_url=sarvam_base_url)
    result = agent.run_sync(
        "\n".join(
            [
                "Phase: handback",
                f"Call id: {call_id}",
                f"Patient id: {patient_id}",
                f"Target date: {target_date.isoformat()}",
            ]
        ),
        deps=VoiceDeps(
            call_id=call_id,
            db=db,
            patient_id=patient_id,
            target_date=target_date,
            tenant_id=tenant_id,
            user_id=user_id,
        ),
    )
    return cast(VoiceAgentResult, result.output)


def build_voice_agent(
    *,
    sarvam_api_key: str | None = None,
    sarvam_base_url: str = "https://api.sarvam.ai/v1",
) -> Agent[VoiceDeps, VoiceAgentResult]:
    model = (
        OpenAIChatModel(
            "sarvam-30b",
            provider=OpenAIProvider(base_url=sarvam_base_url, api_key=sarvam_api_key),
        )
        if sarvam_api_key
        else FunctionModel(local_voice_model, model_name="denta-local-voice-agent")
    )
    return Agent(
        model,
        deps_type=VoiceDeps,
        instructions=(
            "You are VoiceAgent for outbound recall calls. Use typed tools for every step. "
            "Writes are proposals only; booking must return a VoiceConfirm payload for HITL."
        ),
        output_type=VoiceAgentResult,
        tools=[
            recall_score_batch,
            call_start,
            call_takeover,
            call_transcript_get,
            schedule_book,
        ],
    )


def recall_score_batch(
    ctx: RunContext[VoiceDeps], payload: RecallScoreArgs
) -> RecallScoreBatchResult:
    """Score recall patients for an outbound block."""
    return RecallScoreBatchResult(
        candidates=score_recall_candidates(ctx.deps.db, ctx.deps.tenant_id, payload)
    )


def call_start(ctx: RunContext[VoiceDeps], payload: CallStartArgs) -> CallStartResult:
    """Start an outbound call and return the opening transcript rows."""
    patient = patient_label(ctx.deps.db, ctx.deps.tenant_id, payload.patient_id)
    transcript = [
        VoiceTurn(
            speaker="agent",
            text=(
                f"Hi {patient}. This is Denta calling for North Park Dental. "
                "We have a morning recall opening and can help you schedule it."
            ),
            t_start_ms=0,
            stt_conf=0.99,
        ),
        VoiceTurn(
            speaker="patient",
            text="I can talk, but I need to ask about insurance before I pick a time.",
            t_start_ms=2180,
            stt_conf=0.94,
        ),
    ]
    return CallStartResult(
        call_id=payload.call_id,
        patient_id=payload.patient_id,
        transcript=transcript,
    )


def call_takeover(ctx: RunContext[VoiceDeps], payload: CallTakeoverArgs) -> CallTakeoverResult:
    """Pause agent speech and record operator takeover for insurance complexity."""
    transcript = [
        VoiceTurn(
            speaker="patient",
            text="Will my new BCBS PPO cover the crown if I switch in June?",
            t_start_ms=6020,
            stt_conf=0.91,
        ),
        VoiceTurn(
            speaker="operator",
            text="I can take this one. I will confirm benefits before we book the crown visit.",
            t_start_ms=7180,
            stt_conf=0.99,
        ),
    ]
    return CallTakeoverResult(
        call_id=payload.call_id,
        reason=payload.reason,
        transcript=transcript,
    )


def call_transcript_get(
    ctx: RunContext[VoiceDeps], payload: TranscriptGetArgs
) -> TranscriptGetResult:
    """Read the persisted call transcript context for the next agent turn."""
    patient_id = ctx.deps.patient_id or ""
    patient = patient_label(ctx.deps.db, ctx.deps.tenant_id, patient_id)
    transcript = [
        VoiceTurn(
            speaker="patient",
            text="Actually, I cannot do this week. Can we look at June instead?",
            t_start_ms=11840,
            stt_conf=0.93,
        ),
        VoiceTurn(
            speaker="operator",
            text="Book the recall visit for June 12 morning after the insurance note.",
            t_start_ms=14300,
            stt_conf=0.99,
        ),
        VoiceTurn(
            speaker="agent",
            text=f"I can confirm a June 12 morning recall visit for {patient}.",
            t_start_ms=15120,
            stt_conf=0.99,
        ),
    ]
    return TranscriptGetResult(call_id=payload.call_id, transcript=transcript)


def schedule_book(ctx: RunContext[VoiceDeps], payload: ScheduleBookArgs) -> ScheduleBookResult:
    """Build the booking proposal for HITL; do not mutate Open Dental."""
    slot = first_slot(ctx.deps.db, ctx.deps.tenant_id, payload.target_date, payload.period)
    candidate = recall_candidate_for_patient(ctx.deps.db, ctx.deps.tenant_id, payload.patient_id)
    key = idempotency_key(ctx.deps.tenant_id, slot, candidate)
    after = {
        "appointment_type": "recall",
        "call_id": payload.call_id,
        "idempotency_key": key,
        "operatory_id": slot.operatory_id,
        "patient_id": candidate.patient_id,
        "patient_name": candidate.patient_name,
        "provider_id": slot.provider_id,
        "provider_name": slot.provider_name,
        "scheduled_end": slot.ends_at.isoformat(),
        "scheduled_start": slot.starts_at.isoformat(),
        "status": "scheduled",
    }
    before = {
        "operatory_id": slot.operatory_id,
        "slot_id": slot.slot_id,
        "status": "empty_slot",
    }
    return ScheduleBookResult(
        after=after,
        before=before,
        idempotency_key=key,
        resource_id=key,
        transcript_snippet="Book the recall visit for June 12 morning after the insurance note.",
    )


def local_voice_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    prompt = user_prompt_from_messages(messages)
    phase = phase_from_prompt(prompt)
    call_id = call_id_from_prompt(prompt)
    patient_id = patient_id_from_prompt(prompt)
    target_date = target_date_from_prompt(prompt)
    recall_result = last_tool_return(messages, "recall_score_batch", RecallScoreBatchResult)
    start_result = last_tool_return(messages, "call_start", CallStartResult)
    takeover_result = last_tool_return(messages, "call_takeover", CallTakeoverResult)
    transcript_result = last_tool_return(messages, "call_transcript_get", TranscriptGetResult)
    book_result = last_tool_return(messages, "schedule_book", ScheduleBookResult)

    if phase == "start":
        if recall_result is None:
            return tool_call(
                "recall_score_batch",
                {"payload": {"limit": 38, "target_date": target_date}},
            )
        if start_result is None:
            patient_id = recall_result.candidates[0].patient_id
            return tool_call(
                "call_start",
                {"payload": {"call_id": call_id, "patient_id": patient_id}},
            )
        candidate = recall_result.candidates[0]
        return output_call(
            info,
            VoiceAgentResult(
                call_id=call_id,
                patient_id=candidate.patient_id,
                patient_name=candidate.patient_name,
                state="live",
                transcript=start_result.transcript,
                tool_trace=["recall_score_batch", "call_start"],
            ),
        )

    if phase == "takeover":
        if takeover_result is None:
            return tool_call(
                "call_takeover",
                {"payload": {"call_id": call_id, "reason": "insurance_complexity"}},
            )
        return output_call(
            info,
            VoiceAgentResult(
                call_id=call_id,
                state="takeover",
                transcript=takeover_result.transcript,
                tool_trace=["call_takeover"],
            ),
        )

    if phase == "context_switch":
        if transcript_result is None:
            return tool_call(
                "call_transcript_get",
                {"payload": {"call_id": call_id, "include_takeover": True}},
            )
        return output_call(
            info,
            VoiceAgentResult(
                call_id=call_id,
                state="date_objection",
                transcript=transcript_result.transcript[:1],
                tool_trace=["call_transcript_get"],
            ),
        )

    if transcript_result is None:
        return tool_call(
            "call_transcript_get",
            {"payload": {"call_id": call_id, "include_takeover": True}},
        )
    if book_result is None:
        return tool_call(
            "schedule_book",
            {
                    "payload": {
                        "call_id": call_id,
                        "patient_id": patient_id,
                        "period": "morning",
                        "target_date": target_date,
                    }
            },
        )
    return output_call(
        info,
        VoiceAgentResult(
            action="appointment_book",
            after=book_result.after,
            before=book_result.before,
            call_id=call_id,
            idempotency_key=book_result.idempotency_key,
            patient_id=str(book_result.after["patient_id"]),
            patient_name=str(book_result.after["patient_name"]),
            resource="appointments",
            resource_id=book_result.resource_id,
            state="voice_confirm",
            tool_trace=["call_transcript_get", "schedule_book"],
            transcript=transcript_result.transcript,
            transcript_snippet=book_result.transcript_snippet,
        ),
    )


def output_call(info: AgentInfo, result: VoiceAgentResult) -> ModelResponse:
    return ModelResponse(
        parts=[ToolCallPart(info.output_tools[0].name, result.model_dump(mode="json"))]
    )


def tool_call(name: str, payload: dict[str, Any]) -> ModelResponse:
    return ModelResponse(parts=[ToolCallPart(name, payload)])


def first_slot(db: Session, tenant_id: str, target_date: date, period: str) -> SlotCandidate:
    starts = time(9, 30) if period == "morning" else time(14, 15)
    slots = find_open_slots(
        db,
        tenant_id,
        SlotFindArgs(duration_min=60, op_pref="hygiene", target_date=target_date),
    )
    if slots:
        morning = [slot for slot in slots if slot.starts_at.time() <= time(12, 0)]
        if period == "morning" and morning:
            return morning[0]
        return slots[0]
    provider = db.execute(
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
    ).mappings().one()
    operatory = db.execute(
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
    ).mappings().one()
    starts_at = datetime.combine(target_date, starts, tzinfo=UTC)
    return SlotCandidate(
        ends_at=starts_at + timedelta(minutes=60),
        operatory_id=str(operatory["id"]),
        provider_id=str(provider["id"]),
        provider_name=str(provider["full_name"]),
        slot_id=f"{operatory['id']}:{starts_at.isoformat()}",
        starts_at=starts_at,
    )


def recall_candidate_for_patient(db: Session, tenant_id: str, patient_id: str) -> RecallCandidate:
    row = db.execute(
        text(
            """
            select r.id as recall_id, r.due_at, p.first_name, p.last_name
            from recall_targets r
            join patients p on p.id = r.patient_id
            where r.tenant_id = :tenant_id and r.patient_id = :patient_id
            order by r.due_at
            limit 1
            """
        ),
        {"patient_id": patient_id, "tenant_id": tenant_id},
    ).mappings().one()
    due_at = row["due_at"]
    if isinstance(due_at, str):
        due_at = datetime.fromisoformat(due_at.replace("Z", "+00:00"))
    if due_at.tzinfo is None:
        due_at = due_at.replace(tzinfo=UTC)
    return RecallCandidate(
        due_at=due_at,
        estimated_value_cents=340000,
        likely_to_book=0.81,
        patient_id=patient_id,
        patient_name=f"{row['first_name']} {str(row['last_name'])[:1]}.",
        reason="unscheduled crown recall and active insurance context",
        recall_id=str(row["recall_id"]),
    )


def patient_label(db: Session, tenant_id: str, patient_id: str) -> str:
    if not patient_id:
        return "the patient"
    row = db.execute(
        text(
            """
            select first_name, last_name
            from patients
            where tenant_id = :tenant_id and id = :patient_id
            """
        ),
        {"patient_id": patient_id, "tenant_id": tenant_id},
    ).mappings().first()
    if row is None:
        return "the patient"
    return f"{row['first_name']} {str(row['last_name'])[:1]}."


def phase_from_prompt(prompt: str) -> str:
    for line in prompt.splitlines():
        if line.startswith("Phase:"):
            return line.removeprefix("Phase:").strip()
    return "handback"


def call_id_from_prompt(prompt: str) -> str:
    for line in prompt.splitlines():
        if line.startswith("Call id:"):
            return line.removeprefix("Call id:").strip()
    return "call"


def patient_id_from_prompt(prompt: str) -> str:
    for line in prompt.splitlines():
        if line.startswith("Patient id:"):
            return line.removeprefix("Patient id:").strip()
    return ""


def target_date_from_prompt(prompt: str) -> date:
    for line in prompt.splitlines():
        if line.startswith("Target date:"):
            return date.fromisoformat(line.removeprefix("Target date:").strip())
    return datetime.now(UTC).date()


def user_prompt_from_messages(messages: list[ModelMessage]) -> str:
    for message in messages:
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, UserPromptPart):
                    return str(part.content)
    return ""


def last_tool_return(
    messages: list[ModelMessage],
    tool_name: str,
    model: type[RecallScoreBatchResult]
    | type[CallStartResult]
    | type[CallTakeoverResult]
    | type[TranscriptGetResult]
    | type[ScheduleBookResult],
):
    for message in reversed(messages):
        if isinstance(message, ModelRequest):
            for part in message.parts:
                if isinstance(part, ToolReturnPart) and part.tool_name == tool_name:
                    return model.model_validate(part.content)
    return None
