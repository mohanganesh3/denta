"use client";

import { useState } from "react";

type ApprovalState = {
  approval: {
    after: {
      entry_count: number;
      entries: Array<{
        day: string;
        doc_number: string;
        request_id: string;
        total_credits_cents: number;
        total_debits_cents: number;
      }>;
      month: string;
      total_credits_cents: number;
      total_debits_cents: number;
    };
    tool_trace: string[];
  };
  interrupt_id: string;
  status: string;
};

export default function ReportsClient() {
  const [approval, setApproval] = useState<ApprovalState | null>(null);
  const [status, setStatus] = useState("Ready to build month close");
  const [resumeDetail, setResumeDetail] = useState("");

  async function buildMonthClose() {
    setStatus("Building accounting packet");
    setResumeDetail("");
    const response = await fetch("/api/reports/month-close/propose", {
      body: JSON.stringify({ month: "2026-05" }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { detail?: string };
      setStatus(body.detail ?? "Reporting agent unavailable");
      return;
    }
    const body = (await response.json()) as ApprovalState;
    setApproval(body);
    setStatus("Financial post needs approval");
  }

  async function approveMonthClose() {
    if (!approval) {
      return;
    }
    setStatus("Posting to QuickBooks sandbox");
    const response = await fetch(`/api/agent/interrupts/${approval.interrupt_id}/resume`, {
      body: JSON.stringify({ decision: "approved" }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    const body = (await response.json().catch(() => ({}))) as { detail?: string; status?: string };
    if (!response.ok) {
      setStatus("QuickBooks posting blocked");
      setResumeDetail(body.detail ?? "QuickBooks credentials are required.");
      return;
    }
    setStatus(body.status === "approved" ? "Posted to QuickBooks sandbox" : "Not posted");
    setResumeDetail(JSON.stringify(body, null, 2));
  }

  return (
    <main className="reports-shell" data-screen="DaysheetReview">
      <section className="reports-main">
        <p className="surface-eyebrow">Reports</p>
        <h1>Month-close packet</h1>
        <p>
          Generate the accountant-ready daysheet packet from ledger rows, then hold the QuickBooks
          journal entries for HITL approval.
        </p>
        <div className="reports-actions">
          <button onClick={buildMonthClose} type="button">
            Build May close
          </button>
          <a href="/api/reports/month-close/pdf?month=2026-05" target="_blank">
            Open packet PDF
          </a>
        </div>
        <p className="reports-status">{status}</p>
        {resumeDetail ? <pre className="reports-debug">{resumeDetail}</pre> : null}
      </section>

      <aside className="reports-panel" data-screen="QBOPostConfirm">
        <p className="surface-eyebrow">QBO Post Confirm</p>
        {approval ? (
          <section className="financial-approval" aria-label="Financial post approval">
            <div>
              <span>{approval.status}</span>
              <span className="tabular-nums">{approval.approval.after.entry_count} entries</span>
            </div>
            <p>{approval.approval.tool_trace.join(" -> ")}</p>
            <dl>
              <div>
                <dt>Debits</dt>
                <dd className="tabular-nums">
                  {formatMoney(approval.approval.after.total_debits_cents)}
                </dd>
              </div>
              <div>
                <dt>Credits</dt>
                <dd className="tabular-nums">
                  {formatMoney(approval.approval.after.total_credits_cents)}
                </dd>
              </div>
            </dl>
            <ol>
              {approval.approval.after.entries.slice(0, 10).map((entry) => (
                <li key={entry.request_id}>
                  <span>{entry.doc_number}</span>
                  <strong className="tabular-nums">{formatMoney(entry.total_debits_cents)}</strong>
                </li>
              ))}
            </ol>
            <button onClick={approveMonthClose} type="button">
              Approve QBO post
            </button>
          </section>
        ) : (
          <p>Build the packet to inspect journal entries before posting.</p>
        )}
      </aside>
    </main>
  );
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}
