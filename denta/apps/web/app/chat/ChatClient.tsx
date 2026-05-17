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

export default function ChatClient() {
  const [question, setQuestion] = useState("Show me my top-producing hygienist last quarter");
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("Ready");
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);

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
    setSelectedCitation(null);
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
