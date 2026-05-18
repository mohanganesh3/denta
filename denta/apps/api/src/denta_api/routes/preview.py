from __future__ import annotations

from typing import Annotated, cast

from denta_agent import PreviewAgentResult, PreviewSourceSettings, build_practice_preview_async
from denta_agent.preview import PreviewFeature
from fastapi import APIRouter, Depends, HTTPException, status

from denta_api.deps import tenant_scoped_user
from denta_api.models import User
from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/preview", tags=["preview"])

ALLOWED_FEATURES: set[str] = {"inventory", "inbound_voice", "payroll"}


@router.get("/{feature}", response_model=PreviewAgentResult)
async def practice_preview(
    feature: str,
    user: Annotated[User, Depends(tenant_scoped_user)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> PreviewAgentResult:
    if feature not in ALLOWED_FEATURES:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="preview feature not found",
        )
    source_settings = PreviewSourceSettings(
        gusto_connected=bool(settings.gusto_company_uuid and settings.gusto_access_token),
        inbound_telephony_connected=False,
        qbo_connected=bool(
            settings.qbo_client_id
            and settings.qbo_client_secret
            and settings.qbo_refresh_token
            and settings.qbo_realm_id
        ),
        sarvam_voice_connected=bool(settings.sarvam_api_key),
    )
    return await build_practice_preview_async(
        feature=cast(PreviewFeature, feature),
        sarvam_api_key=settings.sarvam_api_key if settings.agent_live_sarvam else None,
        settings=source_settings,
        surface=surface_for_feature(feature),
    )


def surface_for_feature(feature: str) -> str:
    if feature == "inventory":
        return "InventoryHome"
    if feature == "inbound_voice":
        return "InboundQueue"
    return "PayrollPreview"
