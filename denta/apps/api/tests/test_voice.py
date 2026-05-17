from __future__ import annotations

from denta_api.routes.voice import sarvam_auth_headers, stt_upstream_url, tts_config_message
from denta_api.settings import Settings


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
