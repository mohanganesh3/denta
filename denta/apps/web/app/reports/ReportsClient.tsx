"use client";

import { useEffect, useMemo, useState } from "react";

import { Button, LoadingSkeleton } from "@denta/ui";

import styles from "./ReportsClient.module.css";

type MoneyLine = {
  collections_cents: number;
  production_cents: number;
  source_query: string;
  writeoff_cents: number;
};

type ReportsSummary = {
  daysheet: MoneyLine & { day: string };
  month_close: MoneyLine & {
    balanced: boolean;
    entry_count: number;
    month: string;
    qbo_status: string;
  };
  recent_runs: Array<{
    export: string;
    qbo_status: string;
    run_id: string;
    source_systems: string;
    status: string;
    type: string;
  }>;
};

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
      source_query?: string;
      total_credits_cents: number;
      total_debits_cents: number;
    };
    tool_trace: string[];
  };
  interrupt_id: string;
  status: string;
};

type SortKey = "qbo_status" | "run_id" | "status" | "type";

export default function ReportsClient() {
  const [approval, setApproval] = useState<ApprovalState | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [resumeDetail, setResumeDetail] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("run_id");
  const [status, setStatus] = useState("Ready to build month close");
  const [summary, setSummary] = useState<ReportsSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadSummary() {
      setError("");
      setIsLoading(true);
      try {
        const response = await fetch("/api/reports/summary?month=2026-05", { cache: "no-store" });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { detail?: string };
          throw new Error(body.detail ?? "Reports summary could not load");
        }
        const body = (await response.json()) as ReportsSummary;
        if (!cancelled) {
          setSummary(body);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Reports summary could not load");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }
    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, []);

  const recentRuns = useMemo(() => {
    const rows = summary?.recent_runs ?? [];
    return [...rows].sort((a, b) => String(a[sortKey]).localeCompare(String(b[sortKey])));
  }, [sortKey, summary?.recent_runs]);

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
    const response = await fetch("/api/reports/month-close/resume", {
      body: JSON.stringify({ decision: "approved", interrupt_id: approval.interrupt_id }),
      headers: { "content-type": "application/json" },
      method: "POST"
    });
    const body = (await response.json().catch(() => ({}))) as { detail?: string; status?: string };
    if (!response.ok || body.status === "blocked") {
      setStatus("QuickBooks posting blocked");
      setResumeDetail(body.detail ?? "QuickBooks credentials are required.");
      return;
    }
    setStatus(body.status === "approved" ? "Posted to QuickBooks sandbox" : "Not posted");
    setResumeDetail(JSON.stringify(body, null, 2));
  }

  if (isLoading) {
    return (
      <section className={styles.surface} data-screen="DaysheetReview">
        <LoadingSkeleton rows={6} />
      </section>
    );
  }

  if (error || summary === null) {
    return (
      <section className={styles.errorPanel} data-screen="DaysheetReview">
        <h2>Reports could not load</h2>
        <p>{error || "Check the reports API and retry."}</p>
        <Button onClick={() => window.location.reload()} size="sm">
          Retry
        </Button>
      </section>
    );
  }

  return (
    <section className={styles.surface} data-screen="DaysheetReview">
      <div className={styles.tabs} aria-label="Report types">
        {["Daysheet", "Month close", "P and L", "AR aging", "Provider scorecards"].map((item) => (
          <button className={styles.tab} key={item} type="button">
            {item}
          </button>
        ))}
      </div>

      <section className={styles.cards}>
        <article className={styles.reportCard}>
          <div>
            <p className={styles.eyebrow}>Daysheet</p>
            <h2>{summary.daysheet.day}</h2>
          </div>
          <dl className={styles.moneyGrid}>
            <Metric label="Production" value={summary.daysheet.production_cents} />
            <Metric label="Collections" value={summary.daysheet.collections_cents} />
            <Metric label="Writeoffs" value={summary.daysheet.writeoff_cents} />
          </dl>
          <p className={styles.source}>Source: {summary.daysheet.source_query}</p>
          <Button href="/api/reports/month-close/pdf?month=2026-05" size="sm">
            Generate PDF
          </Button>
        </article>

        <article className={styles.reportCard}>
          <div>
            <p className={styles.eyebrow}>Month-close packet</p>
            <h2>{summary.month_close.month}</h2>
          </div>
          <dl className={styles.moneyGrid}>
            <Metric label="Production" value={summary.month_close.production_cents} />
            <Metric label="Collections" value={summary.month_close.collections_cents} />
            <Metric label="Writeoffs" value={summary.month_close.writeoff_cents} />
          </dl>
          <div className={styles.packetLine}>
            <span>{summary.month_close.entry_count} journal entries</span>
            <span>{summary.month_close.balanced ? "Balanced" : "Review balance"}</span>
            <span>QBO: {summary.month_close.qbo_status}</span>
          </div>
          <div className={styles.actions}>
            <Button onClick={buildMonthClose} size="sm">
              Build packet
            </Button>
            <Button intent="secondary" onClick={buildMonthClose} size="sm">
              Post to QBO with HITL
            </Button>
          </div>
        </article>
      </section>

      <section className={styles.runs}>
        <div className={styles.sectionHeader}>
          <h2>Recent report runs</h2>
          <p>{status}</p>
        </div>
        <table className={styles.table}>
          <thead>
            <tr>
              <Sortable label="Run" name="run_id" setSortKey={setSortKey} sortKey={sortKey} />
              <Sortable label="Type" name="type" setSortKey={setSortKey} sortKey={sortKey} />
              <th>Source systems</th>
              <Sortable label="Status" name="status" setSortKey={setSortKey} sortKey={sortKey} />
              <th>Export</th>
              <Sortable
                label="QBO status"
                name="qbo_status"
                setSortKey={setSortKey}
                sortKey={sortKey}
              />
            </tr>
          </thead>
          <tbody>
            {recentRuns.map((run) => (
              <tr key={run.run_id}>
                <td className={styles.mono}>{run.run_id}</td>
                <td>{run.type}</td>
                <td>{run.source_systems}</td>
                <td>{run.status}</td>
                <td>{run.export}</td>
                <td>{run.qbo_status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {approval ? (
        <section className={styles.approval} aria-label="Financial post approval" data-screen="QBOPostConfirm">
          <div className={styles.sectionHeader}>
            <h2>Financial post approval</h2>
            <p>{approval.approval.tool_trace.join(" -> ")}</p>
          </div>
          <dl className={styles.approvalTotals}>
            <Metric label="Debits" value={approval.approval.after.total_debits_cents} />
            <Metric label="Credits" value={approval.approval.after.total_credits_cents} />
            <div>
              <dt>Entries</dt>
              <dd className={styles.mono}>{approval.approval.after.entry_count}</dd>
            </div>
          </dl>
          <ol className={styles.entries}>
            {approval.approval.after.entries.slice(0, 10).map((entry) => (
              <li key={entry.request_id}>
                <span>{entry.doc_number}</span>
                <strong>{formatMoney(entry.total_debits_cents)}</strong>
              </li>
            ))}
          </ol>
          <Button onClick={approveMonthClose} size="sm">
            Approve QBO post
          </Button>
          {resumeDetail ? <pre className={styles.resume}>{resumeDetail}</pre> : null}
        </section>
      ) : null}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={styles.mono}>{formatMoney(value)}</dd>
    </div>
  );
}

function Sortable({
  label,
  name,
  setSortKey,
  sortKey
}: {
  label: string;
  name: SortKey;
  setSortKey: (key: SortKey) => void;
  sortKey: SortKey;
}) {
  return (
    <th>
      <button className={styles.sortButton} onClick={() => setSortKey(name)} type="button">
        {label}
        <span>{sortKey === name ? "sorted" : "sort"}</span>
      </button>
    </th>
  );
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}
