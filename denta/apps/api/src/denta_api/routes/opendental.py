from __future__ import annotations

from datetime import UTC, date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from opendental_client import OpenDentalClient, OpenDentalError
from sqlalchemy import select
from sqlalchemy.orm import Session

from denta_api.database import get_db
from denta_api.deps import tenant_scoped_user
from denta_api.models import Tenant, User
from denta_api.schemas import OpenDentalAppointmentsResponse, OpenDentalWebhookRequest
from denta_api.services.od_cache import OpenDentalCacheService, OpenDentalConfigError
from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/practices", tags=["opendental"])


@router.get("/{practice_id}/appointments", response_model=OpenDentalAppointmentsResponse)
async def appointments(
    practice_id: str,
    request: Request,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    day: Annotated[date, Query(alias="date")],
) -> OpenDentalAppointmentsResponse:
    tenant = tenant_for_practice(db, user, practice_id)
    service = OpenDentalCacheService(db, settings)
    client = client_from_app_state(request)
    try:
        payload = await service.appointments_for_date(
            tenant_id=tenant.id,
            day=day,
            client=client,
        )
    except OpenDentalConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except OpenDentalError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc
    fetched_at = payload.fetched_at.astimezone(UTC).isoformat()
    return OpenDentalAppointmentsResponse(
        practice_id=tenant.id,
        date=day.isoformat(),
        fetched_at=fetched_at,
        connection_banner=payload.stale_banner,
        appointments=payload.appointments,
    )


@router.post("/{practice_id}/opendental/webhook")
def opendental_webhook(
    practice_id: str,
    body: OpenDentalWebhookRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, str]:
    tenant = tenant_for_practice(db, user, practice_id)
    service = OpenDentalCacheService(db, settings)
    try:
        service.record_webhook(
            tenant_id=tenant.id,
            watch_table=body.watch_table,
            payload=body.payload,
        )
    except OpenDentalConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    return {"status": "invalidated"}


def tenant_for_practice(db: Session, user: User, practice_id: str) -> Tenant:
    tenant = db.scalar(select(Tenant).where(Tenant.id == user.tenant_id))
    if tenant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="practice not found")
    allowed_ids = {tenant.id, tenant.slug, "current"}
    if practice_id not in allowed_ids:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="practice not found")
    return tenant


def client_from_app_state(request: Request) -> OpenDentalClient | None:
    factory = getattr(request.app.state, "opendental_client_factory", None)
    if factory is None:
        return None
    value = factory()
    if not isinstance(value, OpenDentalClient):
        raise TypeError("opendental_client_factory must return OpenDentalClient")
    return value
