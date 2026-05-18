"use client";

import { useEffect, useState } from "react";

type KpiDatum = {
  value: number | Record<string, number>;
  target: string;
  delta_vs_prior_period: number | null;
  last_updated: string;
  source_query: string;
};

type KpiSummary = {
  range: string;
  kpis: Record<string, KpiDatum>;
};

type PayrollPreview = {
  configured: boolean;
  honest_dialog: string;
  employees: Array<{ email: string | null; name: string; uuid: string }>;
  pay_schedules: Array<Record<string, unknown>>;
};

type LoadState =
  | { kind: "loading" }
  | { detail: string; kind: "error" }
  | { kpis: KpiSummary; kind: "ready"; payroll: PayrollPreview };

export default function OpsClient() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchJson<KpiSummary>("/api/kpis/summary?range=mtd"),
      fetchJson<PayrollPreview>("/api/payroll/preview")
    ])
      .then(([kpis, payroll]) => {
        if (active) {
          setState({ kind: "ready", kpis, payroll });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            detail: error instanceof Error ? error.message : "The Ops data plane did not load.",
            kind: "error"
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (state.kind === "loading") {
    return <OpsState title="Loading Ops Cockpit" detail="Reading KPI and payroll preview APIs." />;
  }

  if (state.kind === "error") {
    return <OpsState title="Ops data is not connected" detail={state.detail} />;
  }

  const kpis = state.kpis.kpis;
  const collectionRate = numberValue(kpis.collection_rate?.value);
  const production = numberValue(kpis.production_net?.value);
  const ar = recordValue(kpis.open_claims_aging?.value);
  return (
    <main className="ops-shell" data-screen="OpsHome">
      <nav className="ops-nav" aria-label="Operations">
        <a href="/huddle">Huddle</a>
        <a href="/dashboard">KPIs</a>
        <a href="/chat">Agent</a>
        <a href="/reports">Reports</a>
        <a href="/inventory">Inventory</a>
        <a href="/inbound">Inbound</a>
        <a href="/payroll">Payroll</a>
      </nav>

      <section className="ops-center" data-screen="KPIWall">
        <header className="ops-header">
          <p className="surface-eyebrow">Ops Cockpit</p>
          <h1>Location wall</h1>
        </header>
        <div className="ops-metric-grid">
          <MetricCell label="Net production" source={kpis.production_net} value={formatMoney(production)} />
          <MetricCell
            label="Collection rate"
            source={kpis.collection_rate}
            value={formatPercent(collectionRate)}
          />
          <MetricCell label="Open claims 60+" source={kpis.open_claims_aging} value={formatMoney((ar["61-90"] ?? 0) + (ar["90+"] ?? 0))} />
        </div>
        <section className="command-strip" data-screen="CommandPalette">
          <span>Cmd K</span>
          <p>Ask why a location is down, then open the cited Open Dental claim rows.</p>
        </section>
      </section>

      <aside className="ops-context" data-screen="AnswerPanel">
        <p className="surface-eyebrow">Payroll Preview Gate</p>
        <strong>{state.payroll.configured ? "Gusto demo connected" : "Waiting for Gusto"}</strong>
        <p>{state.payroll.honest_dialog}</p>
        <dl className="ops-source-list">
          <div>
            <dt>Employees</dt>
            <dd className="tabular-nums">{state.payroll.employees.length}</dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>Gusto demo API</dd>
          </div>
          <div>
            <dt>Posting</dt>
            <dd>HITL + QBO export only</dd>
          </div>
        </dl>
      </aside>
    </main>
  );
}

function OpsState({ detail, title }: { detail: string; title: string }) {
  return (
    <main className="ops-shell">
      <section className="surface-state">
        <p className="surface-eyebrow">Ops Cockpit</p>
        <h1>{title}</h1>
        <p>{detail}</p>
      </section>
    </main>
  );
}

function MetricCell({
  label,
  source,
  value
}: {
  label: string;
  source: KpiDatum | undefined;
  value: string;
}) {
  return (
    <article className="ops-metric-cell">
      <span>{label}</span>
      <strong className="tabular-nums">{value}</strong>
      <p>{source?.source_query ?? "Source query not returned"}</p>
    </article>
  );
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`${path} returned ${response.status}`);
  }
  return (await response.json()) as T;
}

function numberValue(value: KpiDatum["value"] | undefined) {
  return typeof value === "number" ? value : 0;
}

function recordValue(value: KpiDatum["value"] | undefined) {
  return typeof value === "object" && value !== null ? value : {};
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
