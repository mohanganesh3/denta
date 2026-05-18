"use client";

import { useEffect, useMemo, useState } from "react";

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

type LoadState =
  | { kind: "loading" }
  | { detail: string; kind: "error" }
  | { data: HuddleSurface; kind: "ready" };

type SchedulingApproval = {
  approval: {
    action: string;
    after: Record<string, unknown>;
    before: Record<string, unknown>;
    tool_trace: string[];
  };
  interrupt_id: string;
  status: string;
};

export default function HuddleClient() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [approval, setApproval] = useState<SchedulingApproval | null>(null);
  const [bookingStatus, setBookingStatus] = useState("Agent is listening");
  const date = useMemo(() => new Date().toISOString().slice(0, 10), []);

  useEffect(() => {
    let active = true;
    fetch(`/api/surfaces/huddle?date=${date}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { detail?: string };
          throw new Error(body.detail ?? `Huddle service returned ${response.status}`);
        }
        return response.json() as Promise<HuddleSurface>;
      })
      .then((data) => {
        if (active) {
          setState({ data, kind: "ready" });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            detail: error instanceof Error ? error.message : "The Open Dental surface did not load.",
            kind: "error"
          });
        }
      });
    return () => {
      active = false;
    };
  }, [date]);

  async function proposeBooking() {
    setBookingStatus("Finding a recall slot");
    const response = await fetch("/api/scheduling/propose", {
      body: JSON.stringify({ target_date: "2026-05-19" }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      setBookingStatus("Scheduling agent unavailable");
      return;
    }
    const body = (await response.json()) as SchedulingApproval;
    setApproval(body);
    setBookingStatus("Approval required");
  }

  async function resumeBooking(decision: "approved" | "rejected") {
    if (!approval) {
      return;
    }
    setBookingStatus(decision === "approved" ? "Booking approved slot" : "Rejecting booking");
    const response = await fetch(`/api/agent/interrupts/${approval.interrupt_id}/resume`, {
      body: JSON.stringify({ decision }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      setBookingStatus("Approval could not be resumed");
      return;
    }
    const body = (await response.json()) as { status: string };
    setBookingStatus(body.status === "approved" ? "Booked in Open Dental cache" : "Rejected");
    setApproval(null);
  }

  if (state.kind === "loading") {
    return <HuddleState title="Preparing the huddle" detail="Reading Open Dental cache rows." />;
  }

  if (state.kind === "error") {
    return (
      <HuddleState
        title="Open Dental connection needed"
        detail={`${state.detail} Add server-side Open Dental credentials to show live huddle metrics.`}
      />
    );
  }

  const data = state.data;
  return (
    <main className="huddle-shell" data-screen="HuddleHome">
      <section className="huddle-stage">
        <div className="huddle-date">
          <p>{formatDate(data.date)}</p>
          <strong className="tabular-nums">
            {formatMoney(data.production_goal.value_cents)} goal ·{" "}
            {formatMoney(data.production.value_cents)} production ·{" "}
            {formatSignedMoney(data.gap_to_goal_cents)}
          </strong>
          <span>{data.production.source_query}</span>
        </div>

        {data.connection_banner ? <p className="huddle-banner">{data.connection_banner}</p> : null}

        <section className="recall-band" aria-label="Recall candidates" data-screen="RecallDrawer">
          {data.recall_candidates.length === 0 ? (
            <article className="recall-card empty-recall">
              <strong>No recall candidates returned</strong>
              <span>Open Dental recalls will appear here once the cache has rows.</span>
            </article>
          ) : (
            data.recall_candidates.map((candidate) => (
              <article className="recall-card" key={candidate.source_ref}>
                <span>{candidate.patient_ref}</span>
                <strong className="tabular-nums">{formatMoney(candidate.estimated_value_cents)}</strong>
                <p>{candidate.due_date ?? "No due date"} · {candidate.source_ref}</p>
                <mark className="tabular-nums">Likely to book · {candidate.likely_to_book}</mark>
              </article>
            ))
          )}
        </section>
      </section>

      <aside className="today-column" aria-label="Today" data-screen="TodayColumn">
        <p className="surface-eyebrow">Today</p>
        <strong className="tabular-nums">{data.today.length} appointments</strong>
        <div className="today-list">
          {data.today.map((appointment) => (
            <article key={appointment.source_ref}>
              <span>{timeLabel(appointment.starts_at)}</span>
              <strong>{appointment.patient_ref}</strong>
              <p>
                {appointment.provider_ref} · {appointment.operatory_ref} · {appointment.status}
              </p>
              <small>{appointment.source_ref}</small>
            </article>
          ))}
        </div>
        <a className="surface-chat" href="/chat">
          {bookingStatus}
        </a>
        <button className="surface-action" onClick={proposeBooking} type="button">
          Fill 2:15
        </button>
        {approval ? (
          <section className="huddle-approval" aria-label="HITL approval card">
            <div>
              <span>{approval.approval.action}</span>
              <span>{approval.status}</span>
            </div>
            <p>{approval.approval.tool_trace.join(" -> ")}</p>
            <pre>{JSON.stringify(approval.approval.after, null, 2)}</pre>
            <div>
              <button onClick={() => resumeBooking("approved")} type="button">
                Approve
              </button>
              <button onClick={() => resumeBooking("rejected")} type="button">
                Reject
              </button>
            </div>
          </section>
        ) : null}
      </aside>
    </main>
  );
}

function HuddleState({ detail, title }: { detail: string; title: string }) {
  return (
    <main className="huddle-shell">
      <section className="surface-state">
        <p className="surface-eyebrow">Huddle View</p>
        <h1>{title}</h1>
        <p>{detail}</p>
      </section>
    </main>
  );
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    weekday: "long"
  }).format(date);
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}

function formatSignedMoney(value: number) {
  const label = formatMoney(Math.abs(value));
  return value > 0 ? `-${label}` : `+${label}`;
}

function timeLabel(value: string | null) {
  if (!value) {
    return "Time not set";
  }
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}
