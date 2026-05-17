from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from denta_api.database import get_db
from denta_api.deps import current_role_names, tenant_scoped_user
from denta_api.models import Claim, User
from denta_api.rbac import role_allowed
from denta_api.schemas import MessageResponse

router = APIRouter(prefix="/api/claims", tags=["claims"])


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
