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
  ar_aging: Array<{
    amount_cents: number;
    bucket: string;
    claim_count: number;
  }>;
  daysheet: MoneyLine & { day: string };
  month_close: MoneyLine & {
    balanced: boolean;
    entry_count: number;
    month: string;
    qbo_status: string;
  };
  pnl: {
    collections_cents: number;
    expense_cents: number;
    net_income_cents: number;
    overhead_pct: number;
    production_cents: number;
    source_query: string;
    writeoff_cents: number;
  };
  provider_compensation: Array<{
    compensation_cents: number;
    provider: string;
    production_cents: number;
    rate: number;
  }>;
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
  const [activeReport, setActiveReport] = useState("Daysheet");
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
  const visibleRuns = useMemo(
    () => recentRuns.filter((run) => runMatchesActiveReport(run.type, activeReport)),
    [activeReport, recentRuns]
  );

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
        {["Daysheet", "Month-Close", "P&L", "AR Aging", "Provider Scorecards"].map((item) => (
          <button
            aria-pressed={activeReport === item}
            className={styles.tab}
            key={item}
            onClick={() => setActiveReport(item)}
            type="button"
          >
            {item}
          </button>
        ))}
      </div>

      {activeReport === "Daysheet" ? (
        <section className={styles.cards}>
          <article className={styles.reportCard}>
            <div>
              <p className={styles.eyebrow}>Today</p>
              <h2>{summary.daysheet.day}</h2>
            </div>
            <dl className={styles.moneyGrid}>
              <Metric label="Production" value={summary.daysheet.production_cents} />
              <Metric label="Collections" value={summary.daysheet.collections_cents} />
              <Metric label="Writeoffs" value={summary.daysheet.writeoff_cents} />
            </dl>
            <p className={styles.source}>Cited from today’s posted ledger activity.</p>
            <Button href={`/api/reports/daysheet/pdf?date=${summary.daysheet.day}`} size="sm">
              Generate PDF
            </Button>
          </article>
          <article className={styles.reportCard}>
            <p className={styles.eyebrow}>Closeout checks</p>
            <h2>Ready for end-of-day review</h2>
            <dl className={styles.moneyGrid}>
              <Metric label="Net deposit" value={summary.daysheet.collections_cents} />
              <Metric label="Adjustments" value={summary.daysheet.writeoff_cents} />
              <Metric label="Production" value={summary.daysheet.production_cents} />
            </dl>
          </article>
        </section>
      ) : null}

      {activeReport === "Month-Close" ? (
        <section className={styles.cards}>
          <article className={styles.reportCard}>
            <div>
              <p className={styles.eyebrow}>This month</p>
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
              <span>QuickBooks: {summary.month_close.qbo_status}</span>
            </div>
            <div className={styles.actions}>
              <Button onClick={buildMonthClose} size="sm">
                Build packet
              </Button>
              <Button intent="secondary" onClick={buildMonthClose} size="sm">
                Post to QuickBooks
              </Button>
            </div>
          </article>
        </section>
      ) : null}

      {activeReport === "P&L" ? (
        <section className={styles.cards}>
          <article className={styles.reportCard}>
            <div>
              <p className={styles.eyebrow}>Profit and loss</p>
              <h2>{summary.month_close.month}</h2>
            </div>
            <dl className={styles.moneyGrid}>
              <Metric label="Collections" value={summary.pnl.collections_cents} />
              <Metric label="Expenses" value={summary.pnl.expense_cents} />
              <Metric label="Net income" value={summary.pnl.net_income_cents} />
            </dl>
            <div className={styles.packetLine}>
              <span>Overhead {(summary.pnl.overhead_pct * 100).toFixed(1)}%</span>
              <span>Production {formatMoney(summary.pnl.production_cents)}</span>
              <span>Writeoffs {formatMoney(summary.pnl.writeoff_cents)}</span>
            </div>
          </article>
        </section>
      ) : null}

      {activeReport === "AR Aging" ? (
        <section className={styles.reportCard}>
          <div>
            <p className={styles.eyebrow}>Accounts receivable</p>
            <h2>Open insurance balances by age</h2>
          </div>
          <ol className={styles.entries}>
            {summary.ar_aging.map((bucket) => (
              <li key={bucket.bucket}>
                <span>{bucket.bucket} days · {bucket.claim_count} claims</span>
                <strong>{formatMoney(bucket.amount_cents)}</strong>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {activeReport === "Provider Scorecards" ? (
        <section className={styles.reportCard}>
          <div>
            <p className={styles.eyebrow}>Provider compensation</p>
            <h2>Production-backed pay preview</h2>
          </div>
          <ol className={styles.entries}>
            {summary.provider_compensation.map((provider) => (
              <li key={provider.provider}>
                <span>{provider.provider} · {(provider.rate * 100).toFixed(0)}% of {formatMoney(provider.production_cents)}</span>
                <strong>{formatMoney(provider.compensation_cents)}</strong>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className={styles.runs}>
        <div className={styles.sectionHeader}>
          <h2>{activeReport} runs</h2>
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
                label="QuickBooks status"
                name="qbo_status"
                setSortKey={setSortKey}
                sortKey={sortKey}
              />
            </tr>
          </thead>
          <tbody>
            {visibleRuns.map((run) => (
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
        {visibleRuns.length === 0 ? <p className={styles.source}>No exported run yet for this view.</p> : null}
      </section>

      {activeReport === "Month-Close" && approval ? (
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
            Approve QuickBooks post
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

function runMatchesActiveReport(type: string, activeReport: string) {
  const normalizedType = type.toLowerCase();
  const normalizedReport = activeReport.toLowerCase();
  if (normalizedReport === "month-close") {
    return normalizedType === "month close";
  }
  if (normalizedReport === "provider scorecards") {
    return false;
  }
  return normalizedType === normalizedReport;
}
