"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type PrimitiveValue = number | string | Record<string, number>;

type KpiDatum = {
  value: PrimitiveValue;
  target: string;
  delta_vs_prior_period: number | null;
  last_updated: string;
  source_query: string;
};

type KpiSummary = {
  range: string;
  kpis: Record<string, KpiDatum>;
};

type SurfaceMoneyMetric = {
  value_cents: number;
  source_system: string;
  source_query: string;
  source_refs: string[];
};

type RecallCandidate = {
  patient_ref: string;
  due_date: string | null;
  likely_to_book: number;
  estimated_value_cents: number;
  source_ref: string;
};

type AppointmentRow = {
  appointment_ref: string;
  patient_ref: string;
  provider_ref: string;
  operatory_ref: string;
  starts_at: string | null;
  status: string;
  source_ref: string;
};

type HuddleSurface = {
  practice_id: string;
  date: string;
  source_system: string;
  fetched_at: string;
  connection_banner: string | null;
  production: SurfaceMoneyMetric;
  collections: SurfaceMoneyMetric;
  production_goal: SurfaceMoneyMetric;
  gap_to_goal_cents: number;
  recall_candidates: RecallCandidate[];
  today: AppointmentRow[];
};

type PreviewState = {
  configured: boolean;
  honest_dialog: string;
  source_refs: string[];
};

type AgentEvent = {
  name: string;
  payload: Record<string, unknown>;
  type: string;
};

type ApprovalState = {
  approval: {
    action: string;
    after: Record<string, unknown>;
    before: Record<string, unknown>;
    tool_trace?: string[];
  };
  interrupt_id: string;
  status: string;
};

type LoadState =
  | { kind: "loading" }
  | {
      huddle: HuddleSurface | null;
      huddleError: string | null;
      inventory: PreviewState | null;
      kpis: KpiSummary | null;
      kpiError: string | null;
      kind: "ready";
      payroll: PreviewState | null;
    };

const today = new Date().toISOString().slice(0, 10);

export default function WorkspaceClient() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [question, setQuestion] = useState("Why is collection rate moving this month?");
  const [answer, setAnswer] = useState("");
  const [agentStatus, setAgentStatus] = useState("Ready for a practice-data question");
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [approval, setApproval] = useState<ApprovalState | null>(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetchJson<KpiSummary>("/api/kpis/summary?range=mtd"),
      fetchJson<HuddleSurface>(`/api/surfaces/huddle?date=${today}`),
      fetchJson<PreviewState>("/api/preview/inventory"),
      fetchJson<PreviewState>("/api/preview/payroll")
    ]).then(([kpis, huddle, inventory, payroll]) => {
      if (!active) {
        return;
      }
      setState({
        huddle: huddle.status === "fulfilled" ? huddle.value : null,
        huddleError: huddle.status === "rejected" ? errorMessage(huddle.reason) : null,
        inventory: inventory.status === "fulfilled" ? inventory.value : null,
        kind: "ready",
        kpis: kpis.status === "fulfilled" ? kpis.value : null,
        kpiError: kpis.status === "rejected" ? errorMessage(kpis.reason) : null,
        payroll: payroll.status === "fulfilled" ? payroll.value : null
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const toolEvents = useMemo(
    () => events.filter((event) => event.type === "on_tool_start" || event.type === "on_tool_end"),
    [events]
  );

  async function askAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAnswer("");
    setEvents([]);
    setAgentStatus("Running grounded analysis");
    const response = await fetch("/api/agent/stream", {
      body: JSON.stringify({ message: question }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok || !response.body) {
      setAgentStatus("Agent needs sign-in and a healthy API connection");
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
        if (!line) {
          continue;
        }
        const agentEvent = JSON.parse(line.slice(6)) as AgentEvent;
        setEvents((current) => [...current, agentEvent]);
        if (agentEvent.type === "on_chat_model_stream") {
          setAnswer((current) => current + String(agentEvent.payload.content ?? ""));
        }
      }
    }
    setAgentStatus("Answer grounded in practice data");
  }

  async function proposeScheduleFill() {
    setAgentStatus("Finding a schedule fill candidate");
    setApproval(null);
    const response = await fetch("/api/scheduling/propose", {
      body: JSON.stringify({ target_date: "2026-05-19" }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      setAgentStatus("Scheduling proposal needs sign-in and a healthy API connection");
      return;
    }
    const body = (await response.json()) as ApprovalState;
    setApproval(body);
    setAgentStatus("Scheduling approval required");
  }

  async function resolveApproval(decision: "approved" | "rejected") {
    if (!approval) {
      return;
    }
    setAgentStatus(decision === "approved" ? "Applying approved change" : "Rejecting change");
    const response = await fetch(`/api/agent/interrupts/${approval.interrupt_id}/resume`, {
      body: JSON.stringify({ decision }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      setAgentStatus("Approval was denied or the API rejected the write");
      return;
    }
    const body = (await response.json()) as { status: string };
    setAgentStatus(body.status === "approved" ? "Approved and audit logged" : "Rejected with no write");
    setApproval(null);
  }

  if (state.kind === "loading") {
    return (
      <main className="workspace-loading">
        <section>
          <p className="surface-eyebrow">Denta Workspace</p>
          <h1>Preparing the morning huddle</h1>
          <p>Reading practice metrics, recall candidates, and approval state.</p>
        </section>
      </main>
    );
  }

  const kpis = state.kpis?.kpis ?? {};
  const huddle = state.huddle;
  const production = moneyDatum(kpis.production_net);
  const collectionRate = numberDatum(kpis.collection_rate);
  const openClaims = recordDatum(kpis.open_claims_aging);
  const claimsOver60 = (openClaims["61-90"] ?? 0) + (openClaims["90+"] ?? 0);
  const chairGaps = Math.max(0, 2 - Math.min(huddle?.today.length ?? 0, 2));

  return (
    <main className="workspace-shell">
      <aside className="workspace-nav" aria-label="Practice workflows">
        <a className="workspace-wordmark" href="/workspace">
          Denta
        </a>
        <nav>
          <a href="/workspace" aria-current="page">
            Today
          </a>
          <a href="/huddle">Huddle</a>
          <a href="/ops">Ops</a>
          <a href="/chat">Data Chat</a>
          <a href="/voice">Voice</a>
          <a href="/reports">Reports</a>
          <a href="/inventory">Inventory</a>
          <a href="/payroll">Payroll</a>
        </nav>
      </aside>

      <section className="workspace-main" aria-label="Practice workspace">
        <header className="workspace-header">
          <div>
            <p className="surface-eyebrow">North Park Dental</p>
            <h1>{formatPracticeDate(huddle?.date ?? today)}</h1>
          </div>
          <div className="sync-strip">
            <span>{huddle?.connection_banner ?? "Open Dental test cache"}</span>
            <strong>{huddle ? `Synced ${shortTime(huddle.fetched_at)}` : "Needs sign-in"}</strong>
          </div>
        </header>

        <section className="morning-brief" aria-label="Morning huddle">
          <div className="brief-copy">
            <p className="surface-eyebrow">Morning Huddle</p>
            <h2>
              {huddle
                ? `${formatMoney(Math.abs(huddle.gap_to_goal_cents))} ${huddle.gap_to_goal_cents > 0 ? "gap" : "ahead"} with ${huddle.recall_candidates.length} recall candidates`
                : "Connect the practice data plane to start the day"}
            </h2>
            <p>
              The first screen should tell a dentist what to do next. This view keeps production,
              chair time, recall, claims, and agent approvals in one operating surface.
            </p>
          </div>
          <div className="brief-metrics" aria-label="Today numbers">
            <MetricTile label="Net production" source={kpis.production_net} value={formatMoney(production)} />
            <MetricTile
              label="Collection rate"
              source={kpis.collection_rate}
              value={formatPercent(collectionRate)}
            />
            <MetricTile
              label="Open claims 60+"
              source={kpis.open_claims_aging}
              value={formatMoney(claimsOver60)}
            />
            <MetricTile
              label="Recall candidates"
              source={undefined}
              value={huddle ? String(huddle.recall_candidates.length) : "Needs source"}
            />
          </div>
        </section>

        <section className="work-grid">
          <section className="next-action-panel" aria-label="Next best actions">
            <div className="section-heading">
              <div>
                <p className="surface-eyebrow">Action Queue</p>
                <h2>Work that can change today</h2>
              </div>
              <button onClick={proposeScheduleFill} type="button">
                Review 2:15 fill
              </button>
            </div>
            <div className="action-stack">
              <article>
                <span>Automated Scheduling</span>
                <strong>{chairGaps} chair gaps need a safe fill path</strong>
                <p>Agent must find a slot, score recall, and pause for HITL before booking.</p>
              </article>
              <article>
                <span>Insurance Claims</span>
                <strong>{formatMoney(claimsOver60)} over 60 days needs review</strong>
                <p>Claims agent should draft appeals or post claims only after approval.</p>
              </article>
              <article>
                <span>Accounting Reports</span>
                <strong>Month-close packet is a review workflow</strong>
                <p>Reports generate PDFs and hold QuickBooks posts behind a financial approval.</p>
              </article>
            </div>
          </section>

          <section className="schedule-panel" aria-label="Recall candidates and schedule">
            <div className="section-heading">
              <div>
                <p className="surface-eyebrow">Schedule + Recall</p>
                <h2>Fill the day without guessing</h2>
              </div>
              <a href="/huddle">Open Huddle</a>
            </div>
            {state.huddleError ? <SourceNotice label="Open Dental" detail={state.huddleError} /> : null}
            <div className="candidate-list">
              {(huddle?.recall_candidates ?? []).slice(0, 4).map((candidate) => (
                <article key={candidate.source_ref}>
                  <span>{displayPatientRef(candidate.patient_ref)}</span>
                  <strong>{formatMoney(candidate.estimated_value_cents)}</strong>
                  <p>
                    Due {formatDueDate(candidate.due_date)} · likelihood {candidate.likely_to_book}
                  </p>
                  <small>{candidate.source_ref}</small>
                </article>
              ))}
              {huddle && huddle.recall_candidates.length === 0 ? (
                <SourceNotice label="Recall" detail="No recall candidates returned by Open Dental." />
              ) : null}
            </div>
          </section>

          <section className="preview-panel-v2" aria-label="Pipeline previews">
            <div className="section-heading">
              <div>
                <p className="surface-eyebrow">Pipeline With Honesty</p>
                <h2>Preview work without overstated capability</h2>
              </div>
            </div>
            <div className="preview-list-v2">
              <PreviewLine
                label="Inventory"
                preview={state.inventory}
                fallback="Inventory wiring is in our pipeline. I can draft supplier reorder flow once QBO bills are connected."
              />
              <PreviewLine
                label="Inbound voice"
                preview={null}
                fallback="Inbound calls are in our pipeline. I can rehearse the call flow, but production telephony needs the SIP bridge."
              />
              <PreviewLine
                label="Payroll"
                preview={state.payroll}
                fallback="Payroll posting stays gated. I can build the review packet and export approved totals to accounting."
              />
            </div>
          </section>
        </section>
      </section>

      <aside className="copilot-rail" aria-label="Practice copilot">
        <div className="copilot-header">
          <p className="surface-eyebrow">Practice Copilot</p>
          <strong>{agentStatus}</strong>
        </div>

        {approval ? (
          <section className="copilot-approval" aria-label="Approval card">
            <div>
              <span>{approval.approval.action}</span>
              <span>{approval.status}</span>
            </div>
            <p>{approval.approval.tool_trace?.join(" -> ") ?? "Tool trace pending"}</p>
            <div className="approval-split">
              <pre>{JSON.stringify(approval.approval.before, null, 2)}</pre>
              <pre>{JSON.stringify(approval.approval.after, null, 2)}</pre>
            </div>
            <div className="copilot-actions">
              <button onClick={() => resolveApproval("approved")} type="button">
                Approve
              </button>
              <button onClick={() => resolveApproval("rejected")} type="button">
                Reject
              </button>
            </div>
          </section>
        ) : null}

        <form className="copilot-form" onSubmit={askAgent}>
          <label htmlFor="workspace-question">Ask with practice context</label>
          <textarea
            id="workspace-question"
            onChange={(event) => setQuestion(event.currentTarget.value)}
            value={question}
          />
          <button type="submit">Ask Denta</button>
        </form>

        <section className="copilot-answer" aria-label="Agent answer">
          <p>{answer || "Ask about production, claims, recall, payroll preview, or reports. Every answer must show the source path."}</p>
        </section>

        <section className="tool-feed" aria-label="Tool trace">
          <p className="surface-eyebrow">Tool Trace</p>
          {toolEvents.length === 0 ? (
            <span>No tool call in this thread yet.</span>
          ) : (
            toolEvents.slice(-5).map((event, index) => (
              <details key={`${event.name}-${index}`}>
                <summary>
                  <span>{event.name}</span>
                  <span>{event.type === "on_tool_end" ? "done" : "running"}</span>
                </summary>
                <pre>{JSON.stringify(event.payload, null, 2)}</pre>
              </details>
            ))
          )}
        </section>
      </aside>
    </main>
  );
}

function MetricTile({
  label,
  source,
  value
}: {
  label: string;
  source: KpiDatum | undefined;
  value: string;
}) {
  return (
    <article>
      <span>{label}</span>
      <strong className="tabular-nums">{value}</strong>
      <small>{source?.source_query ?? "source shown in workflow"}</small>
      <small>{source?.source_query ?? "source row opens in workflow"}</small>
    </article>
  );
}

function PreviewLine({
  fallback,
  label,
  preview
}: {
  fallback: string;
  label: string;
  preview: PreviewState | null;
}) {
  return (
    <article>
      <span>{label}</span>
      <p>{preview?.honest_dialog ?? fallback}</p>
      <small>{preview?.configured ? "connected" : "not wired up yet"}</small>
    </article>
  );
}

function SourceNotice({ detail, label }: { detail: string; label: string }) {
  return (
    <article className="source-notice">
      <span>{label}</span>
      <p>{detail}</p>
    </article>
  );
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new Error(body.detail ?? `${path} returned ${response.status}`);
  }
  return (await response.json()) as T;
}

function errorMessage(value: unknown) {
  return value instanceof Error ? value.message : "The source did not return data.";
}

function moneyDatum(datum: KpiDatum | undefined) {
  return typeof datum?.value === "number" ? datum.value : 0;
}

function numberDatum(datum: KpiDatum | undefined) {
  return typeof datum?.value === "number" ? datum.value : 0;
}

function recordDatum(datum: KpiDatum | undefined) {
  return typeof datum?.value === "object" && datum.value !== null ? datum.value : {};
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatPracticeDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    weekday: "long"
  }).format(date);
}

function shortTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function displayPatientRef(value: string) {
  return value.replace(/^patnum\s+/i, "Patient ");
}

function formatDueDate(value: string | null) {
  if (!value) {
    return "not set";
  }
  const year = Number(value.slice(0, 4));
  if (!Number.isFinite(year) || year < 1900) {
    return "not set";
  }
  return value;
}
