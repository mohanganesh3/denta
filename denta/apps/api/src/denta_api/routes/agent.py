from __future__ import annotations

import asyncio
import json
import time
from datetime import datetime, timedelta
from typing import Annotated, Any
from uuid import UUID

from denta_agent import run_readonly_agent
from denta_agent.write_tools import (
    WRITE_TOOL_ACTIONS,
    WriteActionProposal,
    WriteDeps,
    propose_write_action,
)
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from pydantic import BaseModel, SecretStr
from qbo_client import (
    QboJournalEntryCreate,
    QboOAuthConfig,
    QuickBooksClient,
    QuickBooksOAuthClient,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from denta_api.database import get_agent_read_db, get_db
from denta_api.deps import current_role_names, tenant_scoped_user
from denta_api.models import (
    AgentInterrupt,
    AgentMessage,
    AgentRun,
    AgentThread,
    Appointment,
    AuditLog,
    Claim,
    Document,
    Patient,
    Procedure,
    RecallTarget,
    User,
    new_id,
    utc_now,
)
from denta_api.observability import emit_agent_event
from denta_api.rbac import role_allowed
from denta_api.schemas import AgentMutationRequest, AgentStreamRequest, ApprovalResumeRequest
from denta_api.services.qbo import QuickBooksJournalEntryPoster
from denta_api.settings import Settings, get_settings, sync_database_url

router = APIRouter(prefix="/api/agent", tags=["agent"])


def _get_checkpointer():
    """Module-level lazy singleton for the LangGraph Postgres checkpointer."""
    try:
        from langgraph.checkpoint.postgres import PostgresSaver
        import psycopg
        settings = get_settings()
        url = settings.agent_read_database_url or sync_database_url(settings.database_url)
        pg_url = url.replace("postgresql+psycopg://", "postgresql://", 1)
        conn = psycopg.connect(pg_url, autocommit=True)
        checkpointer = PostgresSaver(conn)
        checkpointer.setup()
        return checkpointer
    except Exception:
        return None


_checkpointer = _get_checkpointer()
ID_STRIP_CHARS = ".,;:()[]{}<>\"'"
DEMO_DENIED_CLAIM_NUMBERS = {
    "4473": 210_000,
    "4481": 168_000,
    "4489": 94_000,
    "4502": 208_000,
}


class ApprovalState(BaseModel):
    value: dict[str, Any]
    resume: dict[str, Any] | None = None


def interrupt_for_approval(value: dict[str, Any]) -> dict[str, Any]:
    graph = StateGraph(ApprovalState)

    def pause_node(state: ApprovalState) -> dict[str, Any]:
        return {"resume": interrupt(state.value)}

    graph.add_node("interrupt_for_approval", pause_node)
    graph.add_edge(START, "interrupt_for_approval")
    graph.add_edge("interrupt_for_approval", END)
    result = graph.compile().invoke({"value": value})
    return {"interrupts": [item.value for item in result.get("__interrupt__", [])]}


@router.post("/stream")
def stream_agent(
    payload: AgentStreamRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    agent_db: Annotated[Session, Depends(get_agent_read_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> StreamingResponse:
    result = execute_agent_run(db, agent_db=agent_db, user=user, payload=payload, settings=settings)

    def events():
        thread_event = {
            "name": "agent_thread",
            "payload": {"run_id": result["run_id"], "thread_id": result["thread_id"]},
            "type": "thread",
        }
        yield f"data: {json.dumps(thread_event)}\n\n"
        for event in result["events"]:
            yield f"data: {json.dumps(serialize_event(event))}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")


@router.post("/actions/start")
def start_mutation(
    payload: AgentMutationRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    thread = resolve_thread(db, user=user, thread_id=payload.thread_id)
    proposal = propose_action(db, user=user, message=payload.message, settings=settings)
    enforce_action(user, proposal)
    graph_pause = interrupt_for_approval(proposal)
    run = AgentRun(
        id=new_id(),
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        status="interrupted",
        started_at=utc_now(),
        completed_at=None,
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(run)
    db.flush()
    emit_agent_event(
        "mutation_interrupted",
        action=proposal["action"],
        run_id=run.id,
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        user_id=user.id,
    )
    pending = AgentInterrupt(
        id=new_id(),
        tenant_id=user.tenant_id,
        run_id=run.id,
        status="pending",
        value=proposal,
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(pending)
    db.add(
        AgentMessage(
            id=new_id(),
            tenant_id=user.tenant_id,
            thread_id=thread.id,
            role="user",
            content=payload.message,
            citations=[],
            created_at=utc_now(),
            updated_at=utc_now(),
            deleted_at=None,
        )
    )
    db.commit()
    return {
        "approval": proposal,
        "interrupt_id": pending.id,
        "langgraph": graph_pause,
        "run_id": run.id,
        "status": "interrupted",
        "thread_id": thread.id,
    }


@router.post("/interrupts/{interrupt_id}/resume")
def resume_mutation(
    interrupt_id: str,
    payload: ApprovalResumeRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    decision = payload.decision.lower()
    if decision not in {"approved", "rejected"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="bad decision")
    pending = db.scalar(
        select(AgentInterrupt).where(
            AgentInterrupt.id == interrupt_id,
            AgentInterrupt.tenant_id == user.tenant_id,
        )
    )
    if pending is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="interrupt not found")
    if pending.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="interrupt already resumed",
        )
    run = db.get(AgentRun, pending.run_id)
    if run is None or run.tenant_id != user.tenant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="run not found")
    proposal = dict(pending.value)
    enforce_action(user, proposal)
    resume_command = Command(resume={"decision": decision})
    if decision == "rejected":
        pending.status = "rejected"
        run.status = "completed"
        run.completed_at = utc_now()
        db.commit()
        emit_agent_event(
            "mutation_resumed",
            decision="rejected",
            run_id=run.id,
            tenant_id=user.tenant_id,
            thread_id=run.thread_id,
            user_id=user.id,
        )
        return {"command": str(resume_command), "status": "rejected"}
    before, after = execute_approved_action(db, user=user, proposal=proposal, settings=settings)
    db.add(
        AuditLog(
            id=new_id(),
            tenant_id=user.tenant_id,
            actor_user_id=user.id,
            agent_run_id=run.id,
            action=str(proposal["action"]),
            external_request_id=str(proposal.get("idempotency_key") or pending.id),
            external_response_id=str(after.get("appointment_id") or after.get("status")),
            resource_type=str(proposal["resource"]),
            resource_id=str(proposal["resource_id"]),
            before=before,
            after=after,
            hitl_token_hash=pending.id,
            source_system=str(proposal["resource"]),
            status="approved",
            tool_call_id=str(proposal.get("idempotency_key") or pending.id),
            created_at=utc_now(),
        )
    )
    pending.status = "approved"
    pending.value = {**proposal, "resume": {"decision": "approved"}}
    run.status = "completed"
    run.completed_at = utc_now()
    db.commit()
    emit_agent_event(
        "mutation_resumed",
        action=proposal["action"],
        decision="approved",
        run_id=run.id,
        tenant_id=user.tenant_id,
        thread_id=run.thread_id,
        user_id=user.id,
    )
    return {"after": after, "before": before, "command": str(resume_command), "status": "approved"}


def execute_agent_run(
    db: Session,
    *,
    agent_db: Session,
    payload: AgentStreamRequest,
    settings: Settings,
    user: User,
) -> dict[str, Any]:
    thread = resolve_thread(db, user=user, thread_id=payload.thread_id)
    run = AgentRun(
        id=new_id(),
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        status="running",
        started_at=utc_now(),
        completed_at=None,
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(run)
    db.add(
        AgentMessage(
            id=new_id(),
            tenant_id=user.tenant_id,
            thread_id=thread.id,
            role="user",
            content=payload.message,
            citations=[],
            created_at=utc_now(),
            updated_at=utc_now(),
            deleted_at=None,
        )
    )
    db.flush()
    emit_agent_event(
        "run_started",
        run_id=run.id,
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        user_id=user.id,
    )
    result = run_readonly_agent(
        agent_db,
        question=payload.message,
        sarvam_api_key=agent_sarvam_key(settings),
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        user_id=user.id,
        checkpointer=_checkpointer,
        current_page=payload.current_page,
    )
    citations = [citation.model_dump() for citation in result["retrieved"]]
    db.add(
        AgentMessage(
            id=new_id(),
            tenant_id=user.tenant_id,
            thread_id=thread.id,
            role="assistant",
            content=str(result["answer"]),
            citations=citations,
            created_at=utc_now(),
            updated_at=utc_now(),
            deleted_at=None,
        )
    )
    run.status = "completed"
    run.completed_at = utc_now()
    db.commit()
    emit_agent_event(
        "run_completed",
        citation_count=len(citations),
        event_count=len(result["events"]),
        run_id=run.id,
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        user_id=user.id,
    )
    return result | {"run_id": run.id, "thread_id": thread.id}


def resolve_thread(db: Session, *, user: User, thread_id: str | None) -> AgentThread:
    if thread_id is not None:
        thread = db.scalar(
            select(AgentThread).where(
                AgentThread.id == thread_id,
                AgentThread.tenant_id == user.tenant_id,
                AgentThread.user_id == user.id,
            )
        )
        if thread is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="thread not found")
        return thread
    thread = AgentThread(
        id=new_id(),
        tenant_id=user.tenant_id,
        user_id=user.id,
        title="Practice question",
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(thread)
    db.flush()
    return thread


@router.get("/threads/{thread_id}/messages")
def get_thread_messages(
    thread_id: str,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[dict[str, Any]]:
    thread = db.scalar(
        select(AgentThread).where(
            AgentThread.id == thread_id,
            AgentThread.tenant_id == user.tenant_id,
            AgentThread.user_id == user.id,
        )
    )
    if thread is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="thread not found")
    messages = db.scalars(
        select(AgentMessage)
        .where(
            AgentMessage.thread_id == thread_id,
            AgentMessage.tenant_id == user.tenant_id,
            AgentMessage.deleted_at.is_(None),
        )
        .order_by(AgentMessage.created_at.asc())
    ).all()
    return [
        {
            "id": msg.id,
            "role": msg.role,
            "content": msg.content,
            "citations": msg.citations or [],
            "created_at": msg.created_at.isoformat() if msg.created_at else None,
        }
        for msg in messages
    ]


def serialize_event(event: Any) -> dict[str, Any]:
    return event.model_dump(mode="json") if hasattr(event, "model_dump") else dict(event)


def agent_sarvam_key(settings: Settings) -> str | None:
    return settings.sarvam_api_key if settings.agent_live_sarvam else None


def propose_action(db: Session, *, user: User, message: str, settings: Settings) -> dict[str, Any]:
    resource_id = resolve_resource_id(db, user, message)
    if resource_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Select a claim, appointment, or recall row before starting this action.",
        )
    proposal = propose_write_action(
        message,
        deps=WriteDeps(
            role_names=current_role_names(user),
            tenant_id=user.tenant_id,
            user_id=user.id,
        ),
        resource_id=resource_id,
        sarvam_api_key=agent_sarvam_key(settings),
    )
    builder = APPROVAL_BUILDERS.get(proposal.action)
    if builder is not None:
        return builder(db, user, proposal)
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="unsupported action",
    )


def approval_payload(
    action: str,
    resource: str,
    permission: str,
    resource_id: str,
    before: dict[str, Any],
    after: dict[str, Any],
) -> dict[str, Any]:
    if action not in WRITE_TOOL_ACTIONS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="unsupported action",
        )
    return {
        "action": action,
        "after": after,
        "before": before,
        "diff": {"after": after, "before": before},
        "permission": permission,
        "resource": resource,
        "resource_id": resource_id,
    }


def post_claim_approval(db: Session, user: User, proposal: WriteActionProposal) -> dict[str, Any]:
    claim = tenant_claim(db, user, proposal.resource_id)
    before = claim_snapshot(claim)
    after = {**before, "status": "submitted"}
    return approval_payload("post_claim", "claims", "post", claim.id, before, after)


def appeal_claim_approval(db: Session, user: User, proposal: WriteActionProposal) -> dict[str, Any]:
    claim = tenant_claim(db, user, proposal.resource_id)
    before = claim_snapshot(claim)
    after = {**before, "status": "appealed"}
    return approval_payload("mark_claim_appealed", "claims", "appeal", claim.id, before, after)


def reschedule_appointment_approval(
    db: Session, user: User, proposal: WriteActionProposal
) -> dict[str, Any]:
    appointment = tenant_appointment(db, user, proposal.resource_id)
    before = appointment_snapshot(appointment)
    next_start = appointment.scheduled_start + timedelta(days=7)
    after = {**before, "scheduled_start": next_start.isoformat()}
    return approval_payload(
        "reschedule_appointment",
        "appointments",
        "reschedule",
        appointment.id,
        before,
        after,
    )


def assign_recall_approval(
    db: Session, user: User, proposal: WriteActionProposal
) -> dict[str, Any]:
    recall = tenant_recall(db, user, proposal.resource_id)
    before = recall_snapshot(recall)
    after = {**before, "assignee_user_id": user.id, "status": "scheduled"}
    return approval_payload("assign_recall", "recall", "assign", recall.id, before, after)


def draft_patient_sms_approval(
    db: Session, user: User, proposal: WriteActionProposal
) -> dict[str, Any]:
    patient = tenant_patient(db, user, proposal.resource_id)
    before = {"drafts": 0, "patient_id": patient.id}
    body = str(proposal.payload.get("body", "Please call the office to confirm your appointment."))
    after = {"body": body, "patient_id": patient.id}
    return approval_payload(
        "draft_patient_sms",
        "communications",
        "draft",
        patient.id,
        before,
        after,
    )


APPROVAL_BUILDERS = {
    "assign_recall": assign_recall_approval,
    "draft_patient_sms": draft_patient_sms_approval,
    "mark_claim_appealed": appeal_claim_approval,
    "post_claim": post_claim_approval,
    "reschedule_appointment": reschedule_appointment_approval,
}


def enforce_action(user: User, proposal: dict[str, Any]) -> None:
    allowed = role_allowed(
        current_role_names(user),
        str(proposal["resource"]),
        str(proposal["permission"]),
    )
    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="role denied")


def execute_approved_action(
    db: Session, *, settings: Settings, user: User, proposal: dict[str, Any]
) -> tuple[dict[str, Any], dict[str, Any]]:
    executor = ACTION_EXECUTORS.get(str(proposal["action"]))
    if executor is not None:
        return executor(db, user, proposal, settings)
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="unsupported action",
    )


def execute_post_claim(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    del settings
    claim = tenant_claim(db, user, str(proposal["resource_id"]))
    before = claim_snapshot(claim)
    claim.status = "submitted"
    claim.submitted_at = utc_now()
    return before, claim_snapshot(claim)


def execute_claim_appeal(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    del settings
    claim = tenant_claim(db, user, str(proposal["resource_id"]))
    before = claim_snapshot(claim)
    claim.status = "appealed"
    return before, claim_snapshot(claim)


def execute_claim_batch_post(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    del settings
    claim_ids = [str(value) for value in proposal.get("claim_ids", [])]
    before_rows: list[dict[str, Any]] = []
    after_rows: list[dict[str, Any]] = []
    reused = 0
    for claim_id in claim_ids:
        claim = tenant_claim(db, user, claim_id)
        before = claim_snapshot(claim)
        before_rows.append(before)
        if claim.status == "submitted":
            reused += 1
        else:
            claim.status = "submitted"
            claim.submitted_at = utc_now()
        after_rows.append(claim_snapshot(claim))
    return {"claims": before_rows}, {
        "claims": after_rows,
        "idempotent_count": reused,
        "status": "submitted",
    }


def execute_claim_batch_appeal(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    del settings
    claim_ids = [str(value) for value in proposal.get("claim_ids", [])]
    before_rows: list[dict[str, Any]] = []
    after_rows: list[dict[str, Any]] = []
    for claim_id in claim_ids:
        claim = tenant_claim(db, user, claim_id)
        before_rows.append(claim_snapshot(claim))
        claim.status = "appealed"
        after_rows.append(claim_snapshot(claim))
    return {"claims": before_rows}, {"claims": after_rows, "status": "appealed"}


def execute_reschedule(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    del settings
    appointment = tenant_appointment(db, user, str(proposal["resource_id"]))
    before = appointment_snapshot(appointment)
    duration = appointment.scheduled_end - appointment.scheduled_start
    appointment.scheduled_start = appointment.scheduled_start + timedelta(days=7)
    appointment.scheduled_end = appointment.scheduled_start + duration
    return before, appointment_snapshot(appointment)


def execute_assign_recall(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    del settings
    recall = tenant_recall(db, user, str(proposal["resource_id"]))
    before = recall_snapshot(recall)
    recall.status = "scheduled"
    return before, recall_snapshot(recall) | {"assignee_user_id": user.id}


def execute_appointment_book(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    del settings
    after = dict(proposal["after"])
    idempotency_key = str(after["idempotency_key"])
    marker = f"agent:{idempotency_key}"
    existing = db.scalar(
        select(Appointment).where(
            Appointment.tenant_id == user.tenant_id,
            Appointment.confirmation_method == marker,
        )
    )
    before = dict(proposal["before"])
    if existing is not None:
        ensure_scheduled_procedure(db, user, existing, after)
        return before, appointment_snapshot(existing) | {"idempotent": True}
    appointment = Appointment(
        id=new_id(),
        tenant_id=user.tenant_id,
        patient_id=str(after["patient_id"]),
        provider_id=str(after["provider_id"]),
        operatory_id=str(after["operatory_id"]),
        scheduled_start=parse_datetime(str(after["scheduled_start"])),
        scheduled_end=parse_datetime(str(after["scheduled_end"])),
        status="scheduled",
        confirmation_method=marker,
        broken_at=None,
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(appointment)
    db.flush()
    ensure_scheduled_procedure(db, user, appointment, after)
    return before, appointment_snapshot(appointment) | {"idempotent": False}


def ensure_scheduled_procedure(
    db: Session, user: User, appointment: Appointment, after: dict[str, Any]
) -> None:
    existing = db.scalar(
        select(Procedure).where(
            Procedure.tenant_id == user.tenant_id,
            Procedure.appointment_id == appointment.id,
        )
    )
    if existing is not None:
        return
    db.add(
        Procedure(
            id=new_id(),
            tenant_id=user.tenant_id,
            appointment_id=appointment.id,
            provider_id=appointment.provider_id,
            cdt_code=str(after.get("cdt_code", "D1110")),
            tooth=None,
            surface=None,
            fee_cents=int(after.get("estimated_value_cents", 34000)),
            posted_at=appointment.scheduled_start,
            created_at=utc_now(),
            updated_at=utc_now(),
            deleted_at=None,
        )
    )


def execute_patient_sms(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    del settings
    patient = tenant_patient(db, user, str(proposal["resource_id"]))
    before = {"patient_id": patient.id}
    after = dict(proposal["after"])
    db.add(
        Document(
            id=new_id(),
            tenant_id=user.tenant_id,
            patient_id=patient.id,
            kind="sms_draft",
            title="Patient SMS draft",
            body=str(after["body"]),
            embedding=None,
            created_at=utc_now(),
            updated_at=utc_now(),
            deleted_at=None,
        )
    )
    return before, after


def execute_qbo_journal_entries(
    db: Session, user: User, proposal: dict[str, Any], settings: Settings
) -> tuple[dict[str, Any], dict[str, Any]]:
    if not all(
        [
            settings.qbo_client_id,
            settings.qbo_client_secret,
            settings.qbo_realm_id,
            settings.qbo_refresh_token,
        ]
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="QuickBooks sandbox credentials are required before posting journal entries.",
        )
    entries = [
        QboJournalEntryCreate.model_validate(entry["payload"])
        for entry in proposal.get("entries", [])
        if isinstance(entry, dict)
    ]
    request_ids = [
        str(entry["request_id"]) for entry in proposal.get("entries", []) if isinstance(entry, dict)
    ]
    posted = asyncio.run(post_qbo_entries(db, user, settings, entries, request_ids))
    return dict(proposal["before"]), {
        "entry_count": len(posted),
        "posted": posted,
        "status": "posted",
    }


async def post_qbo_entries(
    db: Session,
    user: User,
    settings: Settings,
    entries: list[QboJournalEntryCreate],
    request_ids: list[str],
) -> list[dict[str, Any]]:
    oauth_config = QboOAuthConfig(
        auth_url=settings.qbo_auth_url,
        client_id=str(settings.qbo_client_id),
        client_secret=SecretStr(str(settings.qbo_client_secret)),
        redirect_uri=settings.qbo_redirect_uri,
        token_url=settings.qbo_token_url,
    )
    async with QuickBooksOAuthClient(config=oauth_config) as oauth:
        tokens = await oauth.refresh_access_token(str(settings.qbo_refresh_token))
    qbo = QuickBooksClient(
        access_token=tokens.access_token.get_secret_value(),
        base_url=settings.qbo_base_url,
        minor_version=settings.qbo_minor_version,
        realm_id=str(settings.qbo_realm_id),
    )
    poster = QuickBooksJournalEntryPoster(db)
    posted = []
    for entry, request_id in zip(entries, request_ids, strict=True):
        result = await poster.post(
            client=qbo,
            entry=entry,
            realm_id=str(settings.qbo_realm_id),
            request_id=request_id,
            tenant_id=user.tenant_id,
        )
        posted.append(
            {
                "qbo_id": result.qbo_id,
                "request_id": request_id,
                "reused_existing": result.reused_existing,
                "sync_token": result.sync_token,
            }
        )
    return posted


def parse_datetime(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed


ACTION_EXECUTORS = {
    "assign_recall": execute_assign_recall,
    "appointment_book": execute_appointment_book,
    "claim_batch_appeal": execute_claim_batch_appeal,
    "claim_batch_post": execute_claim_batch_post,
    "draft_patient_sms": execute_patient_sms,
    "mark_claim_appealed": execute_claim_appeal,
    "post_claim": execute_post_claim,
    "qbo_journalentry_create": execute_qbo_journal_entries,
    "reschedule_appointment": execute_reschedule,
}


def first_id(message: str) -> str | None:
    for raw_token in message.split():
        token = raw_token.strip(ID_STRIP_CHARS)
        try:
            return str(UUID(token))
        except ValueError:
            continue
    return None


def resolve_resource_id(db: Session, user: User, message: str) -> str | None:
    direct = first_id(message)
    if direct is not None:
        return direct
    lowered = message.lower()
    tokens = [token.strip(ID_STRIP_CHARS) for token in message.split()]
    if "claim" in lowered or "appeal" in lowered or "insurance" in lowered:
        for token in tokens:
            if token in DEMO_DENIED_CLAIM_NUMBERS:
                claim = db.scalar(
                    select(Claim)
                    .where(
                        Claim.tenant_id == user.tenant_id,
                        Claim.status == "denied",
                        Claim.total_billed_cents - Claim.total_paid_cents
                        == DEMO_DENIED_CLAIM_NUMBERS[token],
                    )
                    .order_by(Claim.submitted_at.asc())
                )
                if claim is not None:
                    return claim.id
            if len(token) >= 4:
                claim = db.scalar(
                    select(Claim)
                    .where(Claim.tenant_id == user.tenant_id, Claim.id.like(f"{token}%"))
                    .order_by(Claim.submitted_at.asc())
                )
                if claim is not None:
                    return claim.id
        claim = db.scalar(
            select(Claim)
            .where(
                Claim.tenant_id == user.tenant_id,
                Claim.status.in_(("ready", "draft", "denied", "submitted")),
            )
            .order_by(Claim.submitted_at.asc())
        )
        return claim.id if claim is not None else None
    if "appointment" in lowered or "reschedule" in lowered or "booking" in lowered:
        appointment = db.scalar(
            select(Appointment)
            .where(
                Appointment.tenant_id == user.tenant_id,
                Appointment.status.in_(("scheduled", "confirmed", "arrived", "completed")),
            )
            .order_by(Appointment.scheduled_start.desc())
        )
        return appointment.id if appointment is not None else None
    if "recall" in lowered:
        recall = db.scalar(
            select(RecallTarget)
            .where(RecallTarget.tenant_id == user.tenant_id, RecallTarget.status == "due")
            .order_by(RecallTarget.due_at.asc())
        )
        return recall.id if recall is not None else None
    return None


def tenant_claim(db: Session, user: User, claim_id: str) -> Claim:
    claim = db.scalar(select(Claim).where(Claim.id == claim_id, Claim.tenant_id == user.tenant_id))
    if claim is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="claim not found")
    return claim


def tenant_appointment(db: Session, user: User, appointment_id: str) -> Appointment:
    appointment = db.scalar(
        select(Appointment).where(
            Appointment.id == appointment_id,
            Appointment.tenant_id == user.tenant_id,
        )
    )
    if appointment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="appointment not found")
    return appointment


def tenant_recall(db: Session, user: User, recall_id: str) -> RecallTarget:
    recall = db.scalar(
        select(RecallTarget).where(
            RecallTarget.id == recall_id,
            RecallTarget.tenant_id == user.tenant_id,
        )
    )
    if recall is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="recall not found")
    return recall


def tenant_patient(db: Session, user: User, patient_id: str) -> Patient:
    patient = db.scalar(
        select(Patient).where(
            Patient.id == patient_id,
            Patient.tenant_id == user.tenant_id,
        )
    )
    if patient is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="patient not found")
    return patient


def claim_snapshot(claim: Claim) -> dict[str, Any]:
    return {
        "claim_id": claim.id,
        "status": claim.status,
        "submitted_at": claim.submitted_at.isoformat() if claim.submitted_at else None,
        "total_billed_cents": claim.total_billed_cents,
        "total_paid_cents": claim.total_paid_cents,
    }


def appointment_snapshot(appointment: Appointment) -> dict[str, Any]:
    return {
        "appointment_id": appointment.id,
        "scheduled_end": appointment.scheduled_end.isoformat(),
        "scheduled_start": appointment.scheduled_start.isoformat(),
        "status": appointment.status,
    }


def recall_snapshot(recall: RecallTarget) -> dict[str, Any]:
    return {"due_at": recall.due_at.isoformat(), "recall_id": recall.id, "status": recall.status}
