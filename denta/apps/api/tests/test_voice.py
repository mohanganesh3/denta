from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from denta_api import create_app
from denta_api.models import Appointment, AuditLog, User, VoiceCall, VoiceTranscript
from denta_api.routes.voice import sarvam_auth_headers, stt_upstream_url, tts_config_message
from denta_api.settings import Settings
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker

from data.seed.dentalgen import seed_database


@dataclass
class VoiceContext:
    client: TestClient
    session_factory: sessionmaker[Session]
    token: str


def build_context(tmp_path: Path) -> VoiceContext:
    database_path = tmp_path / "goal11.db"
    database_url = f"sqlite:///{database_path}"
    seed_database(seed=42, database_url=database_url, dump_path=tmp_path / "goal11.jsonl")
    engine = create_engine(database_url, connect_args={"check_same_thread": False})
    session_factory = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    client = TestClient(create_app(session_factory=session_factory))
    login = client.post(
        "/api/auth/login",
        json={"email": "owner@north-park-dental.test", "password": "Denta-seed-42!"},
    )
    assert login.status_code == 200
    return VoiceContext(
        client=client,
        session_factory=session_factory,
        token=str(login.json()["access_token"]),
    )


def auth_header(context: VoiceContext) -> dict[str, str]:
    return {"Authorization": f"Bearer {context.token}"}


def appointment_count(context: VoiceContext) -> int:
    with context.session_factory() as db:
        user = db.scalar(select(User).where(User.email == "owner@north-park-dental.test"))
        assert user is not None
        return int(
            db.scalar(
                select(func.count(Appointment.id)).where(Appointment.tenant_id == user.tenant_id)
            )
            or 0
        )


def test_stt_upstream_uses_saaras_pcm_and_vad() -> None:
    settings = Settings(sarvam_api_key="sk_local_voice")
    url = stt_upstream_url(settings)
    assert url.startswith("wss://api.sarvam.ai/v1/stt/stream?")
    assert "model=saaras%3Av3" in url
    assert "mode=transcribe" in url
    assert "language_code=en-IN" in url
    assert "sample_rate=16000" in url
    assert "input_audio_codec=pcm_s16le" in url
    assert "vad_signals=true" in url


def test_tts_config_uses_bulbul_linear_pcm_settings() -> None:
    config = tts_config_message()
    assert config["type"] == "config"
    assert config["data"]["target_language_code"] == "en-IN"
    assert config["data"]["speaker"] == "sophia"
    assert config["data"]["min_buffer_size"] == 50
    assert config["data"]["max_chunk_length"] == 150
    assert config["data"]["output_audio_codec"] == "pcm"


def test_sarvam_auth_header_stays_server_side() -> None:
    headers = sarvam_auth_headers(Settings(sarvam_api_key="sk_local_voice"))
    assert headers == [("Authorization", "Bearer sk_local_voice")]
    assert sarvam_auth_headers(Settings(sarvam_api_key="")) == []


def test_outbound_voice_takeover_handback_and_hitl_booking(tmp_path: Path) -> None:
    context = build_context(tmp_path)
    before_count = appointment_count(context)
    start = context.client.post(
        "/api/voice/outbound/start",
        headers=auth_header(context),
        json={"target_date": "2026-06-12"},
    )
    assert start.status_code == 200
    start_body = start.json()
    assert start_body["status"] == "live"
    assert start_body["tool_trace"] == ["recall_score_batch", "call_start"]

    call_id = str(start_body["call_id"])
    takeover = context.client.post(
        f"/api/voice/outbound/{call_id}/takeover",
        headers=auth_header(context),
        json={"target_date": "2026-06-12"},
    )
    assert takeover.status_code == 200
    assert takeover.json()["status"] == "takeover"
    assert "call_takeover" in takeover.json()["tool_trace"]

    context_switch = context.client.post(
        f"/api/voice/outbound/{call_id}/context-switch",
        headers=auth_header(context),
        json={"target_date": "2026-06-12"},
    )
    assert context_switch.status_code == 200
    assert context_switch.json()["state"] == "date_objection"
    assert "schedule_book" not in context_switch.json()["tool_trace"]

    handback = context.client.post(
        f"/api/voice/outbound/{call_id}/handback",
        headers=auth_header(context),
        json={"target_date": "2026-06-12"},
    )
    assert handback.status_code == 200
    body = handback.json()
    assert body["status"] == "interrupted"
    assert body["approval"]["approval_card_type"] == "VoiceConfirm"
    assert body["approval"]["tool_trace"] == [
        "recall_score_batch",
        "call_start",
        "call_takeover",
        "call_transcript_get",
        "schedule_book",
    ]

    resume = context.client.post(
        f"/api/agent/interrupts/{body['interrupt_id']}/resume",
        headers=auth_header(context),
        json={"decision": "approved"},
    )
    assert resume.status_code == 200
    assert resume.json()["status"] == "approved"
    assert appointment_count(context) == before_count + 1

    with context.session_factory() as db:
        assert (
            db.scalar(
                select(func.count(VoiceTranscript.id)).where(VoiceTranscript.call_id == call_id)
            )
            or 0
        ) >= 6
        call = db.get(VoiceCall, call_id)
        assert call is not None
        assert call.status == "interrupted"
        assert db.scalar(
            select(func.count(AuditLog.id)).where(
                AuditLog.resource_id == call_id,
                AuditLog.action == "call_takeover",
            )
        ) == 1
