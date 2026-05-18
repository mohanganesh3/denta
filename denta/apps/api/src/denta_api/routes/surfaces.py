from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from opendental_client import OpenDentalClient, OpenDentalError
from sqlalchemy.orm import Session

from denta_api.database import get_db
from denta_api.deps import tenant_scoped_user
from denta_api.models import User
from denta_api.schemas import HuddleSurfaceResponse
from denta_api.services.od_cache import OpenDentalCacheService, OpenDentalConfigError
from denta_api.services.surfaces import HuddleSurfaceService
from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/surfaces", tags=["surfaces"])


@router.get("/huddle", response_model=HuddleSurfaceResponse)
async def huddle_surface(
    request: Request,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    day: Annotated[date | None, Query(alias="date")] = None,
) -> HuddleSurfaceResponse:
    surface_day = day or datetime.now(UTC).date()
    service = HuddleSurfaceService(
        OpenDentalCacheService(db, settings),
        client_factory=client_factory_from_app_state(request),
    )
    try:
        return await service.surface_for_date(tenant_id=user.tenant_id, day=surface_day)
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


def client_factory_from_app_state(request: Request) -> Callable[[], OpenDentalClient] | None:
    factory = getattr(request.app.state, "opendental_client_factory", None)
    if factory is None:
        return None

    def build_client() -> OpenDentalClient:
        value = factory()
        if not isinstance(value, OpenDentalClient):
            raise TypeError("opendental_client_factory must return OpenDentalClient")
        return value

    return build_client
