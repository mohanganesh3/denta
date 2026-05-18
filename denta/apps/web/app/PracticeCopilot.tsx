"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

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

declare global {
  interface WindowEventMap {
    "denta-copilot-command": CustomEvent<CopilotCommandEvent>;
  }
}

const THREAD_STORAGE_KEY = "denta-copilot-thread";

const pageSuggestions: Record<string, string> = {
  "/claims": "I can see the claims queue. Ask about unpaid aging, then select a claim for HITL posting.",
  "/dashboard": "Production gap, open claims, and schedule gaps are in context for this page.",
  "/inventory": "Inventory wiring is in our pipeline. I can show QBO vendor spend patterns without claiming live counts.",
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
  const [voiceStatus, setVoiceStatus] = useState("Voice check idle");
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setThreadId(window.localStorage.getItem(THREAD_STORAGE_KEY));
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
    const command = commands.find((item) => item.label === input.trim());
    const typedSlash = input.trim() === "/schedule fill-gaps";
    await runCommand(
      command?.message ?? input,
      command?.mode ?? (typedSlash ? "scheduling" : "read")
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
      await startClaimBatch(mode === "claimBatchPost" ? "post" : "appeal", claimIds ?? []);
      return;
    }
    await streamAnswer(message);
  }

  async function streamAnswer(message: string) {
    resetResponseState();
    setStatus("Streaming grounded answer");
    const response = await fetch("/api/agent/stream", {
      body: JSON.stringify({ message, thread_id: threadId }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok || response.body === null) {
      setStatus("Agent stream unavailable");
      return;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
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
        }
      }
    }
    setStatus("Complete");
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

  async function verifyVoiceInput() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceStatus("Browser microphone access is unavailable");
      return;
    }
    setVoiceStatus("Requesting microphone");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setVoiceStatus("Mic permission verified. Use Voice for the full Sarvam call flow.");
    } catch (error) {
      setVoiceStatus(error instanceof Error ? error.message : "Mic permission was not granted");
    }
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
        <section className={styles.contextCard}>
          <strong>Page context</strong>
          <p className={styles.meta}>{pageSuggestions[currentPath] ?? "Ask a practice-data question."}</p>
          <div className={styles.commandList}>
            {commands.map((command) => (
              <button
                className={styles.command}
                key={command.label}
                onClick={() => void runCommand(command.message, command.mode)}
                type="button"
              >
                {command.label}
              </button>
            ))}
          </div>
        </section>

        {supervisorPlan ? (
          <section className={styles.contextCard} aria-label="Supervisor plan">
            <strong>Supervisor plan</strong>
            <p className={styles.meta}>{jsonPreview(supervisorPlan.payload)}</p>
          </section>
        ) : null}

        <section className={styles.answer} aria-label="Copilot answer">
          <strong>Answer</strong>
          <p>{answer || "Ask a question. Numeric answers stream only after tool output is returned."}</p>
        </section>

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
        ) : (
          <p className={styles.emptyTrace}>No tool has fired in this thread yet.</p>
        )}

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
        <button className={styles.command} onClick={() => void verifyVoiceInput()} type="button">
          Verify voice input
        </button>
        <p className={styles.voiceStatus}>{voiceStatus}</p>
        <form onSubmit={submit}>
          <label className={styles.meta} htmlFor="practice-copilot-input">
            Ask about your practice
          </label>
          <textarea
            className={styles.textarea}
            id="practice-copilot-input"
            onChange={(event) => setInput(event.currentTarget.value)}
            value={input}
          />
          <div className={styles.footerActions}>
            <Button size="sm" type="submit">
              Send
            </Button>
            <Button intent="secondary" onClick={() => void runCommand(input, "approval")} size="sm" type="button">
              Start HITL
            </Button>
          </div>
        </form>
      </footer>
    </>
  );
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
      message: "why is L3 collection rate down",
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
    return "why is L3 collection rate down";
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
