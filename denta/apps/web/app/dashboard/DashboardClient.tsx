"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Button, EmptyState, LoadingSkeleton, ProductShell } from "@denta/ui";
import type { ReactNode } from "react";
import { useState } from "react";

import { PracticeCopilot, sendCopilotCommand } from "../PracticeCopilot";
import { productNavItems, useIntegrationStatuses } from "../ProductPageShell";
import styles from "./DashboardClient.module.css";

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

type ClaimWorkbenchRow = {
  id: string;
  claim_number: string;
  patient_name: string;
  provider: string | null;
  carrier: string | null;
  amount_cents: number;
  paid_cents: number;
  status: string;
  age_days: number | null;
  line_count: number;
};

type ClaimWorkbenchResponse = {
  claims: ClaimWorkbenchRow[];
  source_query: string;
};

type RecallWorkbenchRow = {
  id: string;
  patient_id: string;
  patient_name: string;
  value_cents: number;
  score: number;
  confidence: string;
  last_touch_days: number;
  status: string;
};

type RecallWorkbenchResponse = {
  recalls: RecallWorkbenchRow[];
  source_query: string;
};

type DashboardTrendPoint = {
  date: string;
  production_cents: number;
  target_cents: number;
  source_query: string;
};

type DashboardScheduleGap = {
  starts_at: string;
  operatory: string;
  duration_min: number;
  kind: string;
  estimated_production_cents: number;
  source_query: string;
};

type DashboardWeekDay = {
  date: string;
  label: string;
  production_cents: number;
  target_cents: number;
  source_query: string;
};

type DashboardContext = {
  date: string;
  patient_count: number;
  new_patient_count: number;
  no_show_count: number;
  production_scheduled_cents: number;
  production_goal_cents: number;
  trend: DashboardTrendPoint[];
  schedule_gaps: DashboardScheduleGap[];
  week: DashboardWeekDay[];
};

const queryClient = new QueryClient();

const ranges = [
  { label: "MTD", value: "mtd" },
  { label: "QTD", value: "qtd" },
  { label: "YTD", value: "ytd" }
] as const;

type DashboardRange = (typeof ranges)[number]["value"];

export default function DashboardClient() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardSurface />
    </QueryClientProvider>
  );
}

function DashboardSurface() {
  const [selectedRange, setSelectedRange] = useState<DashboardRange>("mtd");
  const summary = useQuery({
    queryKey: ["kpi-summary", selectedRange],
    queryFn: () => fetchJson<SummaryResponse>(`/api/kpis/summary?range=${selectedRange}`),
    retry: false
  });
  const providers = useQuery({
    queryKey: ["provider-scorecards", selectedRange],
    queryFn: () => fetchJson<ProviderResponse>(`/api/kpis/provider-scorecards?range=${selectedRange}`),
    retry: false
  });
  const dashboard = useQuery({
    queryKey: ["dashboard-context"],
    queryFn: () => fetchJson<DashboardContext>("/api/kpis/dashboard"),
    retry: false
  });
  const deniedClaims = useQuery({
    queryKey: ["dashboard-denied-claims"],
    queryFn: () => fetchJson<ClaimWorkbenchResponse>("/api/workbench/claims?status=denied"),
    retry: false
  });
  const readyClaims = useQuery({
    queryKey: ["dashboard-ready-claims"],
    queryFn: () => fetchJson<ClaimWorkbenchResponse>("/api/workbench/claims?status=ready"),
    retry: false
  });
  const recall = useQuery({
    queryKey: ["dashboard-recall"],
    queryFn: () => fetchJson<RecallWorkbenchResponse>("/api/workbench/recall?horizon=due"),
    retry: false
  });

  const isLoading =
    summary.isLoading ||
    providers.isLoading ||
    dashboard.isLoading ||
    deniedClaims.isLoading ||
    readyClaims.isLoading ||
    recall.isLoading;
  const isError =
    summary.isError ||
    providers.isError ||
    dashboard.isError ||
    deniedClaims.isError ||
    readyClaims.isError ||
    recall.isError;

  if (isLoading) {
    return (
      <DashboardFrame context="Loading dashboard context">
        <LoadingSkeleton rows={8} />
      </DashboardFrame>
    );
  }

  if (isError || !summary.data || !providers.data || !dashboard.data) {
    return (
      <DashboardFrame context="Dashboard data needs the KPI API">
        <EmptyState
          title="Dashboard metrics could not load"
          detail="The shell is ready, but this page needs the authenticated KPI API and seeded practice database before it can render numbers."
          action={
            <Button
              onClick={() =>
                void Promise.all([
                  summary.refetch(),
                  providers.refetch(),
                  dashboard.refetch(),
                  deniedClaims.refetch(),
                  readyClaims.refetch(),
                  recall.refetch()
                ])
              }
            >
              Retry
            </Button>
          }
        />
      </DashboardFrame>
    );
  }

  const kpis = summary.data.kpis;
  if (Object.keys(kpis).length === 0 && providers.data.providers.length === 0) {
    return (
      <DashboardFrame context="No KPI rows returned from the current practice filters">
        <EmptyState
          title="No KPI rows returned"
          detail="The KPI API responded, but the current range did not return production, collection, or provider rows."
          action={
            <Button
              onClick={() =>
                void Promise.all([
                  summary.refetch(),
                  providers.refetch(),
                  dashboard.refetch(),
                  deniedClaims.refetch(),
                  readyClaims.refetch(),
                  recall.refetch()
                ])
              }
            >
              Retry
            </Button>
          }
        />
      </DashboardFrame>
    );
  }

  const context = dashboard.data;
  const productionActual = context.production_scheduled_cents;
  const productionGoal = context.production_goal_cents;
  const productionProgress = progress(productionActual, productionGoal);
  const collectionRate = numericValue(kpis.collection_rate?.value);
  const openClaims = recordValue(kpis.open_claims_aging?.value);
  const arAging = recordValue(kpis.ar_aging?.value);
  const openClaimsTotal = Object.values(openClaims).reduce((total, amount) => total + amount, 0);
  const overSixty = (openClaims["61-90"] ?? 0) + (openClaims["90+"] ?? 0);
  const gapToClose = Math.max(productionGoal - productionActual, 0);
  const aheadOfTarget = Math.max(productionActual - productionGoal, 0);
  const deniedClaimRows = deniedClaims.data?.claims ?? [];
  const readyClaimRows = readyClaims.data?.claims ?? [];
  const recallRows = recall.data?.recalls ?? [];
  const deniedTotal = deniedClaimRows.reduce((total, claim) => total + Math.max(claim.amount_cents - claim.paid_cents, 0), 0);
  const deniedOverSixty = deniedClaimRows.filter((claim) => (claim.age_days ?? 0) >= 60).length;
  const gapPotential = context.schedule_gaps.reduce((total, item) => total + item.estimated_production_cents, 0);
  const recallOpportunity = recallRows.reduce((total, item) => total + item.value_cents, 0);
  const topRecall = recallRows[0];

  return (
    <DashboardFrame
      context={
        gapToClose > 0
          ? `Production gap is ${formatMoney(gapToClose)}. I found schedule gaps worth about ${formatMoney(gapPotential)} if filled.`
          : `Production is ${formatMoney(aheadOfTarget)} ahead of target. I can explain what drove it.`
      }
    >
      <section className={styles.dashboard} aria-label="Dashboard">
        <header className={styles.header}>
          <div>
            <nav aria-label="Breadcrumb">Practice / Dashboard</nav>
            <h1>Good morning, Sara.</h1>
            <p>{formatLongDate(context.date)}. Here&apos;s what matters.</p>
          </div>
          <div className={styles.headerActions}>
            <div className={styles.rangePicker} aria-label="Date range">
              {ranges.map((range) => (
                <button
                  aria-pressed={selectedRange === range.value}
                  key={range.value}
                  onClick={() => setSelectedRange(range.value)}
                  type="button"
                >
                  {range.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        <section className={styles.moneyPanel} aria-label="Your money">
          <div className={styles.sectionLabel}>Your money</div>
          <div className={styles.moneyMetrics}>
            <MoneyMetric
              label="Produced"
              value={formatMoney(productionActual)}
              detail={`of ${formatMoney(productionGoal)} target`}
              source="Scheduled procedures and provider targets"
            />
            <MoneyMetric
              label="Collected"
              value={formatPercent(collectionRate)}
              detail={`target ${kpis.collection_rate?.target ?? "98-103%"}`}
              source="Collections compared with net production"
            />
            <MoneyMetric
              emphasized
              label={gapToClose > 0 ? "Gap to close" : "Ahead today"}
              value={formatMoney(gapToClose > 0 ? gapToClose : aheadOfTarget)}
              detail={gapToClose > 0 ? "recoverable through gaps and claims" : "protect the pace"}
              source="Today production target minus scheduled production"
            />
          </div>
          <div className={styles.progressBlock}>
            <div className={styles.progress} aria-label="Daily production progress">
              <span style={{ width: `${productionProgress}%` }} />
            </div>
            <span>{productionProgress}% of daily target</span>
          </div>
        </section>

        <section className={styles.problemPanel} aria-labelledby="problems-title">
          <div>
            <div className={styles.sectionLabel}>Problems to fix</div>
            <h2 id="problems-title">Agent-ready work, ordered by money at risk</h2>
          </div>
          <div className={styles.problemList}>
            <ProblemRow
              amount={formatMoney(deniedTotal)}
              cta="Draft appeals"
              detail={`${deniedClaimRows.length} denied claims${deniedOverSixty > 0 ? `, ${deniedOverSixty} over 60 days` : ""}`}
              onAction={() =>
                sendCopilotCommand({
                  message: "Appeal the denied Delta Dental claims",
                  mode: "claimBatchAppeal"
                })
              }
              title="Denied claims"
            />
            <ProblemRow
              amount={formatMoney(gapPotential)}
              cta="Find fill patients"
              detail={`${context.schedule_gaps.length} bookable gaps today`}
              onAction={() =>
                sendCopilotCommand({
                  message: "Fill schedule gaps with recall patients",
                  mode: "scheduling"
                })
              }
              title="Open chair time"
            />
            <ProblemRow
              amount={formatMoney(Math.round(recallOpportunity * 0.6))}
              cta="Call top recalls"
              detail={`${recallRows.length} patients due${topRecall ? `, top: ${topRecall.patient_name}` : ""}`}
              onAction={() =>
                sendCopilotCommand({
                  message: "Call recall patients for this week's gaps",
                  mode: "scheduling"
                })
              }
              title="Recall opportunity"
            />
            <ProblemRow
              amount={`${readyClaimRows.length}`}
              cta="Post ready claims"
              detail={`${formatMoney(claimsTotal(readyClaimRows))} waiting for submission`}
              onAction={() =>
                sendCopilotCommand({
                  message: "Post all ready claims",
                  mode: "claimBatchPost"
                })
              }
              title="Claims ready to post"
            />
          </div>
        </section>

        <section className={styles.grid}>
          <section className={styles.panel}>
            <PanelHeading kicker="Provider production" title="Who is carrying today’s pace" />
            <div className={styles.providerList}>
              {providers.data.providers.slice(0, 5).map((provider) => (
                <a className={styles.providerRow} href={`/providers/${provider.provider_id}`} key={provider.provider_id}>
                  <span>
                    <strong>{provider.full_name}</strong>
                    <small>{provider.provider_type}</small>
                  </span>
                  <span className={styles.providerBar} aria-hidden="true">
                    <span style={{ width: `${providerWidth(provider, providers.data.providers)}%` }} />
                  </span>
                  <span className={styles.num}>{formatMoney(provider.production_cents)}</span>
                </a>
              ))}
            </div>
          </section>

          <section className={styles.panel}>
            <PanelHeading kicker="Schedule gaps" title="Open chair time worth filling" />
            <div className={styles.gapList}>
              {context.schedule_gaps.length > 0 ? (
                context.schedule_gaps.slice(0, 4).map((gapRow) => (
                  <a className={styles.gapRow} href="/schedule" key={`${gapRow.operatory}-${gapRow.starts_at}`}>
                    <span className={styles.num}>{formatTime(gapRow.starts_at)}</span>
                    <span>{gapRow.operatory}</span>
                    <span>{gapRow.duration_min}m</span>
                    <span>{gapRow.kind}</span>
                    <span className={styles.num}>~{formatMoney(gapRow.estimated_production_cents)}</span>
                  </a>
                ))
              ) : (
                <EmptyState
                  title="No bookable gaps today"
                  detail="The schedule is fully blocked with source-backed appointments."
                />
              )}
              <Button
                onClick={() =>
                  sendCopilotCommand({
                    message: "Fill schedule gaps with recall patients",
                    mode: "scheduling"
                  })
                }
                size="sm"
              >
                Fill gaps
              </Button>
            </div>
          </section>
        </section>

        <section className={styles.grid}>
          <section className={styles.panel}>
            <PanelHeading kicker="AR aging" title="Where cash is stuck" />
            <BucketList buckets={arAging} mode="share" />
          </section>
          <section className={styles.panel}>
            <PanelHeading kicker="Open claims" title="Insurance money to recover" />
            <div className={styles.claimsSummary}>
              <strong className={styles.num}>{formatMoney(openClaimsTotal)}</strong>
              <span>{formatMoney(overSixty)} over 60 days</span>
              <BucketList buckets={openClaims} mode="money" />
              <Button href="/claims?age=61-90" intent="secondary" size="sm">
                Review claims
              </Button>
            </div>
          </section>
        </section>

        <section className={`${styles.panel} ${styles.trendPanel}`}>
          <PanelHeading kicker="Trajectory" title="Last 30 days against target" />
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={trendRows(context.trend)} margin={{ bottom: 0, left: 0, right: 12, top: 12 }}>
              <CartesianGrid stroke="rgba(0,0,0,0.06)" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={18} />
              <YAxis
                axisLine={false}
                tickFormatter={(value) => formatShortMoney(Number(value) * 100)}
                tickLine={false}
                width={58}
              />
              <Tooltip content={<TrendTooltip />} />
              <Area
                type="monotone"
                dataKey="target"
                stroke="rgba(75,77,82,0.55)"
                fill="rgba(75,77,82,0.06)"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="production"
                stroke="#0d7c66"
                fill="rgba(13,124,102,0.08)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </section>

        <section className={styles.panel}>
          <PanelHeading kicker="This week" title="Production pace" />
          <div className={styles.weekStrip}>
            {context.week.map((day) => (
              <a className={styles.weekDay} href={`/schedule?date=${day.date}`} key={day.date}>
                <span>{day.label}</span>
                <strong className={styles.num}>{formatShortMoney(day.production_cents)}</strong>
                <small>target {formatShortMoney(day.target_cents)}</small>
              </a>
            ))}
          </div>
        </section>
      </section>
    </DashboardFrame>
  );
}

function DashboardFrame({ children, context }: { children: ReactNode; context: string }) {
  const statuses = useIntegrationStatuses();
  return (
    <ProductShell
      currentPath="/dashboard"
      navItems={productNavItems}
      statuses={statuses}
      copilot={
        <PracticeCopilot context={context} currentPath="/dashboard" />
      }
    >
      {children}
    </ProductShell>
  );
}

function MoneyMetric({
  detail,
  emphasized = false,
  label,
  source,
  value
}: {
  detail: string;
  emphasized?: boolean;
  label: string;
  source: string;
  value: string;
}) {
  return (
    <article className={styles.moneyMetric} data-emphasized={emphasized}>
      <span title={source}>{label}</span>
      <strong className={styles.num}>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function ProblemRow({
  amount,
  cta,
  detail,
  onAction,
  title
}: {
  amount: string;
  cta: string;
  detail: string;
  onAction: () => void;
  title: string;
}) {
  return (
    <article className={styles.problemRow}>
      <div className={styles.problemBody}>
        <span>{title}</span>
        <strong className={styles.num}>{amount}</strong>
        <small>{detail}</small>
      </div>
      <Button onClick={onAction} size="sm">
        {cta}
      </Button>
    </article>
  );
}

function PanelHeading({ kicker, title }: { kicker: string; title: string }) {
  return (
    <header className={styles.panelHeading}>
      <span>{kicker}</span>
      <h2>{title}</h2>
    </header>
  );
}

function BucketList({ buckets, mode }: { buckets: Record<string, number>; mode: "money" | "share" }) {
  const maxValue = Math.max(...Object.values(buckets), 1);
  return (
    <div className={styles.bucketList}>
      {Object.entries(buckets).map(([bucket, value]) => (
        <a className={styles.bucketRow} href={`/claims?age=${encodeURIComponent(bucket)}`} key={bucket}>
          <span>{bucket}</span>
          <span className={styles.progress}>
            <span style={{ width: `${Math.max(4, (value / maxValue) * 100)}%` }} />
          </span>
          <strong className={styles.num}>{mode === "money" ? formatMoney(value) : formatPercent(value)}</strong>
        </a>
      ))}
    </div>
  );
}

function TrendTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: TrendRow }> }) {
  if (!active || !payload?.[0]) {
    return null;
  }
  const row = payload[0].payload;
  return (
    <div className={styles.chartTooltip}>
      <strong>{row.date}</strong>
      <span>Production {formatMoney(row.production * 100)}</span>
      <span>Target {formatMoney(row.target * 100)}</span>
      <small>{humanSource(row.source)}</small>
    </div>
  );
}

type TrendRow = {
  date: string;
  label: string;
  production: number;
  source: string;
  target: number;
};

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Request failed with ${response.status}`);
  }
  return (await response.json()) as T;
}

function trendRows(points: DashboardTrendPoint[]): TrendRow[] {
  return points.map((point) => ({
    date: point.date,
    label: point.date.slice(5),
    production: Math.round(point.production_cents / 100),
    source: point.source_query,
    target: Math.round(point.target_cents / 100)
  }));
}

function recordValue(value: PrimitiveValue | undefined): Record<string, number> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, Number(entry)]));
}

function numericValue(value: PrimitiveValue | undefined): number {
  return typeof value === "number" ? value : 0;
}

function progress(actual: number, target: number): number {
  if (target <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((actual / target) * 100)));
}

function providerWidth(provider: ProviderScorecard, providers: ProviderScorecard[]): number {
  const max = Math.max(...providers.map((item) => item.production_cents), 1);
  return Math.max(4, Math.round((provider.production_cents / max) * 100));
}

function claimsTotal(claims: ClaimWorkbenchRow[]): number {
  return claims.reduce((total, claim) => total + Math.max(claim.amount_cents - claim.paid_cents, 0), 0);
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}

function formatShortMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    compactDisplay: "short",
    maximumFractionDigits: 1,
    notation: "compact",
    style: "currency",
    currency: "USD"
  }).format(value / 100);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function humanSource(source: string) {
  if (source.includes("procedures") && source.includes("target")) {
    return "Source: posted procedures and provider targets";
  }
  if (source.includes("appointment")) {
    return "Source: appointment and procedure rows";
  }
  return "Source: practice database";
}

function formatLongDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeZone: "UTC"
  }).format(new Date(`${value}T12:00:00Z`));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC"
  }).format(new Date(value));
}
