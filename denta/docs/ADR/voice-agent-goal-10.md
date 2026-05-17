# ADR: Goal 10 Sarvam Voice Agent Boundary

## Status
Accepted

## Context
Goal 10 adds a browser voice agent. The mission requires Sarvam-only LLM, STT, and TTS production
paths, with the browser proxying through the FastAPI server so `SARVAM_API_KEY` never reaches a
client bundle.

## References
Retrieval date: 2026-05-17.

- Sarvam streaming STT guide:
  `https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/speech-to-text/streaming-api`.
  It documents Saaras v3 for streaming transcription, modes including `transcribe`, the `en-IN`
  language code, and connection parameters for sample rate, `pcm_s16le`, and VAD signals.
- Sarvam STT FAQ:
  `https://docs.sarvam.ai/api-reference-docs/speech-to-text/faq`. It says WebSocket streaming
  supports WAV and raw PCM, recommends at least 16 kHz audio, and shows the stream endpoint shape as
  `wss://api.sarvam.ai/v1/stt/stream`.
- Sarvam streaming TTS guide:
  `https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/text-to-speech/streaming-api/web-socket`.
  It documents Bulbul v3 WebSocket streaming, completion events, config/text/flush message types,
  and config fields such as speaker, language, buffer size, chunk length, and audio codec.
- Sarvam chat completions reference:
  `https://docs.sarvam.ai/api-reference-docs/chat/chat-completions`. It documents
  `/v1/chat/completions`, Bearer auth, `sarvam-30b` and `sarvam-105b`, streaming, and tool calls.

## Decision
Add FastAPI WebSocket proxies at `/api/voice/stt-proxy` and `/api/voice/tts-proxy`. The STT proxy
connects to Saaras v3 with `mode=transcribe`, `language_code=en-IN`, `sample_rate=16000`,
`input_audio_codec=pcm_s16le`, and VAD signals. The TTS proxy connects to Bulbul v3 and sends the
server-side config message before relaying browser text and flush messages. Both proxies add the
Sarvam Bearer header only on the server.

The browser voice page captures mic audio through an AudioWorklet, tracks a VAD level locally, sends
the transcript to the existing agent stream, and routes speech playback through the TTS proxy outside
the CI harness. The CI harness uses the same transcript and agent-stream path but measures local
playback timing so tests remain deterministic without a live Sarvam key.

## Consequences
The client bundle contains no Sarvam key. Production speech traffic leaves through FastAPI only, and
the UI has measurable first-audio, VAD, reconnect, and barge-in states that Goal 11 can include in
the stress harness.
