"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { useState } from "react";

type PrimitiveValue = number | string | Record<string, number>;

type KpiDatum = {
  value: PrimitiveValue;
  target: string;
  delta_vs_prior_period: number | null;
  last_updated: string;
  source_query: string;
};

type SummaryResponse = {
  range: string;
  kpis: Record<string, KpiDatum>;
};

type ProviderScorecard = {
  provider_id: string;
  full_name: string;
  provider_type: string;
  production_cents: number;
  visits: number;
  production_per_visit_cents: number;
  production_per_hour_cents: number;
  target_cents_per_hour: number;
};

type ProviderResponse = {
  range: string;
  providers: ProviderScorecard[];
};

const queryClient = new QueryClient();

export default function DashboardClient() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardSurface />
    </QueryClientProvider>
  );
}

function DashboardSurface() {
  const summary = useQuery({
    queryKey: ["kpi-summary", "ytd"],
    queryFn: () => fetchJson<SummaryResponse>("/api/kpis/summary?range=ytd"),
    retry: false
  });
  const providers = useQuery({
    queryKey: ["provider-scorecards", "ytd"],
    queryFn: () => fetchJson<ProviderResponse>("/api/kpis/provider-scorecards?range=ytd"),
    retry: false
  });
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");

  if (summary.isLoading || providers.isLoading) {
    return <DashboardState title="Loading practice metrics" detail="Reading KPI rows from the API." />;
  }

  if (summary.isError || providers.isError) {
    return (
      <DashboardState
        title="KPI service is unavailable"
        detail="The dashboard is waiting for the practice data API to return."
      />
    );
  }

  const kpis = summary.data?.kpis ?? {};
  const scorecards = providers.data?.providers ?? [];
  if (Object.keys(kpis).length === 0 || scorecards.length === 0) {
    return (
      <DashboardState
        title="No KPI rows returned"
        detail="Seed the practice database, then refresh this workspace."
      />
    );
  }

  const arRows = arTableRows(kpis.ar_aging?.value);
  const sortedArRows = [...arRows].sort((left, right) =>
    sortDirection === "desc" ? right.value - left.value : left.value - right.value
  );
  const splitRows = splitChartRows(kpis.doctor_hygiene_split?.value);

  return (
    <main className="dashboard-shell">
      <header className="dashboard-topbar">
        <div>
          <p className="product-eyebrow">North Park Dental</p>
          <h1 className="dashboard-title">Practice command center</h1>
        </div>
        <a className="chat-launch" href="/chat" aria-label="Open chat panel">
          Cmd K
        </a>
      </header>

      <section className="kpi-grid" aria-label="KPI summary">
        <KpiStat title="Net production" datum={kpis.production_net} formatter={formatMoney} />
        <KpiStat title="Collection rate" datum={kpis.collection_rate} formatter={formatPercent} />
        <KpiStat title="Overhead" datum={kpis.overhead_percent} formatter={formatPercent} />
        <KpiStat title="Case acceptance" datum={kpis.case_acceptance} formatter={formatPercent} />
        <KpiStat title="New patients" datum={kpis.new_patients} formatter={formatInteger} />
        <KpiStat
          title="Active patients"
          datum={kpis.active_patient_count}
          formatter={formatInteger}
        />
      </section>

      <section className="dashboard-grid">
        <div className="dashboard-panel chart-panel">
          <div className="panel-heading">
            <p className="product-eyebrow">Production mix</p>
            <h2>Doctor to hygiene split</h2>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={splitRows} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="rgba(14,14,17,0.08)" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis
                axisLine={false}
                domain={[0, 100]}
                tickFormatter={(value) => `${value}%`}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(15,107,92,0.08)" }}
                formatter={(value) => [`${Number(value ?? 0).toFixed(1)}%`, "Share"]}
              />
              <Bar
                dataKey="value"
                fill="#0F6B5C"
                isAnimationActive={false}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="dashboard-panel">
          <div className="panel-heading">
            <p className="product-eyebrow">Provider scorecards</p>
            <h2>Production by provider</h2>
          </div>
          <div className="provider-list">
            {scorecards.slice(0, 5).map((provider) => (
              <article className="provider-row" key={provider.provider_id}>
                <div>
                  <strong>{provider.full_name}</strong>
                  <span>{provider.provider_type}</span>
                </div>
                <div className="tabular-nums provider-metrics">
                  <span>{formatMoney(provider.production_cents)}</span>
                  <span>{formatMoney(provider.production_per_hour_cents)} / hr</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="dashboard-panel">
        <div className="panel-heading table-heading">
          <div>
            <p className="product-eyebrow">Revenue cycle</p>
            <h2>AR aging</h2>
          </div>
          <button
            className="sort-button"
            onClick={() => setSortDirection(sortDirection === "desc" ? "asc" : "desc")}
            type="button"
          >
            Sort {sortDirection === "desc" ? "high to low" : "low to high"}
          </button>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Bucket</th>
              <th>Share</th>
              <th>Target</th>
            </tr>
          </thead>
          <tbody>
            {sortedArRows.map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td className="tabular-nums">{formatPercent(row.value / 100)}</td>
                <td className="tabular-nums">{row.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

function KpiStat({
  datum,
  formatter,
  title
}: {
  datum: KpiDatum | undefined;
  formatter: (value: number) => string;
  title: string;
}) {
  const value = numericValue(datum?.value);
  const delta = datum?.delta_vs_prior_period ?? null;
  return (
    <article className="kpi-card">
      <span>{title}</span>
      <strong className="tabular-nums">{formatter(value)}</strong>
      <p>
        Target {datum?.target ?? "not set"} ·{" "}
        <span className={delta === null || delta < 0 ? "delta-muted" : "delta-positive"}>
          {delta === null ? "new period" : formatSignedPercent(delta)}
        </span>
      </p>
    </article>
  );
}

function DashboardState({ detail, title }: { detail: string; title: string }) {
  return (
    <main className="dashboard-shell">
      <section className="dashboard-state">
        <p className="product-eyebrow">Workspace</p>
        <h1>{title}</h1>
        <p>{detail}</p>
      </section>
    </main>
  );
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Request failed with ${response.status}`);
  }
  return (await response.json()) as T;
}

function numericValue(value: PrimitiveValue | undefined): number {
  return typeof value === "number" ? value : 0;
}

function splitChartRows(value: PrimitiveValue | undefined) {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.entries(value).map(([name, share]) => ({
    name: name === "doctor" ? "Doctor" : "Hygiene",
    value: Number((share * 100).toFixed(1))
  }));
}

function arTableRows(value: PrimitiveValue | undefined) {
  const targets: Record<string, string> = {
    "0-30": "55%",
    "31-60": "22%",
    "61-90": "12%",
    "90+": "11%"
  };
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return Object.entries(value).map(([name, share]) => ({
    name,
    target: targets[name] ?? "watch",
    value: Number((share * 100).toFixed(2))
  }));
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}

function formatInteger(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatSignedPercent(value: number) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${(value * 100).toFixed(1)}%`;
}
