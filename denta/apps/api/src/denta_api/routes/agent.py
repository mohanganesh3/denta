from __future__ import annotations

import asyncio
import json
from typing import Annotated, Any

from denta_agent import run_readonly_agent
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from denta_api.database import get_agent_read_db, get_db
from denta_api.deps import tenant_scoped_user
from denta_api.models import AgentMessage, AgentRun, AgentThread, User, new_id, utc_now
from denta_api.schemas import AgentStreamRequest

router = APIRouter(prefix="/api/agent", tags=["agent"])


@router.post("/stream")
async def stream_agent(
    payload: AgentStreamRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    agent_db: Annotated[Session, Depends(get_agent_read_db)],
) -> StreamingResponse:
    result = execute_agent_run(db, agent_db=agent_db, user=user, payload=payload)

    async def events():
        for event in result["events"]:
            yield f"data: {json.dumps(serialize_event(event))}\n\n"
            await asyncio.sleep(0)

    return StreamingResponse(events(), media_type="text/event-stream")


def execute_agent_run(
    db: Session, *, agent_db: Session, user: User, payload: AgentStreamRequest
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
    result = run_readonly_agent(
        agent_db,
        question=payload.message,
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        user_id=user.id,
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
    return result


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


def serialize_event(event: Any) -> dict[str, Any]:
    return event.model_dump() if hasattr(event, "model_dump") else dict(event)
