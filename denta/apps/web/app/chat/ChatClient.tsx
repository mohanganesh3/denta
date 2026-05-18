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
    if (await tryStartApproval(question)) {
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

  async function tryStartApproval(message: string) {
    setStatus("Preparing approval");
    const response = await fetch("/api/agent/actions/start", {
      body: JSON.stringify({ message }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      return false;
    }
    const body = (await response.json()) as ApprovalState;
    setApproval(body);
    setStatus("Approval required");
    setAnswer("This action is paused until a permitted user reviews the change.");
    return true;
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
    <main className="data-room-shell">
      <aside className="data-room-context" aria-label="Practice context">
        <a className="workspace-wordmark" href="/workspace">
          Denta
        </a>
        <section>
          <p className="surface-eyebrow">Practice Data Room</p>
          <h1>Ask with sources visible.</h1>
          <p>
            Questions run through the practice semantic layer. Numeric answers need tool output,
            citations, and source rows before they are useful to a dentist.
          </p>
        </section>
        <nav>
          <a href="/workspace">Workspace</a>
          <a href="/huddle">Huddle</a>
          <a href="/ops">Ops</a>
          <a href="/reports">Reports</a>
        </nav>
      </aside>

      <section className="data-room-main" aria-label="Agent conversation">
        <header className="data-room-header">
          <div>
            <p className="surface-eyebrow">Ask Denta</p>
            <h2>Chat with your practice data</h2>
          </div>
          <span className="chat-status">{status}</span>
        </header>

        <section className="data-answer-card">
          <div className="question-pill">{question}</div>
          <article className="answer-body">
            <p>{answer || "Ask about production, collections, claims, recall, payroll preview, or reports. Denta should answer with source-backed evidence, not guesses."}</p>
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

      <aside className="data-room-trace" aria-label="Source and tool trace">
        <section>
          <p className="surface-eyebrow">Tool Calls</p>
          {toolEvents.length === 0 ? (
            <p>No tool call in this thread yet.</p>
          ) : (
            toolEvents.map((event, index) => (
              <details className="tool-card" key={`${event.name}-${index}`} open={index === 0}>
                <summary>
                  <span>{event.name}</span>
                  <span>{event.type === "on_tool_end" ? "done" : "running"}</span>
                </summary>
                <pre>{JSON.stringify(event.payload, null, 2)}</pre>
              </details>
            ))
          )}
        </section>

        <section className="data-viewer">
          <p className="surface-eyebrow">Cited Row</p>
          {selectedCitation ? (
            <pre>{JSON.stringify(selectedCitation, null, 2)}</pre>
          ) : (
            <p>Select a citation to inspect the source row.</p>
          )}
        </section>
      </aside>
    </main>
  );
}
