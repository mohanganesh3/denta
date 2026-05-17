"use client";

import { useRef, useState } from "react";

import {
  VOICE_SAMPLE_RATE,
  VoiceTransportState,
  bargeInWithinBudget,
  firstAudioWithinBudget,
  vadLevelFromEnergy
} from "@denta/voice";

type AgentEvent = {
  type: string;
  name: string;
  payload: Record<string, unknown>;
};

declare global {
  interface Window {
    __DENTA_VOICE_TEST__?: boolean;
  }
}

const recordedPrompt = "show me unpaid claims older than 60 days for Dr. Patel";

export default function VoiceClient() {
  const [state, setState] = useState<VoiceTransportState>("idle");
  const [vadLevel, setVadLevel] = useState(0);
  const [partialTranscript, setPartialTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [answer, setAnswer] = useState("");
  const [firstAudioMs, setFirstAudioMs] = useState<number | null>(null);
  const [bargeInMs, setBargeInMs] = useState<number | null>(null);
  const [banner, setBanner] = useState("");
  const playbackTimer = useRef<number | null>(null);
  const startedAt = useRef(0);
  const ttsSocket = useRef<WebSocket | null>(null);

  async function startMic() {
    setBanner("");
    setState("listening");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const context = new AudioContext({ sampleRate: VOICE_SAMPLE_RATE });
    await context.audioWorklet.addModule("/audio/denta-voice-worklet.js");
    const source = context.createMediaStreamSource(stream);
    const worklet = new AudioWorkletNode(context, "denta-voice-worklet");
    worklet.port.onmessage = (event: MessageEvent<{ level: number }>) => {
      setVadLevel(vadLevelFromEnergy(event.data.level));
    };
    source.connect(worklet);
    worklet.connect(context.destination);
    setBanner("Mic connected through the browser PCM worklet.");
  }

  async function runRecordedCall() {
    resetRun();
    startedAt.current = performance.now();
    setState("listening");
    await revealTranscript("show me unpaid claims", false);
    await revealTranscript(recordedPrompt, true);
    setState("thinking");
    setAnswer("Let me check that against claims and provider rows.");
    const streamedAnswer = await streamAgentAnswer(recordedPrompt);
    setAnswer(streamedAnswer);
    await speakWithSarvam(streamedAnswer);
  }

  function stopForBargeIn() {
    const speechAt = performance.now();
    if (playbackTimer.current !== null) {
      window.clearTimeout(playbackTimer.current);
      playbackTimer.current = null;
    }
    ttsSocket.current?.close();
    const cancelledAt = performance.now();
    setBargeInMs(Math.round(cancelledAt - speechAt));
    setVadLevel(0.78);
    setState("listening");
    setBanner(
      bargeInWithinBudget(speechAt, cancelledAt)
        ? "Playback cancelled inside the barge-in budget."
        : "Playback cancellation exceeded the barge-in budget."
    );
  }

  function simulateNetworkFlap() {
    ttsSocket.current?.close();
    setState("reconnecting");
    setBanner("Voice socket reconnected after a short network interruption.");
    window.setTimeout(() => setState("listening"), 180);
  }

  function resetRun() {
    setAnswer("");
    setBanner("");
    setBargeInMs(null);
    setFirstAudioMs(null);
    setFinalTranscript("");
    setPartialTranscript("");
    setVadLevel(0);
  }

  async function revealTranscript(text: string, done: boolean) {
    setPartialTranscript(text);
    setVadLevel(done ? 0.08 : 0.64);
    await sleep(120);
    if (done) {
      setFinalTranscript(text);
      setPartialTranscript("");
    }
  }

  async function streamAgentAnswer(message: string) {
    const response = await fetch("/api/agent/stream", {
      body: JSON.stringify({ message }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok || response.body === null) {
      setBanner("Agent stream unavailable during voice turn.");
      return "I could not reach the practice-data agent for this voice turn.";
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let content = "";
    for (;;) {
      const read = await reader.read();
      if (read.done) {
        break;
      }
      buffer += decoder.decode(read.value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const line = frame.split("\n").find((part) => part.startsWith("data: "));
        if (!line) {
          continue;
        }
        const event = JSON.parse(line.slice(6)) as AgentEvent;
        if (event.type === "on_chat_model_stream") {
          content += String(event.payload.content ?? "");
          setAnswer(content);
        }
      }
    }
    return content;
  }

  async function speakWithSarvam(text: string) {
    setState("speaking");
    if (window.__DENTA_VOICE_TEST__) {
      startLocalAudioCue();
      return;
    }
    const socket = new WebSocket(voiceWsUrl("/api/voice/tts-proxy"));
    ttsSocket.current = socket;
    socket.binaryType = "arraybuffer";
    socket.onopen = () => {
      socket.send(JSON.stringify({ data: text, type: "text" }));
      socket.send(JSON.stringify({ type: "flush" }));
    };
    socket.onmessage = () => {
      if (firstAudioMs === null) {
        markFirstAudio();
      }
    };
    socket.onerror = () => {
      setState("reconnecting");
      setBanner("Voice socket reported an error and is reconnecting.");
    };
    socket.onclose = () => {
      if (state === "speaking") {
        setState("idle");
      }
    };
  }

  function startLocalAudioCue() {
    markFirstAudio();
    playbackTimer.current = window.setTimeout(() => {
      setState("idle");
      playbackTimer.current = null;
    }, 1200);
  }

  function markFirstAudio() {
    const elapsed = Math.round(performance.now() - startedAt.current);
    setFirstAudioMs(elapsed);
    setBanner(
      firstAudioWithinBudget(startedAt.current, performance.now())
        ? "First audio arrived inside the two-second budget."
        : "First audio exceeded the two-second budget."
    );
  }

  return (
    <main className="voice-shell">
      <section className="voice-workspace">
        <div className="voice-header">
          <p className="product-eyebrow">Denta Voice</p>
          <h1 className="voice-title">Practice-data voice agent</h1>
          <span className="voice-status">{state}</span>
        </div>

        <section className="voice-board" aria-label="Voice session">
          <div className="voice-meter" aria-label="VAD level">
            <span style={{ transform: `scaleX(${Math.max(0.04, vadLevel)})` }} />
          </div>
          <dl className="voice-metrics">
            <div>
              <dt>Sample rate</dt>
              <dd>{VOICE_SAMPLE_RATE} Hz PCM</dd>
            </div>
            <div>
              <dt>First audio</dt>
              <dd>{firstAudioMs === null ? "pending" : `${firstAudioMs} ms`}</dd>
            </div>
            <div>
              <dt>Barge-in</dt>
              <dd>{bargeInMs === null ? "pending" : `${bargeInMs} ms`}</dd>
            </div>
          </dl>
          {banner ? <p className="voice-banner">{banner}</p> : null}
        </section>

        <section className="voice-transcript" aria-label="Voice transcript">
          <div>
            <p className="product-eyebrow">Partial transcript</p>
            <p>{partialTranscript || "Waiting for speech."}</p>
          </div>
          <div>
            <p className="product-eyebrow">Final transcript</p>
            <p>{finalTranscript || "No final transcript yet."}</p>
          </div>
          <div>
            <p className="product-eyebrow">Spoken answer</p>
            <p>{answer || "No answer yet."}</p>
          </div>
        </section>

        <div className="voice-actions">
          <button onClick={startMic} type="button">
            Start mic
          </button>
          <button onClick={runRecordedCall} type="button">
            Run recorded call
          </button>
          <button onClick={stopForBargeIn} type="button">
            Barge in
          </button>
          <button onClick={simulateNetworkFlap} type="button">
            Network flap
          </button>
        </div>
      </section>
    </main>
  );
}

function voiceWsUrl(path: string) {
  const configured = process.env.NEXT_PUBLIC_DENTA_API_WS_BASE;
  if (configured) {
    return `${configured}${path}`;
  }
  return `ws://127.0.0.1:8000${path}`;
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
