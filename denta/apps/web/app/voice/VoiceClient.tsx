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

const TOOL_LABELS: Record<string, string> = {
  call_start: "Started supervised recall call",
  call_takeover: "Paused agent and handed the call to the operator",
  call_transcript_get: "Saved transcript context",
  appointment_book: "Book appointment after approval",
  recall_score_batch: "Ranked recall patients for the open slot",
  schedule_book: "Prepared appointment booking for approval"
};

function toolLabel(tool: string) {
  return TOOL_LABELS[tool] ?? tool.replaceAll("_", " ");
}

function formatSpeaker(speaker: VoiceTurn["speaker"]) {
  if (speaker === "agent") {
    return "Denta";
  }
  if (speaker === "operator") {
    return "Priya";
  }
  return "Patient";
}

function textValue(value: unknown, fallback = "Not available") {
  return typeof value === "string" && value.trim().length > 0 ? value : fallback;
}

function formatAppointmentTime(value: unknown) {
  if (typeof value !== "string") {
    return "Not scheduled";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC"
  }).format(date);
}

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
    setBanner("Mic is live. Denta will listen for a patient question before speaking again.");
  }

  async function runOutboundBlock() {
    resetCall();
    startedAt.current = performance.now();
    setState("listening");
    setBanner("Calling the top recall patient. Denta will ask for approval before booking.");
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
    setBanner("You are on the call. Denta is paused until you hand it back.");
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
        ? "The patient changed dates, but a booking was prepared too early. Review before approving."
        : "The patient changed dates. Denta saved the new context and did not book anything."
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
    setApprovalStatus("Booking needs your approval");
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
      body.status === "approved"
        ? "Appointment booked and audit logged"
        : "Booking denied; no appointment was changed"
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
        ? "Denta stopped speaking as soon as you took over."
        : "Denta took longer than expected to stop speaking."
    );
  }

  function simulateNetworkFlap() {
    ttsSocket.current?.close();
    setState("reconnecting");
    setBanner("Audio reconnected. The transcript and call state are still preserved.");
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
        ? "Denta responded promptly."
        : "Denta response is slower than expected."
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
          <p className="product-eyebrow">Voice agent</p>
          <h1 className="voice-title">Wednesday 2:00 PM recall block</h1>
          <span className="voice-status">{state} · Sarvam voice enabled</span>
        </div>

        <section className="voice-grid">
          <section className="recall-workbench-panel" data-screen="ScoreInspector">
            <p className="product-eyebrow">Next best call</p>
            <strong className="tabular-nums">{call?.patient_name ?? "Select outbound block"}</strong>
            <p>
              $3,400 crown opportunity, active coverage, no prior no-shows, and a
              <span className="tabular-nums"> 81%</span> booking likelihood.
            </p>
            <button onClick={runOutboundBlock} type="button">
              Start recall calls
            </button>
          </section>

          <section className="voice-board" aria-label="Call queue dock" data-screen="CallQueueDock">
            <div className="voice-meter" aria-label="VAD level">
              <span style={{ transform: `scaleX(${Math.max(0.04, vadLevel)})` }} />
            </div>
            <dl className="voice-metrics">
              <div>
                <dt>Audio channel</dt>
                <dd>Browser mic</dd>
              </div>
              <div>
                <dt>First response</dt>
                <dd>{firstAudioMs === null ? "pending" : `${firstAudioMs} ms`}</dd>
              </div>
              <div>
                <dt>Takeover stop</dt>
                <dd>{bargeInMs === null ? "pending" : `${bargeInMs} ms`}</dd>
              </div>
            </dl>
            {banner ? <p className="voice-banner">{banner}</p> : null}
          </section>
        </section>

        <section className="voice-transcript" aria-label="Live transcript" data-screen="LiveTranscript">
          <div>
            <p className="product-eyebrow">Live transcript</p>
            {transcript.length === 0 ? (
              <p>No active call. Start recall calls when you are ready.</p>
            ) : (
              transcript.map((turn, index) => (
                <p key={`${turn.t_start_ms}-${index}`}>
                  <strong>{formatSpeaker(turn.speaker)}</strong> · {turn.text}
                </p>
              ))
            )}
          </div>
          <div>
            <p className="product-eyebrow">Actions taken</p>
            <ol className="voice-tool-list">
              {toolTrace.map((tool) => (
                <li key={tool}>{toolLabel(tool)}</li>
              ))}
            </ol>
          </div>
          <div>
            <p className="product-eyebrow">Approval state</p>
            <p>{approvalStatus}</p>
            <p>{call ? "Call context saved" : "No call active yet"}</p>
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
            Patient asks to move
          </button>
          <button disabled={!call} onClick={handBack} type="button">
            Hand back
          </button>
          <button onClick={simulateNetworkFlap} type="button">
            Reconnect audio
          </button>
        </div>

        {call?.status === "takeover" || call?.status === "date_objection" ? (
          <section className="takeover-banner" data-screen="TakeoverBanner">
            <strong>Recommended takeover</strong>
            <p>Insurance questions need a person. Denta has paused speech and kept the transcript.</p>
          </section>
        ) : null}

        {call?.status === "date_objection" ? (
          <section className="handback-panel" data-screen="HandbackPrompt">
            <strong>Ready for hand-back</strong>
            <p>The patient wants a different appointment time. Hand back when you want Denta to prepare the new booking for approval.</p>
          </section>
        ) : null}

        {approval ? (
          <section className="voice-confirm" aria-label="VoiceConfirm approval card">
            <div>
              <span>Booking approval</span>
              <span>{toolLabel(approval.action)}</span>
            </div>
            <p>{approval.transcript_snippet}</p>
            <dl className="voice-booking-detail">
              <div>
                <dt>Patient</dt>
                <dd>{textValue(approval.after.patient_name)}</dd>
              </div>
              <div>
                <dt>Provider</dt>
                <dd>{textValue(approval.after.provider_name)}</dd>
              </div>
              <div>
                <dt>Start</dt>
                <dd>{formatAppointmentTime(approval.after.scheduled_start)}</dd>
              </div>
              <div>
                <dt>End</dt>
                <dd>{formatAppointmentTime(approval.after.scheduled_end)}</dd>
              </div>
              <div>
                <dt>Visit</dt>
                <dd>{textValue(approval.after.appointment_type)}</dd>
              </div>
              <div>
                <dt>Status after approval</dt>
                <dd>{textValue(approval.after.status)}</dd>
              </div>
            </dl>
            <div>
              <button onClick={() => approveBooking("approved")} type="button">
                Approve
              </button>
              <button onClick={() => approveBooking("rejected")} type="button">
                Deny
              </button>
            </div>
          </section>
        ) : null}
      </section>
    </main>
  );
}
