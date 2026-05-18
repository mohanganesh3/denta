from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from denta_api.deps import tenant_scoped_user
from denta_api.models import User
from denta_api.schemas import PayrollPreviewResponse
from denta_api.services.gusto_preview import GustoPreviewService
from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/payroll", tags=["payroll"])


@router.get("/preview", response_model=PayrollPreviewResponse)
async def payroll_preview(
    user: Annotated[User, Depends(tenant_scoped_user)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> PayrollPreviewResponse:
    _ = user
    return await GustoPreviewService(settings).payroll_preview()
