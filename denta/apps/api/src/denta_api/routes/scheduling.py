from __future__ import annotations

from datetime import date, timedelta
from typing import Annotated, Any

from denta_agent import propose_scheduling_booking
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from denta_api.database import get_db
from denta_api.deps import tenant_scoped_user
from denta_api.models import AgentInterrupt, AgentRun, User, new_id, utc_now
from denta_api.observability import emit_agent_event
from denta_api.routes.agent import enforce_action, interrupt_for_approval, resolve_thread
from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/scheduling", tags=["scheduling"])


class SchedulingProposalRequest(BaseModel):
    recall_id: str | None = None
    target_date: date | None = None
    thread_id: str | None = None


@router.post("/propose")
def propose_booking(
    payload: SchedulingProposalRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    target_date = payload.target_date or (utc_now().date() + timedelta(days=1))
    thread = resolve_thread(db, user=user, thread_id=payload.thread_id)
    proposal = propose_scheduling_booking(
        db,
        preferred_recall_id=payload.recall_id,
        sarvam_api_key=settings.sarvam_api_key if settings.agent_live_sarvam else None,
        target_date=target_date,
        tenant_id=user.tenant_id,
        user_id=user.id,
    )
    approval = {
        "action": proposal.action,
        "after": proposal.after,
        "before": proposal.before,
        "diff": {"after": proposal.after, "before": proposal.before},
        "idempotency_key": proposal.idempotency_key,
        "permission": "book",
        "resource": proposal.resource,
        "resource_id": proposal.resource_id,
        "tool_trace": proposal.tool_trace,
    }
    enforce_action(user, approval)
    graph_pause = interrupt_for_approval(approval)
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
    pending = AgentInterrupt(
        id=new_id(),
        tenant_id=user.tenant_id,
        run_id=run.id,
        status="pending",
        value=approval,
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(pending)
    db.commit()
    emit_agent_event(
        "mutation_interrupted",
        action=approval["action"],
        run_id=run.id,
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        user_id=user.id,
    )
    return {
        "approval": approval,
        "interrupt_id": pending.id,
        "langgraph": graph_pause,
        "run_id": run.id,
        "status": "interrupted",
        "thread_id": thread.id,
    }
