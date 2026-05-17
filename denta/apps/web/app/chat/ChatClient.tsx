"use client";

import { FormEvent, useMemo, useState } from "react";

type AgentEvent = {
  type: string;
  name: string;
  payload: Record<string, unknown>;
};

type Citation = {
  table: string;
  pk: string;
  label: string;
};

type ApprovalPayload = {
  action: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  diff: Record<string, unknown>;
  resource: string;
  resource_id: string;
};

type ApprovalState = {
  approval: ApprovalPayload;
  interrupt_id: string;
  run_id: string;
  status: string;
};

export default function ChatClient() {
  const [question, setQuestion] = useState("Show me my top-producing hygienist last quarter");
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("Ready");
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [approval, setApproval] = useState<ApprovalState | null>(null);
  const [approvalResult, setApprovalResult] = useState("");

  const toolEvents = useMemo(
    () => events.filter((event) => event.type === "on_tool_start" || event.type === "on_tool_end"),
    [events]
  );
  const citations = useMemo(() => {
    const final = [...events].reverse().find((event) => event.name === "summarizer");
    const payload = final?.payload.citations;
    return Array.isArray(payload) ? (payload as Citation[]) : [];
  }, [events]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEvents([]);
    setAnswer("");
    setApproval(null);
    setApprovalResult("");
    setSelectedCitation(null);
    if (needsApproval(question)) {
      await startApproval(question);
      return;
    }
    setStatus("Running SQL-grounded analysis");
    const response = await fetch("/api/agent/stream", {
      body: JSON.stringify({ message: question }),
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
        const line = frame.split("\n").find((part) => part.startsWith("data: "));
        if (line) {
          handleEvent(JSON.parse(line.slice(6)) as AgentEvent);
        }
      }
    }
    setStatus("Complete");
  }

  async function startApproval(message: string) {
    setStatus("Preparing approval");
    const response = await fetch("/api/agent/actions/start", {
      body: JSON.stringify({ message }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      setStatus("Approval unavailable");
      return;
    }
    const body = (await response.json()) as ApprovalState;
    setApproval(body);
    setStatus("Approval required");
    setAnswer("This action is paused until a permitted user reviews the change.");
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
      setStatus("Resume denied");
      setApprovalResult("The approval could not be resumed for this role.");
      return;
    }
    const body = (await response.json()) as { status: string };
    setApprovalResult(body.status);
    setStatus(body.status === "approved" ? "Approved and applied" : "Rejected with no change");
  }

  function handleEvent(event: AgentEvent) {
    setEvents((current) => [...current, event]);
    if (event.type === "on_chat_model_stream") {
      setAnswer((current) => current + String(event.payload.content ?? ""));
    }
  }

  return (
    <main className="chat-shell">
      <section className="chat-workspace">
        <div className="chat-header">
          <p className="product-eyebrow">Ask Denta</p>
          <h1 className="chat-title">Chat with your practice data</h1>
          <span className="chat-status">{status}</span>
        </div>

        <div className="chat-grid">
          <section className="chat-thread" aria-label="Agent thread">
            <article className="chat-message user-message">{question}</article>
            <article className="chat-message assistant-message">
              {answer || "Run a question to see the answer stream."}
              {approval ? (
                <section className="approval-card" aria-label="Approval card">
                  <div className="approval-card-header">
                    <span>{approval.approval.action}</span>
                    <span>{approval.status}</span>
                  </div>
                  <div className="approval-diff">
                    <div>
                      <p>Before</p>
                      <pre>{JSON.stringify(approval.approval.before, null, 2)}</pre>
                    </div>
                    <div>
                      <p>After</p>
                      <pre>{JSON.stringify(approval.approval.after, null, 2)}</pre>
                    </div>
                  </div>
                  <div className="approval-actions">
                    <button onClick={() => resumeApproval("approved")} type="button">
                      Approve
                    </button>
                    <button onClick={() => resumeApproval("rejected")} type="button">
                      Reject
                    </button>
                    {approvalResult ? <span>{approvalResult}</span> : null}
                  </div>
                </section>
              ) : null}
              {citations.length > 0 ? (
                <div className="citation-row" aria-label="Citations">
                  {citations.map((citation) => (
                    <button
                      className="citation-chip"
                      key={`${citation.table}-${citation.pk}`}
                      onClick={() => setSelectedCitation(citation)}
                      type="button"
                    >
                      {citation.table}:{citation.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </article>
          </section>

          <aside className="tool-rail" aria-label="Tool calls">
            <p className="product-eyebrow">Trace</p>
            {toolEvents.map((event, index) => (
              <details className="tool-card" key={`${event.name}-${index}`} open={index === 0}>
                <summary>
                  <span>{event.name}</span>
                  <span>{event.type === "on_tool_end" ? "done" : "running"}</span>
                </summary>
                <pre>{JSON.stringify(event.payload, null, 2)}</pre>
              </details>
            ))}
            <div className="data-viewer">
              <p className="product-eyebrow">Data row</p>
              {selectedCitation ? (
                <pre>{JSON.stringify(selectedCitation, null, 2)}</pre>
              ) : (
                <p>Select a citation to inspect the source row.</p>
              )}
            </div>
          </aside>
        </div>

        <form className="chat-form" onSubmit={submit}>
          <label htmlFor="agent-question">Question</label>
          <textarea
            id="agent-question"
            onChange={(event) => setQuestion(event.currentTarget.value)}
            rows={3}
            value={question}
          />
          <button type="submit">Ask</button>
        </form>
      </section>
    </main>
  );
}

function needsApproval(message: string) {
  const lowered = message.toLowerCase();
  return [
    "post claim",
    "appeal claim",
    "reschedule",
    "move appointment",
    "assign recall",
    "draft sms",
    "draft text",
    "text patient"
  ].some((phrase) => lowered.includes(phrase));
}
