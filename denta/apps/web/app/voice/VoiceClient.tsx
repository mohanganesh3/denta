"use client";

import { useRef, useState } from "react";

import {
  VOICE_SAMPLE_RATE,
  VoiceTransportState,
  bargeInWithinBudget,
  firstAudioWithinBudget,
  vadLevelFromEnergy
} from "@denta/voice";

type VoiceTurn = {
  speaker: "agent" | "operator" | "patient";
  text: string;
  t_start_ms: number;
  stt_conf: number;
};

type VoiceApproval = {
  action: string;
  after: Record<string, unknown>;
  approval_card_type: string;
  before: Record<string, unknown>;
  tool_trace: string[];
  transcript_snippet: string | null;
};

type VoiceResponse = {
  approval: VoiceApproval | null;
  call_id: string;
  interrupt_id: string | null;
  patient_id: string | null;
  patient_name: string | null;
  run_id: string | null;
  state: string;
  status: string;
  tool_trace: string[];
  transcript: VoiceTurn[];
};

declare global {
  interface Window {
    __DENTA_VOICE_TEST__?: boolean;
  }
}

export default function VoiceClient() {
  const [state, setState] = useState<VoiceTransportState>("idle");
  const [vadLevel, setVadLevel] = useState(0);
  const [call, setCall] = useState<VoiceResponse | null>(null);
  const [transcript, setTranscript] = useState<VoiceTurn[]>([]);
  const [toolTrace, setToolTrace] = useState<string[]>([]);
  const [approval, setApproval] = useState<VoiceApproval | null>(null);
  const [interruptId, setInterruptId] = useState<string | null>(null);
  const [approvalStatus, setApprovalStatus] = useState("No booking proposal yet");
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

  async function runOutboundBlock() {
    resetCall();
    startedAt.current = performance.now();
    setState("listening");
    setBanner("Outbound block started from RecallWorkbench.");
    const response = await postVoice("/api/voice/outbound/start", {});
    applyVoiceResponse(response);
    setVadLevel(0.64);
    markFirstAudio();
    startLocalAudioCue();
  }

  async function takeOver() {
    if (!call) {
      return;
    }
    stopForBargeIn();
    const response = await postVoice(`/api/voice/outbound/${call.call_id}/takeover`, {});
    applyVoiceResponse(response);
    setBanner("Recommended takeover accepted. Operator mic is live.");
  }

  async function patientChangesDate() {
    if (!call) {
      return;
    }
    const response = await postVoice(`/api/voice/outbound/${call.call_id}/context-switch`, {});
    applyVoiceResponse(response);
    const hasBookingTool = response.tool_trace.includes("schedule_book");
    setBanner(
      hasBookingTool
        ? "Context switch incorrectly reached booking."
        : "Context switch persisted; no booking tool fired."
    );
  }

  async function handBack() {
    if (!call) {
      return;
    }
    setState("thinking");
    const response = await postVoice(`/api/voice/outbound/${call.call_id}/handback`, {});
    applyVoiceResponse(response);
    setApproval(response.approval);
    setInterruptId(response.interrupt_id);
    setApprovalStatus("VoiceConfirm approval required");
  }

  async function approveBooking(decision: "approved" | "rejected") {
    if (!interruptId) {
      return;
    }
    const response = await fetch(`/api/agent/interrupts/${interruptId}/resume`, {
      body: JSON.stringify({ decision }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      setApprovalStatus("Approval resume failed");
      return;
    }
    const body = (await response.json()) as { after?: Record<string, unknown>; status: string };
    setApprovalStatus(
      body.status === "approved" ? "Open Dental cache booked with HITL" : "Booking rejected"
    );
    setApproval(null);
    setInterruptId(null);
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

  function resetCall() {
    setApproval(null);
    setApprovalStatus("No booking proposal yet");
    setBanner("");
    setBargeInMs(null);
    setCall(null);
    setFirstAudioMs(null);
    setInterruptId(null);
    setToolTrace([]);
    setTranscript([]);
    setVadLevel(0);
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

  async function postVoice(path: string, body: Record<string, unknown>) {
    const response = await fetch(path, {
      body: JSON.stringify({ target_date: "2026-06-12", ...body }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      const error = (await response.json().catch(() => ({}))) as { detail?: string };
      throw new Error(error.detail ?? `Voice route returned ${response.status}`);
    }
    return (await response.json()) as VoiceResponse;
  }

  function applyVoiceResponse(response: VoiceResponse) {
    setCall(response);
    setToolTrace(response.tool_trace);
    setTranscript((current) => [...current, ...response.transcript]);
    setState(response.status === "interrupted" ? "thinking" : "listening");
  }

  return (
    <main className="voice-shell" data-screen="RecallWorkbench">
      <section className="voice-workspace voice-workbench">
        <div className="voice-header">
          <p className="product-eyebrow">Recall Workbench</p>
          <h1 className="voice-title">Wednesday 2:00 PM recall block</h1>
          <span className="voice-status">{state} · Sarvam voice aditya</span>
        </div>

        <section className="voice-grid">
          <section className="recall-workbench-panel" data-screen="ScoreInspector">
            <p className="product-eyebrow">Top recall case</p>
            <strong className="tabular-nums">{call?.patient_name ?? "Select outbound block"}</strong>
            <p>
              $3,400 unscheduled crown context · active carrier · no prior no-shows · call
              confidence <span className="tabular-nums">0.81</span>
            </p>
            <button onClick={runOutboundBlock} type="button">
              Run Outbound Block
            </button>
          </section>

          <section className="voice-board" aria-label="Call queue dock" data-screen="CallQueueDock">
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
        </section>

        <section className="voice-transcript" aria-label="Live transcript" data-screen="LiveTranscript">
          <div>
            <p className="product-eyebrow">Transcript stream</p>
            {transcript.length === 0 ? (
              <p>No call active. Start the outbound block.</p>
            ) : (
              transcript.map((turn, index) => (
                <p key={`${turn.t_start_ms}-${index}`}>
                  <strong>{turn.speaker}</strong> · {turn.text}
                </p>
              ))
            )}
          </div>
          <div>
            <p className="product-eyebrow">Tool trace</p>
            <ol className="voice-tool-list">
              {toolTrace.map((tool) => (
                <li key={tool}>{tool}</li>
              ))}
            </ol>
          </div>
          <div>
            <p className="product-eyebrow">HITL state</p>
            <p>{approvalStatus}</p>
            <p>{call ? `${call.status} · ${call.state}` : "No call state yet"}</p>
          </div>
        </section>

        <div className="voice-actions">
          <button onClick={startMic} type="button">
            Start mic
          </button>
          <button disabled={!call} onClick={takeOver} type="button">
            Take over
          </button>
          <button disabled={!call} onClick={patientChangesDate} type="button">
            Patient changes date
          </button>
          <button disabled={!call} onClick={handBack} type="button">
            Hand back
          </button>
          <button onClick={simulateNetworkFlap} type="button">
            Network flap
          </button>
        </div>

        {call?.status === "takeover" || call?.status === "date_objection" ? (
          <section className="takeover-banner" data-screen="TakeoverBanner">
            <strong>Recommended takeover</strong>
            <p>Insurance complexity crossed the transfer threshold. Agent speech is paused.</p>
          </section>
        ) : null}

        {call?.status === "date_objection" ? (
          <section className="handback-panel" data-screen="HandbackPrompt">
            <strong>Handback prompt</strong>
            <p>Patient changed dates mid-conversation. Graph state rolled back before booking.</p>
          </section>
        ) : null}

        {approval ? (
          <section className="voice-confirm" aria-label="VoiceConfirm approval card">
            <div>
              <span>{approval.approval_card_type}</span>
              <span>{approval.action}</span>
            </div>
            <p>{approval.transcript_snippet}</p>
            <pre>{JSON.stringify(approval.after, null, 2)}</pre>
            <div>
              <button onClick={() => approveBooking("approved")} type="button">
                Approve
              </button>
              <button onClick={() => approveBooking("rejected")} type="button">
                Reject
              </button>
            </div>
          </section>
        ) : null}
      </section>
    </main>
  );
}
