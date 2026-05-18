from __future__ import annotations

import asyncio
import json
from collections.abc import Iterable
from datetime import date
from typing import Annotated, Any
from urllib.parse import urlencode

import websockets
from denta_agent import (
    VoiceAgentResult,
    hand_back_voice_call,
    record_voice_context_switch,
    record_voice_takeover,
    start_voice_call,
)
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from websockets.asyncio.client import connect

from denta_api.database import get_db
from denta_api.deps import tenant_scoped_user
from denta_api.models import (
    AgentInterrupt,
    AgentRun,
    AuditLog,
    User,
    VoiceCall,
    VoiceTranscript,
    new_id,
    utc_now,
)
from denta_api.observability import emit_agent_event
from denta_api.routes.agent import enforce_action, interrupt_for_approval, resolve_thread
from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/voice", tags=["voice"])


class VoiceStartRequest(BaseModel):
    target_date: date = date(2026, 6, 12)
    thread_id: str | None = None


class VoiceCallRequest(BaseModel):
    target_date: date = date(2026, 6, 12)


class VoiceCallResponse(BaseModel):
    call_id: str
    state: str
    status: str
    transcript: list[dict[str, Any]]
    tool_trace: list[str]
    patient_id: str | None = None
    patient_name: str | None = None
    approval: dict[str, Any] | None = None
    interrupt_id: str | None = None
    run_id: str | None = None


def sarvam_auth_headers(settings: Settings) -> list[tuple[str, str]]:
    if not settings.sarvam_api_key:
        return []
    return [("Authorization", f"Bearer {settings.sarvam_api_key}")]


def stt_upstream_url(settings: Settings) -> str:
    query = urlencode(
        {
            "flush_signal": "true",
            "high_vad_sensitivity": "true",
            "input_audio_codec": "pcm_s16le",
            "language_code": "en-IN",
            "mode": "transcribe",
            "model": "saaras:v3",
            "sample_rate": "16000",
            "vad_signals": "true",
        }
    )
    return f"{settings.sarvam_stt_ws_url}?{query}"


def tts_config_message() -> dict[str, Any]:
    return {
        "data": {
            "max_chunk_length": 150,
            "min_buffer_size": 50,
            "output_audio_codec": "pcm",
            "pace": 1.04,
            "speaker": "sophia",
            "target_language_code": "en-IN",
        },
        "type": "config",
    }


@router.post("/outbound/start")
def outbound_start(
    payload: VoiceStartRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> VoiceCallResponse:
    call_id = new_id()
    result = start_voice_call(
        db,
        call_id=call_id,
        sarvam_api_key=agent_sarvam_key(settings),
        target_date=payload.target_date,
        tenant_id=user.tenant_id,
        user_id=user.id,
    )
    call = VoiceCall(
        id=call_id,
        tenant_id=user.tenant_id,
        call_key=call_id,
        patient_id=result.patient_id,
        operator_user_id=user.id,
        status="live",
        current_state=result.model_dump(mode="json"),
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(call)
    db.flush()
    append_transcripts(db, user.tenant_id, call.id, result)
    db.commit()
    return voice_response(call, result)


@router.post("/outbound/{call_id}/takeover")
def outbound_takeover(
    call_id: str,
    payload: VoiceCallRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> VoiceCallResponse:
    call = tenant_voice_call(db, user, call_id)
    if call.patient_id is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="call has no patient")
    result = record_voice_takeover(
        db,
        call_id=call.id,
        patient_id=call.patient_id,
        sarvam_api_key=agent_sarvam_key(settings),
        target_date=payload.target_date,
        tenant_id=user.tenant_id,
        user_id=user.id,
    )
    update_call_state(call, result, status_value="takeover")
    append_transcripts(db, user.tenant_id, call.id, result)
    db.add(
        AuditLog(
            id=new_id(),
            tenant_id=user.tenant_id,
            actor_user_id=user.id,
            agent_run_id=None,
            action="call_takeover",
            external_request_id=call.id,
            external_response_id="takeover",
            resource_type="voice_call",
            resource_id=call.id,
            before={"status": "live"},
            after={"reason": "insurance_complexity", "status": "takeover"},
            hitl_token_hash=None,
            source_system="voice",
            status="approved",
            tool_call_id=f"call_takeover:{call.id}",
            created_at=utc_now(),
        )
    )
    db.commit()
    return voice_response(call, result)


@router.post("/outbound/{call_id}/context-switch")
def outbound_context_switch(
    call_id: str,
    payload: VoiceCallRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> VoiceCallResponse:
    call = tenant_voice_call(db, user, call_id)
    if call.patient_id is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="call has no patient")
    result = record_voice_context_switch(
        db,
        call_id=call.id,
        patient_id=call.patient_id,
        sarvam_api_key=agent_sarvam_key(settings),
        target_date=payload.target_date,
        tenant_id=user.tenant_id,
        user_id=user.id,
    )
    update_call_state(call, result, status_value="date_objection")
    append_transcripts(db, user.tenant_id, call.id, result)
    db.commit()
    return voice_response(call, result)


@router.post("/outbound/{call_id}/handback")
def outbound_handback(
    call_id: str,
    payload: VoiceStartRequest,
    user: Annotated[User, Depends(tenant_scoped_user)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> VoiceCallResponse:
    call = tenant_voice_call(db, user, call_id)
    if call.patient_id is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="call has no patient")
    thread = resolve_thread(db, user=user, thread_id=payload.thread_id)
    result = hand_back_voice_call(
        db,
        call_id=call.id,
        patient_id=call.patient_id,
        sarvam_api_key=agent_sarvam_key(settings),
        target_date=payload.target_date,
        tenant_id=user.tenant_id,
        user_id=user.id,
    )
    approval = voice_approval_payload(call, result)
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
        value=approval | {"langgraph": graph_pause},
        created_at=utc_now(),
        updated_at=utc_now(),
        deleted_at=None,
    )
    db.add(pending)
    call.status = "interrupted"
    update_call_state(
        call,
        result,
        extra={"interrupt_id": pending.id, "run_id": run.id},
        status_value="interrupted",
    )
    append_transcripts(db, user.tenant_id, call.id, result)
    db.commit()
    emit_agent_event(
        "mutation_interrupted",
        action=approval["action"],
        run_id=run.id,
        tenant_id=user.tenant_id,
        thread_id=thread.id,
        user_id=user.id,
    )
    return voice_response(call, result, approval=approval, interrupt_id=pending.id, run_id=run.id)


@router.websocket("/stt-proxy")
async def stt_proxy(
    websocket: WebSocket,
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    await proxy_sarvam_socket(
        websocket,
        upstream_url=stt_upstream_url(settings),
        initial_messages=(),
        settings=settings,
    )


@router.websocket("/tts-proxy")
async def tts_proxy(
    websocket: WebSocket,
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    await proxy_sarvam_socket(
        websocket,
        upstream_url=settings.sarvam_tts_ws_url,
        initial_messages=(json.dumps(tts_config_message()),),
        settings=settings,
    )


async def proxy_sarvam_socket(
    websocket: WebSocket,
    *,
    upstream_url: str,
    initial_messages: Iterable[str],
    settings: Settings,
) -> None:
    await websocket.accept()
    headers = sarvam_auth_headers(settings)
    if not headers:
        await websocket.send_json({"message": "Sarvam API key is not configured", "type": "error"})
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    async with connect(
        upstream_url,
        additional_headers=headers,
        max_size=None,
    ) as upstream:
        for message in initial_messages:
            await upstream.send(message)
        browser_task = asyncio.create_task(pipe_browser_to_sarvam(websocket, upstream))
        sarvam_task = asyncio.create_task(pipe_sarvam_to_browser(websocket, upstream))
        done, pending = await asyncio.wait(
            {browser_task, sarvam_task},
            return_when=asyncio.FIRST_COMPLETED,
        )
        for task in pending:
            task.cancel()
        for task in done:
            task.result()


async def pipe_browser_to_sarvam(websocket: WebSocket, upstream: Any) -> None:
    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                await upstream.close()
                return
            if bytes_payload := message.get("bytes"):
                await upstream.send(bytes_payload)
            elif text_payload := message.get("text"):
                await upstream.send(text_payload)
    except WebSocketDisconnect:
        await upstream.close()
    except websockets.ConnectionClosed:
        return


async def pipe_sarvam_to_browser(websocket: WebSocket, upstream: Any) -> None:
    try:
        async for message in upstream:
            if isinstance(message, bytes):
                await websocket.send_bytes(message)
            else:
                await websocket.send_text(message)
    except WebSocketDisconnect:
        await upstream.close()
    except websockets.ConnectionClosed:
        return


def agent_sarvam_key(settings: Settings) -> str | None:
    return settings.sarvam_api_key if settings.agent_live_sarvam else None


def tenant_voice_call(db: Session, user: User, call_id: str) -> VoiceCall:
    call = db.scalar(
        select(VoiceCall).where(
            VoiceCall.id == call_id,
            VoiceCall.tenant_id == user.tenant_id,
        )
    )
    if call is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="call not found")
    return call


def voice_approval_payload(call: VoiceCall, result: VoiceAgentResult) -> dict[str, Any]:
    if result.action != "appointment_book" or result.resource_id is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="no booking")
    return {
        "action": "appointment_book",
        "after": result.after,
        "approval_card_type": "VoiceConfirm",
        "before": result.before,
        "call_id": call.id,
        "diff": {"after": result.after, "before": result.before},
        "idempotency_key": result.idempotency_key,
        "permission": "book",
        "resource": "appointments",
        "resource_id": result.resource_id,
        "tool_trace": combined_trace(call, result),
        "transcript_snippet": result.transcript_snippet,
    }


def combined_trace(call: VoiceCall, result: VoiceAgentResult) -> list[str]:
    state = call.current_state if isinstance(call.current_state, dict) else {}
    existing = [str(item) for item in state.get("tool_trace", []) if isinstance(item, str)]
    merged: list[str] = []
    for item in [*existing, *result.tool_trace]:
        if item not in merged:
            merged.append(item)
    return merged


def update_call_state(
    call: VoiceCall,
    result: VoiceAgentResult,
    *,
    extra: dict[str, Any] | None = None,
    status_value: str,
) -> None:
    state = result.model_dump(mode="json")
    state["tool_trace"] = combined_trace(call, result)
    if extra:
        state.update(extra)
    call.current_state = state
    call.status = status_value
    call.updated_at = utc_now()


def append_transcripts(
    db: Session,
    tenant_id: str,
    call_id: str,
    result: VoiceAgentResult,
) -> None:
    start_idx = db.scalar(
        select(func.count(VoiceTranscript.id)).where(VoiceTranscript.call_id == call_id)
    )
    turn_idx = int(start_idx or 0)
    for turn in result.transcript:
        db.add(
            VoiceTranscript(
                id=new_id(),
                tenant_id=tenant_id,
                call_id=call_id,
                speaker=turn.speaker,
                text=turn.text,
                turn_idx=turn_idx,
                t_start_ms=turn.t_start_ms,
                stt_conf=turn.stt_conf,
                created_at=utc_now(),
            )
        )
        turn_idx += 1


def voice_response(
    call: VoiceCall,
    result: VoiceAgentResult,
    *,
    approval: dict[str, Any] | None = None,
    interrupt_id: str | None = None,
    run_id: str | None = None,
) -> VoiceCallResponse:
    state = call.current_state if isinstance(call.current_state, dict) else {}
    trace = [str(item) for item in state.get("tool_trace", result.tool_trace)]
    transcript = [turn.model_dump(mode="json") for turn in result.transcript]
    return VoiceCallResponse(
        approval=approval,
        call_id=call.id,
        interrupt_id=interrupt_id,
        patient_id=call.patient_id,
        patient_name=result.patient_name,
        run_id=run_id,
        state=str(state.get("state", result.state)),
        status=call.status,
        tool_trace=trace,
        transcript=transcript,
    )
