from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from denta_api.database import get_db
from denta_api.deps import current_role_names, tenant_scoped_user
from denta_api.models import AgentInterrupt, AgentRun, Claim, User, new_id, utc_now
from denta_api.rbac import role_allowed
from denta_api.routes.agent import enforce_action, interrupt_for_approval, resolve_thread
from denta_api.schemas import MessageResponse

router = APIRouter(prefix="/api/claims", tags=["claims"])


class ClaimBatchProposalRequest(BaseModel):
    action: str = Field(pattern="^(post|appeal)$")
    claim_ids: list[str] = Field(min_length=1, max_length=12)
    thread_id: str | None = None


@router.post("/{claim_id}/post", response_model=MessageResponse)
def post_claim(
    claim_id: str,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    roles = current_role_names(user)
    if not role_allowed(roles, "claims", "post"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="role denied")
    claim = db.scalar(select(Claim).where(Claim.id == claim_id, Claim.tenant_id == user.tenant_id))
    if claim is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="claim not found")
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="approval required through agent interrupt",
    )


@router.post("/batch/propose")
def propose_claim_batch(
    payload: ClaimBatchProposalRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, object]:
    if len(set(payload.claim_ids)) != len(payload.claim_ids):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="duplicate claims",
        )
    rows = (
        db.execute(
            select(Claim).where(
                Claim.id.in_(payload.claim_ids),
                Claim.tenant_id == user.tenant_id,
            )
        )
        .scalars()
        .all()
    )
    claims = {claim.id: claim for claim in rows}
    ordered = [claims[claim_id] for claim_id in payload.claim_ids if claim_id in claims]
    if len(ordered) != len(payload.claim_ids):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="claim not found")
    permission = "post" if payload.action == "post" else "appeal"
    next_status = "submitted" if payload.action == "post" else "appealed"
    tool_trace = ["claim_list", "claim_batch_action"]
    if payload.action == "appeal":
        tool_trace.insert(1, "claim_appeal_draft")
    approval = {
        "action": "claim_batch_post" if payload.action == "post" else "claim_batch_appeal",
        "after": {
            "claims": [claim_summary(claim, next_status) for claim in ordered],
            "status": next_status,
        },
        "before": {"claims": [claim_summary(claim, claim.status) for claim in ordered]},
        "claim_ids": payload.claim_ids,
        "diff": {
            "after": {"status": next_status},
            "before": {"claim_count": len(ordered)},
        },
        "idempotency_key": f"claims:{payload.action}:{','.join(payload.claim_ids)}",
        "permission": permission,
        "resource": "claims",
        "resource_id": ordered[0].id,
        "tool_trace": tool_trace,
    }
    enforce_action(user, approval)
    thread = resolve_thread(db, user=user, thread_id=payload.thread_id)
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
    return {
        "approval": approval,
        "interrupt_id": pending.id,
        "langgraph": graph_pause,
        "run_id": run.id,
        "status": "interrupted",
        "thread_id": thread.id,
    }


def claim_summary(claim: Claim, status_value: str) -> dict[str, object]:
    return {
        "claim_id": claim.id,
        "status": status_value,
        "submitted_at": claim.submitted_at.isoformat() if claim.submitted_at else None,
        "total_billed_cents": claim.total_billed_cents,
        "total_paid_cents": claim.total_paid_cents,
    }
