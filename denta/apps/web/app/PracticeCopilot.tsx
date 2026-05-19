"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@denta/ui";

import styles from "./PracticeCopilot.module.css";

type CopilotMode = "approval" | "claimBatchAppeal" | "claimBatchPost" | "read" | "scheduling";

type AgentEvent = {
  name: string;
  payload: Record<string, unknown>;
  type: string;
};

export type PracticeCitation = {
  label: string;
  pk: string;
  table: string;
};

type ApprovalPayload = {
  action: string;
  after: Record<string, unknown>;
  before: Record<string, unknown>;
  diff?: Record<string, unknown>;
  resource: string;
  resource_id: string;
  tool_trace?: unknown[];
};

type ApprovalState = {
  approval: ApprovalPayload;
  interrupt_id: string;
  run_id: string;
  status: string;
  thread_id?: string;
};

type CopilotCommand = {
  label: string;
  message: string;
  mode: CopilotMode;
};

type CopilotCommandEvent = {
  claimIds?: string[];
  message: string;
  mode: CopilotMode;
  resourceId?: string | null;
};

type ProactiveMessage = {
  body: string;
  command?: CopilotCommandEvent;
  cta?: string;
  id: string;
  title: string;
};

type VoiceWorkletMessage = {
  level?: number;
  pcm?: ArrayBuffer;
};

declare global {
  interface WindowEventMap {
    "denta-copilot-command": CustomEvent<CopilotCommandEvent>;
  }
}

const THREAD_STORAGE_KEY = "denta-copilot-thread";

const pageSuggestions: Record<string, string> = {
  "/claims": "I can see the claims queue. Ask about unpaid aging, then select a claim for HITL posting.",
  "/dashboard": "Production gap, open claims, and schedule gaps are in context for this page.",
  "/inventory": "Inventory wiring is in our pipeline. I can show QuickBooks vendor spend patterns without claiming live counts.",
  "/patients": "Patient rows are in context. Ask for history, recall status, or insurance details.",
  "/payroll": "Payroll posting needs production Gusto approval. I can explain the dental-aware preview.",
  "/recall": "Recall patients can be scored before outbound calls or scheduling proposals.",
  "/reports": "Daysheet and month-close work can be prepared, then held for approval.",
  "/schedule": "Schedule gaps are in context. Ask me to find recall patients for a slot.",
  "/settings": "Integration status, users, roles, and agent preferences are in context.",
  "/voice": "Voice workflows can run simulated outbound calls and preserve transcript state."
};

export function sendCopilotCommand(command: CopilotCommandEvent) {
  window.dispatchEvent(new CustomEvent("denta-copilot-command", { detail: command }));
}

export function PracticeCopilot({
  context,
  currentPath,
  onCitationSelect,
  selectedResourceId,
  selectedResourceLabel
}: {
  context: string;
  currentPath: string;
  onCitationSelect?: (citation: PracticeCitation) => void;
  selectedResourceId?: string | null;
  selectedResourceLabel?: string | null;
}) {
  type HistoryMessage = { role: "user" | "assistant"; content: string };
  const [input, setInput] = useState(defaultPrompt(currentPath));
  const [answer, setAnswer] = useState("");
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [approval, setApproval] = useState<ApprovalState | null>(null);
  const [approvalResult, setApprovalResult] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editNote, setEditNote] = useState("");
  const [selectedCitation, setSelectedCitation] = useState<PracticeCitation | null>(null);
  const [status, setStatus] = useState("Agent idle");
  const [threadId, setThreadId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryMessage[]>([]);
  const [voiceStatus, setVoiceStatus] = useState("Voice ready");
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [proactiveMessages, setProactiveMessages] = useState<ProactiveMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const proactiveKey = useRef<string>("");
  const sttSocket = useRef<WebSocket | null>(null);
  const ttsSocket = useRef<WebSocket | null>(null);
  const voiceContext = useRef<AudioContext | null>(null);
  const voiceSource = useRef<MediaStreamAudioSourceNode | null>(null);
  const voiceStream = useRef<MediaStream | null>(null);
  const voiceWorklet = useRef<AudioWorkletNode | null>(null);
  const voiceFinalized = useRef(false);
  const voiceStopTimer = useRef<number | null>(null);
  const ttsStopTimer = useRef<number | null>(null);

  useEffect(() => {
    const storedThread = window.localStorage.getItem(THREAD_STORAGE_KEY);
    setThreadId(storedThread);
    if (storedThread) {
      fetch(`/api/agent/threads/${storedThread}/messages`, {
        headers: { "content-type": "application/json" },
      })
        .then((res) => (res.ok ? res.json() : []))
        .then((msgs: { role: string; content: string }[]) => {
          const loaded: HistoryMessage[] = msgs.map((m) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          }));
          setHistory(loaded);
          const lastAssistant = [...loaded].reverse().find((m) => m.role === "assistant");
          if (lastAssistant) setAnswer(lastAssistant.content);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    return () => {
      stopVoiceInput();
      stopVoicePlayback();
    };
  }, []);

  useEffect(() => {
    function onCommand(event: CustomEvent<CopilotCommandEvent>) {
      setInput(event.detail.message);
      void runCommand(
        event.detail.message,
        event.detail.mode,
        event.detail.resourceId,
        event.detail.claimIds
      );
    }
    window.addEventListener("denta-copilot-command", onCommand);
    return () => window.removeEventListener("denta-copilot-command", onCommand);
  }, [threadId]);

  useEffect(() => {
    const key = `${currentPath}:${threadId ?? "new"}`;
    if (proactiveKey.current === key) {
      return;
    }
    proactiveKey.current = key;
    let ignore = false;
    async function loadProactiveMessages() {
      const response = await fetch(`/api/agent/proactive?currentPath=${encodeURIComponent(currentPath)}`, {
        cache: "no-store"
      });
      if (!response.ok) {
        return;
      }
      const body = (await response.json()) as { messages?: ProactiveMessage[] };
      if (!ignore) {
        setProactiveMessages(body.messages ?? []);
      }
    }
    void loadProactiveMessages();
    return () => {
      ignore = true;
    };
  }, [currentPath, threadId]);

  const commands = useMemo(
    () => contextualCommands(currentPath, selectedResourceId, selectedResourceLabel),
    [currentPath, selectedResourceId, selectedResourceLabel]
  );
  const toolEvents = events.filter(
    (event) => event.type === "on_tool_start" || event.type === "on_tool_end"
  );
  const citations = useMemo(() => citationsFromEvents(events), [events]);
  const supervisorPlan = events.find((event) => event.name === "router");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isStreaming) return;
    const command = commands.find((item) => item.label === input.trim());
    const typedSlash = input.trim() === "/schedule fill-gaps";
    const inferredMode = inferMode(command?.message ?? input);
    const msg = command?.message ?? input;
    setInput("");
    await runCommand(
      msg,
      command?.mode ?? (typedSlash ? "scheduling" : inferredMode)
    );
  }

  async function runCommand(
    message: string,
    mode: CopilotMode,
    resourceIdOverride?: string | null,
    claimIds?: string[]
  ) {
    if (!message.trim()) {
      return;
    }
    if (mode === "approval") {
      await startApproval(message);
      return;
    }
    if (mode === "scheduling") {
      await startSchedulingProposal(resourceIdOverride);
      return;
    }
    if (mode === "claimBatchPost" || mode === "claimBatchAppeal") {
      const selectedClaimIds =
        claimIds && claimIds.length > 0
          ? claimIds
          : await loadClaimIds(mode === "claimBatchPost" ? "ready" : "denied");
      await startClaimBatch(mode === "claimBatchPost" ? "post" : "appeal", selectedClaimIds);
      return;
    }
    await streamAnswer(message);
  }

  async function streamAnswer(message: string): Promise<string> {
    setIsStreaming(true);
    setHistory((prev) => [...prev, { role: "user", content: message }]);
    resetResponseState();
    setStatus("Streaming grounded answer");
    const response = await fetch("/api/agent/stream", {
      body: JSON.stringify({ message, thread_id: threadId, current_page: window.location.pathname }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok || response.body === null) {
      setStatus("Agent stream unavailable");
      setIsStreaming(false);
      return "";
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalAnswer = "";
    for (;;) {
      const read = await reader.read();
      if (read.done) {
        break;
      }
      buffer += decoder.decode(read.value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const parsed = parseEventFrame(frame);
        if (parsed) {
          handleAgentEvent(parsed);
          if (parsed.type === "on_chat_model_stream") {
            finalAnswer += stringValue(parsed.payload.content);
          }
        }
      }
    }
    setStatus("Complete");
    setIsStreaming(false);
    if (finalAnswer) {
      setHistory((prev) => [...prev, { role: "assistant", content: finalAnswer }]);
    }
    return finalAnswer;
  }

  async function startApproval(message: string) {
    setApproval(null);
    setApprovalResult("");
    setEditOpen(false);
    setEditNote("");
    setStatus("Creating HITL interrupt");
    const response = await fetch("/api/agent/actions/start", {
      body: JSON.stringify({ message, thread_id: threadId }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { detail?: string };
      setStatus(body.detail ?? "Approval could not be created");
      return;
    }
    const body = (await response.json()) as ApprovalState;
    setApproval(body);
    storeThread(body.thread_id ?? threadId);
    setAnswer("This write is paused. Review the before and after state before resuming.");
    setStatus("Waiting for approval");
  }

  async function startSchedulingProposal(resourceIdOverride?: string | null) {
    setApproval(null);
    setApprovalResult("");
    setEditOpen(false);
    setEditNote("");
    setStatus("Running SchedulingAgent tools");
    const response = await fetch("/api/scheduling/propose", {
      body: JSON.stringify({
        recall_id: currentPath === "/recall" ? resourceIdOverride ?? selectedResourceId : null,
        target_date: "2026-05-15",
        thread_id: threadId
      }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { detail?: string };
      setStatus(body.detail ?? "Scheduling proposal could not be created");
      return;
    }
    const body = (await response.json()) as ApprovalState;
    setApproval(body);
    storeThread(body.thread_id ?? threadId);
    const trace = body.approval.tool_trace;
    if (Array.isArray(trace)) {
      setEvents(
        trace.map((name) => ({
          name: String(name),
          payload: { source: "SchedulingAgent" },
          type: "on_tool_end"
        }))
      );
    }
    setAnswer("SchedulingAgent found a slot and recall patient. Booking is paused for approval.");
    setStatus("Waiting for approval");
  }

  async function startClaimBatch(action: "appeal" | "post", claimIds: string[]) {
    if (claimIds.length === 0) {
      setStatus("Select at least one claim first");
      return;
    }
    setApproval(null);
    setApprovalResult("");
    setEditOpen(false);
    setEditNote("");
    setStatus(action === "post" ? "Creating claims post interrupt" : "Drafting appeal interrupt");
    const response = await fetch("/api/claims/batch/propose", {
      body: JSON.stringify({ action, claim_ids: claimIds, thread_id: threadId }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { detail?: string };
      setStatus(body.detail ?? "Claims proposal could not be created");
      return;
    }
    const body = (await response.json()) as ApprovalState;
    setApproval(body);
    storeThread(body.thread_id ?? threadId);
    const trace = body.approval.tool_trace;
    if (Array.isArray(trace)) {
      setEvents(
        trace.map((name) => ({
          name: String(name),
          payload: { source: "ClaimsAgent", total_claims: claimIds.length },
          type: "on_tool_end"
        }))
      );
    }
    setAnswer(
      action === "post"
        ? `${claimIds.length} claims are ready to post. The batch is paused for approval.`
        : `${claimIds.length} appeal drafts are ready. The batch is paused for approval.`
    );
    setStatus("Waiting for approval");
  }

  async function resumeApproval(decision: "approved" | "rejected") {
    if (!approval) {
      return;
    }
    setStatus(decision === "approved" ? "Applying approved change" : "Rejecting change");
    const response = await fetch(`/api/agent/interrupts/${approval.interrupt_id}/resume`, {
      body: JSON.stringify({ decision }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { detail?: string };
      setApprovalResult(body.detail ?? "Resume denied");
      setStatus("Resume denied");
      return;
    }
    const body = (await response.json()) as { status: string };
    setApprovalResult(body.status);
    setStatus(body.status === "approved" ? "Approved and audit logged" : "Rejected with no mutation");
    window.dispatchEvent(
      new CustomEvent("denta-copilot-mutated", {
        detail: {
          resource: approval.approval.resource,
          resource_id: approval.approval.resource_id,
          status: body.status
        }
      })
    );
  }

  async function startVoiceMode() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceStatus("Browser microphone access is unavailable");
      return;
    }
    if (sttSocket.current) {
      stopVoiceInput();
      setVoiceStatus("Voice stopped");
      return;
    }
    stopVoicePlayback();
    setVoiceTranscript("");
    setVoiceStatus("Opening Sarvam Saaras");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStream.current = stream;
      const context = new AudioContext({ sampleRate: 16000 });
      voiceContext.current = context;
      await context.audioWorklet.addModule("/audio/denta-voice-worklet.js");
      const source = context.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(context, "denta-voice-worklet");
      voiceSource.current = source;
      voiceWorklet.current = worklet;

      const socket = new WebSocket(voiceWsUrl("stt-proxy"));
      sttSocket.current = socket;
      voiceFinalized.current = false;
      socket.onopen = () => {
        setVoiceStatus("Listening with Sarvam Saaras");
      };
      socket.onmessage = (event: MessageEvent) => {
        const transcript = transcriptFromSarvamEvent(event.data);
        const signal = sarvamEventType(event.data);
        if (signal === "speech_start") {
          setVoiceStatus("Speech detected");
        }
        if (signal === "speech_end") {
          setVoiceStatus("Processing speech through Sarvam Saaras");
        }
        if (transcript) {
          void finishVoiceTurn(transcript);
        }
        const error = sarvamErrorMessage(event.data);
        if (error) {
          setVoiceStatus(error);
        }
      };
      socket.onerror = () => {
        setVoiceStatus("Sarvam voice stream could not connect");
      };
      socket.onclose = () => {
        sttSocket.current = null;
        if (!voiceFinalized.current) {
          stopVoiceInput(false);
          setVoiceStatus("Voice stream closed before a transcript");
        }
      };
      worklet.port.onmessage = (event: MessageEvent<VoiceWorkletMessage>) => {
        const pcm = event.data.pcm;
        if (!pcm || socket.readyState !== WebSocket.OPEN) {
          return;
        }
        socket.send(
          JSON.stringify({
            audio: arrayBufferToBase64(pcm),
            encoding: "pcm_s16le",
            sample_rate: 16000
          })
        );
      };
      source.connect(worklet);
      worklet.connect(context.destination);
      voiceStopTimer.current = window.setTimeout(() => {
        stopVoiceHardware();
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "flush" }));
          setVoiceStatus("Processing speech through Sarvam Saaras");
        }
      }, 5200);
    } catch (error) {
      stopVoiceInput();
      setVoiceStatus(error instanceof Error ? error.message : "Mic permission was not granted");
    }
  }

  async function finishVoiceTurn(transcript: string) {
    if (voiceFinalized.current) {
      return;
    }
    voiceFinalized.current = true;
    setVoiceTranscript(transcript);
    setInput(transcript);
    stopVoiceInput();
    setVoiceStatus(`Heard: ${transcript}`);
    const spokenAnswer = await streamAnswer(transcript);
    if (spokenAnswer.trim().length === 0) {
      setVoiceStatus("Answer is shown above");
      return;
    }
    await speakWithSarvam(spokenAnswer);
  }

  async function speakWithSarvam(text: string) {
    setVoiceStatus("Speaking with Sarvam Bulbul");
    const socket = new WebSocket(voiceWsUrl("tts-proxy"));
    ttsSocket.current = socket;
    let audioChunks = 0;
    socket.onopen = () => {
      socket.send(JSON.stringify({ data: { text }, type: "text" }));
      socket.send(JSON.stringify({ type: "flush" }));
    };
    socket.onmessage = (event: MessageEvent) => {
      const audio = audioBase64FromSarvamEvent(event.data);
      if (audio) {
        audioChunks += 1;
        void playAudioChunk(audio);
        setVoiceStatus("Playing Sarvam Bulbul response");
        return;
      }
      if (sarvamEventType(event.data) === "final") {
        socket.close();
      }
      const error = sarvamErrorMessage(event.data);
      if (error) {
        setVoiceStatus(error);
      }
    };
    socket.onerror = () => {
      setVoiceStatus("Sarvam TTS stream could not connect; text answer is shown above");
    };
    socket.onclose = () => {
      ttsSocket.current = null;
      setVoiceStatus(audioChunks > 0 ? "Voice answer complete" : "Answer is shown above");
    };
    ttsStopTimer.current = window.setTimeout(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    }, 12000);
  }

  function stopVoiceInput(closeSocket = true) {
    if (voiceStopTimer.current !== null) {
      window.clearTimeout(voiceStopTimer.current);
      voiceStopTimer.current = null;
    }
    stopVoiceHardware();
    if (closeSocket) {
      sttSocket.current?.close();
      sttSocket.current = null;
    }
  }

  function stopVoiceHardware() {
    voiceWorklet.current?.disconnect();
    voiceSource.current?.disconnect();
    voiceStream.current?.getTracks().forEach((track) => track.stop());
    void voiceContext.current?.close().catch(() => undefined);
    voiceWorklet.current = null;
    voiceSource.current = null;
    voiceStream.current = null;
    voiceContext.current = null;
  }

  function stopVoicePlayback() {
    if (ttsStopTimer.current !== null) {
      window.clearTimeout(ttsStopTimer.current);
      ttsStopTimer.current = null;
    }
    ttsSocket.current?.close();
    ttsSocket.current = null;
  }

  function handleAgentEvent(event: AgentEvent) {
    if (event.type === "thread") {
      const nextThreadId = stringValue(event.payload.thread_id);
      storeThread(nextThreadId);
      return;
    }
    setEvents((current) => [...current, event]);
    if (event.type === "on_chat_model_stream") {
      setAnswer((current) => current + stringValue(event.payload.content));
    }
  }

  function selectCitation(citation: PracticeCitation) {
    setSelectedCitation(citation);
    onCitationSelect?.(citation);
    const sourceRow = document.querySelector(`[data-source-row="${citation.table}:${citation.pk}"]`);
    sourceRow?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function storeThread(nextThreadId: string | null) {
    if (!nextThreadId) {
      return;
    }
    setThreadId(nextThreadId);
    window.localStorage.setItem(THREAD_STORAGE_KEY, nextThreadId);
  }

  function resetResponseState() {
    setAnswer("");
    setApproval(null);
    setApprovalResult("");
    setEditOpen(false);
    setEditNote("");
    setEvents([]);
    setExpandedTools({});
    setSelectedCitation(null);
  }

  return (
    <>
      <header className={styles.header}>
        <strong>Denta AI</strong>
        <p>{context}</p>
        <span className={styles.status}>{status}</span>
      </header>
      <div className={styles.body}>
        {proactiveMessages.length > 0 ? (
          <section className={styles.proactiveStack} aria-label="Proactive agent messages">
            {proactiveMessages.map((message) => (
              <article className={styles.proactiveCard} key={message.id}>
                <strong>{message.title}</strong>
                <p className={styles.meta}>{message.body}</p>
                {message.command && message.cta ? (
                  <button
                    className={styles.command}
                    onClick={() => {
                      setInput(message.command?.message ?? "");
                      if (message.command) {
                        void runCommand(
                          message.command.message,
                          message.command.mode,
                          message.command.resourceId,
                          message.command.claimIds
                        );
                      }
                    }}
                    type="button"
                  >
                    {message.cta}
                  </button>
                ) : null}
              </article>
            ))}
          </section>
        ) : null}

        <section className={styles.contextCard}>
          <strong>Page context</strong>
          <p className={styles.meta}>{pageSuggestions[currentPath] ?? "Ask a practice-data question."}</p>
          <div className={styles.commandList}>
            {commands.map((command) => (
              <button
                className={styles.command}
                key={command.label}
                onClick={() => {
                  setInput(command.message);
                  void runCommand(command.message, command.mode);
                }}
                type="button"
              >
                {command.label}
              </button>
            ))}
          </div>
        </section>

        {history.length > 0 ? (
          <section className={styles.contextCard} aria-label="Conversation history">
            {history.slice(0, -1).map((msg, i) => (
              <p key={i} className={styles.meta} style={{ fontWeight: msg.role === "user" ? 600 : 400 }}>
                {msg.role === "user" ? "You: " : "Denta: "}
                {msg.content}
              </p>
            ))}
          </section>
        ) : null}

        {supervisorPlan && answer ? (
          <section className={styles.contextCard} aria-label="Supervisor plan">
            <strong>Plan</strong>
            <p className={styles.meta}>{friendlyPlan(supervisorPlan.payload)}</p>
          </section>
        ) : null}

        {answer ? (
          <section className={styles.answer} aria-label="Copilot answer">
            <strong>Answer</strong>
            <p>{answer}</p>
          </section>
        ) : null}

        {toolEvents.length > 0 ? (
          <section aria-label="Tool calls" className={styles.contextCard}>
            <strong>Tool calls</strong>
            {toolEvents.map((event, index) => {
              const key = `${event.type}-${event.name}-${index}`;
              const isExpanded = expandedTools[key] ?? index === toolEvents.length - 1;
              return (
                <article className={styles.toolCard} key={key}>
                  <div className={styles.toolHeader}>
                    <span>{event.name}</span>
                    <span className={styles.badge} data-state={event.type === "on_tool_end" ? "complete" : "running"}>
                      {event.type === "on_tool_end" ? "complete" : "running"}
                    </span>
                    <button
                      className={styles.expandButton}
                      onClick={() =>
                        setExpandedTools((current) => ({
                          ...current,
                          [key]: !isExpanded
                        }))
                      }
                      type="button"
                    >
                      {isExpanded ? "Collapse result" : "Expand result"}
                    </button>
                  </div>
                  {isExpanded ? <pre>{jsonPreview(event.payload)}</pre> : null}
                </article>
              );
            })}
          </section>
        ) : null}

        {citations.length > 0 ? (
          <section className={styles.citationBox} aria-label="Citations">
            <strong>Citations</strong>
            <div className={styles.citationList}>
              {citations.map((citation) => (
                <button
                  className={styles.citation}
                  key={`${citation.table}-${citation.pk}`}
                  onClick={() => selectCitation(citation)}
                  type="button"
                >
                  {citation.table}:{citation.label}
                </button>
              ))}
            </div>
            {selectedCitation ? (
              <pre aria-label="Source row">Source row{"\n"}{jsonPreview(selectedCitation)}</pre>
            ) : null}
          </section>
        ) : null}

        {approval ? (
          <section aria-label="HITL approval card" className={styles.approval}>
            <strong>{approval.approval.action}</strong>
            <span className={styles.badge} data-state={approval.status}>
              {approval.status}
            </span>
            <div className={styles.diff}>
              <span>
                Before
                <pre>{jsonPreview(approval.approval.before)}</pre>
              </span>
              <span>
                After
                <pre>{jsonPreview(approval.approval.after)}</pre>
              </span>
            </div>
            {editOpen ? (
              <label className={styles.meta}>
                Review note
                <textarea
                  className={styles.editor}
                  onChange={(event) => setEditNote(event.currentTarget.value)}
                  value={editNote}
                />
              </label>
            ) : null}
            <div className={styles.approvalActions}>
              <Button disabled={Boolean(approvalResult)} onClick={() => void resumeApproval("approved")} size="sm">
                Approve
              </Button>
              <Button
                disabled={Boolean(approvalResult)}
                intent="secondary"
                onClick={() => setEditOpen((current) => !current)}
                size="sm"
              >
                Edit
              </Button>
              <Button
                disabled={Boolean(approvalResult)}
                intent="secondary"
                onClick={() => void resumeApproval("rejected")}
                size="sm"
              >
                Deny
              </Button>
            </div>
            {approvalResult ? (
              <span className={styles.badge} data-state={approvalResult}>
                {approvalResult}
              </span>
            ) : null}
          </section>
        ) : null}
      </div>
      <footer className={styles.footer}>
        <button aria-label="Start voice mode" className={styles.voiceButton} onClick={() => void startVoiceMode()} type="button">
          Mic
        </button>
        <p className={styles.voiceStatus}>{voiceStatus}</p>
        {voiceTranscript ? <p className={styles.voiceStatus}>Transcript: {voiceTranscript}</p> : null}
        <form onSubmit={submit}>
          <label className={styles.meta} htmlFor="practice-copilot-input">
            Ask about your practice
          </label>
          <textarea
            className={styles.textarea}
            id="practice-copilot-input"
            onChange={(event) => setInput(event.currentTarget.value)}
            suppressHydrationWarning
            value={input}
          />
          <div className={styles.footerActions}>
            <Button size="sm" type="submit">
              Send
            </Button>
          </div>
        </form>
      </footer>
    </>
  );
}

function inferMode(message: string): CopilotMode {
  const lower = message.toLowerCase();
  if (lower.includes("post all ready") || lower.includes("submit all ready")) {
    return "claimBatchPost";
  }
  if (lower.includes("appeal") && lower.includes("denied")) {
    return "claimBatchAppeal";
  }
  if (
    (lower.includes("post") || lower.includes("submit") || lower.includes("file")) &&
    lower.includes("claim")
  ) {
    return "approval";
  }
  if (lower.includes("cancel") || lower.includes("reschedule") || lower.includes("move appointment")) {
    return "approval";
  }
  if (lower.includes("fill") && (lower.includes("gap") || lower.includes("slot"))) {
    return "scheduling";
  }
  if (lower.includes("schedule") && lower.includes("patient")) {
    return "scheduling";
  }
  if (lower.includes("post to quickbooks") || lower.includes("month close")) {
    return "approval";
  }
  return "read";
}

async function loadClaimIds(status: "denied" | "ready"): Promise<string[]> {
  const response = await fetch(`/api/workbench/claims?status=${status}`, { cache: "no-store" });
  if (!response.ok) {
    return [];
  }
  const body = (await response.json()) as { claims?: Array<{ id?: string }> };
  return (body.claims ?? []).map((claim) => claim.id).filter((id): id is string => Boolean(id)).slice(0, 8);
}

function contextualCommands(
  currentPath: string,
  selectedResourceId?: string | null,
  selectedResourceLabel?: string | null
): CopilotCommand[] {
  const commands: CopilotCommand[] = [
    {
      label: "Show unpaid claims 60d+",
      message: "show me unpaid claims older than 60 days",
      mode: "read"
    }
  ];
  if (currentPath === "/dashboard") {
    commands.push({
      label: "Explain collection rate",
      message: "why is collection rate down?",
      mode: "read"
    });
  }
  if (currentPath === "/schedule") {
    commands.push({
      label: "Find fill candidates",
      message: "find recall patients who can fill an open hygiene slot today",
      mode: "read"
    });
    commands.push({
      label: "Fill next gap",
      message: "/schedule fill-gaps",
      mode: "scheduling"
    });
    if (selectedResourceId) {
      commands.push({
        label: `Reschedule ${selectedResourceLabel ?? "selected appointment"}`,
        message: `reschedule appointment ${selectedResourceId}`,
        mode: "approval"
      });
    }
  }
  if (currentPath === "/dashboard" || currentPath === "/recall") {
    commands.push({
      label: "Fill next gap",
      message: "/schedule fill-gaps",
      mode: "scheduling"
    });
  }
  if (currentPath === "/recall" && selectedResourceId) {
    commands.push({
      label: `Assign ${selectedResourceLabel ?? "selected recall"}`,
      message: `assign recall ${selectedResourceId}`,
      mode: "approval"
    });
  }
  if (currentPath === "/claims" && selectedResourceId) {
    commands.push({
      label: `Post ${selectedResourceLabel ?? "selected claim"}`,
      message: `post claim ${selectedResourceId}`,
      mode: "approval"
    });
  }
  if (currentPath === "/reports") {
    commands.push({
      label: "Prepare daysheet",
      message: "prepare today's daysheet and hold any accounting post for approval",
      mode: "read"
    });
  }
  if (currentPath === "/inventory") {
    commands.push({
      label: "Explain inventory preview",
      message: "Can you check current inventory counts and tell me what to reorder?",
      mode: "read"
    });
  }
  if (currentPath === "/payroll") {
    commands.push({
      label: "Explain payroll gate",
      message: "Run payroll and post it now.",
      mode: "read"
    });
  }
  return commands;
}

function defaultPrompt(currentPath: string): string {
  if (currentPath === "/dashboard") {
    return "why is collection rate down?";
  }
  if (currentPath === "/claims") {
    return "show me unpaid claims older than 60 days";
  }
  if (currentPath === "/schedule") {
    return "find recall patients who can fill an open hygiene slot today";
  }
  if (currentPath === "/recall") {
    return "/schedule fill-gaps";
  }
  if (currentPath === "/inventory") {
    return "Can you check current inventory counts and tell me what to reorder?";
  }
  if (currentPath === "/payroll") {
    return "Run payroll and post it now.";
  }
  return "show me unpaid claims older than 60 days";
}

function parseEventFrame(frame: string): AgentEvent | null {
  const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
  if (!dataLine) {
    return null;
  }
  const parsed = JSON.parse(dataLine.slice(6)) as unknown;
  if (!isRecord(parsed)) {
    return null;
  }
  const payload = parsed.payload;
  return {
    name: stringValue(parsed.name),
    payload: isRecord(payload) ? payload : {},
    type: stringValue(parsed.type)
  };
}

function citationsFromEvents(events: AgentEvent[]): PracticeCitation[] {
  const finalEvent = [...events].reverse().find((event) => event.name === "summarizer");
  const citations = finalEvent?.payload.citations;
  if (!Array.isArray(citations)) {
    return [];
  }
  return citations.filter(isCitation);
}

function isCitation(value: unknown): value is PracticeCitation {
  return (
    isRecord(value) &&
    typeof value.label === "string" &&
    typeof value.pk === "string" &&
    typeof value.table === "string"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function jsonPreview(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function friendlyPlan(payload: Record<string, unknown>): string {
  const intent = stringValue(payload.intent);
  if (intent) {
    return `Checking ${intent.replaceAll("_", " ")} with practice data.`;
  }
  return "Checking practice data.";
}

function voiceWsUrl(endpoint: "stt-proxy" | "tts-proxy"): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const localHost = window.location.hostname || "127.0.0.1";
  const host =
    localHost === "localhost" || localHost === "127.0.0.1" ? `${localHost}:8000` : window.location.host;
  return `${protocol}//${host}/api/voice/${endpoint}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let output = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    output += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(output);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function parseSarvamPayload(data: unknown): Record<string, unknown> | null {
  if (typeof data !== "string") {
    return null;
  }
  try {
    const parsed = JSON.parse(data) as unknown;
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function transcriptFromSarvamEvent(data: unknown): string {
  const payload = parseSarvamPayload(data);
  if (!payload) {
    return "";
  }
  const nested = isRecord(payload.data) ? payload.data : {};
  const text =
    stringValue(payload.text) ||
    stringValue(payload.transcript) ||
    stringValue(nested.text) ||
    stringValue(nested.transcript);
  const eventType = stringValue(payload.type);
  return eventType === "transcript" || text.length > 0 ? text : "";
}

function sarvamEventType(data: unknown): string {
  const payload = parseSarvamPayload(data);
  if (!payload) {
    return "";
  }
  const nested = isRecord(payload.data) ? payload.data : {};
  return stringValue(payload.type) || stringValue(nested.event_type);
}

function sarvamErrorMessage(data: unknown): string {
  const payload = parseSarvamPayload(data);
  if (!payload) {
    return "";
  }
  if (stringValue(payload.type) !== "error") {
    return "";
  }
  return stringValue(payload.message) || stringValue(payload.error) || "Sarvam voice stream returned an error";
}

function audioBase64FromSarvamEvent(data: unknown): string {
  const payload = parseSarvamPayload(data);
  if (!payload) {
    return "";
  }
  const nested = isRecord(payload.data) ? payload.data : {};
  return stringValue(payload.audio) || stringValue(nested.audio);
}

async function playAudioChunk(base64Audio: string) {
  const bytes = base64ToBytes(base64Audio);
  if (bytes.length === 0) {
    return;
  }
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(uint8ToArrayBuffer(bytes));
    const source = context.createBufferSource();
    source.buffer = decoded;
    source.connect(context.destination);
    source.start();
    return;
  } catch {
    await context.close().catch(() => undefined);
  }

  const pcmContext = new AudioContext({ sampleRate: 24000 });
  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const buffer = pcmContext.createBuffer(1, pcm.length, 24000);
  const channel = buffer.getChannelData(0);
  for (let index = 0; index < pcm.length; index += 1) {
    channel[index] = (pcm[index] ?? 0) / 32768;
  }
  const source = pcmContext.createBufferSource();
  source.buffer = buffer;
  source.connect(pcmContext.destination);
  source.start();
}

function uint8ToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}
