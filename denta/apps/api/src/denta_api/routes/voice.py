from __future__ import annotations

import asyncio
import json
from collections.abc import Iterable
from typing import Annotated, Any
from urllib.parse import urlencode

import websockets
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect, status
from websockets.asyncio.client import connect

from denta_api.settings import Settings, get_settings

router = APIRouter(prefix="/api/voice", tags=["voice"])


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
