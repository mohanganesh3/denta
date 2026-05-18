"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Button, EmptyState, LoadingSkeleton } from "@denta/ui";

import { ProductPageShell } from "../../ProductPageShell";
import styles from "./ProviderDetailClient.module.css";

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

export default function ProviderDetailClient({ providerId }: { providerId: string }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ProviderDetailSurface providerId={providerId} />
    </QueryClientProvider>
  );
}

function ProviderDetailSurface({ providerId }: { providerId: string }) {
  const providers = useQuery({
    queryKey: ["provider-scorecards", "mtd"],
    queryFn: () => fetchJson<ProviderResponse>("/api/kpis/provider-scorecards?range=mtd"),
    retry: false
  });
  const summary = useQuery({
    queryKey: ["provider-summary", providerId, "mtd"],
    queryFn: () => fetchJson<SummaryResponse>(`/api/kpis/summary?range=mtd&provider_id=${providerId}`),
    retry: false
  });

  const provider = providers.data?.providers.find((row) => row.provider_id === providerId);
  const description = provider
    ? `${provider.full_name} scorecard from appointment, procedure, and ledger rows.`
    : "Provider scorecard from appointment, procedure, and ledger rows.";

  return (
    <ProductPageShell currentPath="/dashboard" description={description} title="Provider Scorecard">
      {providers.isLoading || summary.isLoading ? <LoadingSkeleton rows={7} /> : null}
      {providers.isError || summary.isError ? (
        <EmptyState
          title="Provider scorecard could not load"
          detail="The provider drilldown needs the authenticated KPI API and seeded practice database."
          action={
            <Button onClick={() => void Promise.all([providers.refetch(), summary.refetch()])}>
              Retry scorecard
            </Button>
          }
        />
      ) : null}
      {!providers.isLoading && !providers.isError && !provider ? (
        <EmptyState
          title="Provider not found"
          detail="That provider is not present in the current tenant scorecard response."
          action={
            <Button href="/dashboard" intent="secondary">
              Back to dashboard
            </Button>
          }
        />
      ) : null}
      {provider && summary.data ? <ProviderContent provider={provider} summary={summary.data} /> : null}
    </ProductPageShell>
  );
}

function ProviderContent({
  provider,
  summary
}: {
  provider: ProviderScorecard;
  summary: SummaryResponse;
}) {
  const collectionRate = numericValue(summary.kpis.collection_rate?.value);
  const production = numericValue(summary.kpis.production_net?.value) || provider.production_cents;
  const caseAcceptance = numericValue(summary.kpis.case_acceptance?.value);
  const hygieneReappointment = numericValue(summary.kpis.hygiene_reappointment_rate?.value);

  return (
    <section className={styles.surface} aria-label={`${provider.full_name} scorecard`}>
      <header className={styles.hero}>
        <div>
          <p>{provider.provider_type}</p>
          <h2>{provider.full_name}</h2>
        </div>
        <Button href="/dashboard" intent="secondary" size="sm">
          Back to dashboard
        </Button>
      </header>

      <section className={styles.metrics} aria-label="Provider KPI summary">
        <MetricCard
          label="Net production"
          source={summary.kpis.production_net?.source_query ?? "procedures joined to ledger writeoffs"}
          value={formatMoney(production)}
        />
        <MetricCard
          label="Collection rate"
          source={summary.kpis.collection_rate?.source_query ?? "ledger payment rows divided by production"}
          value={formatPercent(collectionRate)}
        />
        <MetricCard
          label="Production / hour"
          source="procedures divided by scheduled chair hours"
          value={formatMoney(provider.production_per_hour_cents)}
        />
        <MetricCard
          label="Production / visit"
          source="procedures divided by completed visits"
          value={formatMoney(provider.production_per_visit_cents)}
        />
      </section>

      <section className={styles.panel}>
        <h3>Operating readout</h3>
        <div className={styles.rows}>
          <ScoreRow label="Visits this month" value={`${provider.visits}`} />
          <ScoreRow label="Hourly target" value={formatMoney(provider.target_cents_per_hour)} />
          <ScoreRow
            label="Case acceptance"
            value={caseAcceptance > 0 ? formatPercent(caseAcceptance) : "No presented plans in range"}
          />
          <ScoreRow
            label="Hygiene reappointment"
            value={
              hygieneReappointment > 0
                ? formatPercent(hygieneReappointment)
                : provider.provider_type === "hygienist"
                  ? "No qualifying hygiene recall rows"
                  : "Not a hygiene provider metric"
            }
          />
        </div>
      </section>

      <section className={styles.panel}>
        <h3>Source trail</h3>
        <p>
          Scorecard values are tenant-scoped and generated from the KPI API. Numerical answers in
          Copilot should cite these same source bindings before recommending provider-level action.
        </p>
        <code>{summary.kpis.production_net?.source_query ?? "provider filtered KPI summary"}</code>
      </section>
    </section>
  );
}

function MetricCard({ label, source, value }: { label: string; source: string; value: string }) {
  return (
    <article className={styles.metric}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{source}</small>
    </article>
  );
}

function ScoreRow({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.scoreRow}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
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
