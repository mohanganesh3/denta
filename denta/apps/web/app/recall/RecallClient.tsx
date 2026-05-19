"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Button, EmptyState, LoadingSkeleton, ProductShell } from "@denta/ui";
import { useMemo, useState } from "react";

import {
  PracticeCopilot,
  sendCopilotCommand
} from "../PracticeCopilot";
import { productNavItems, useIntegrationStatuses } from "../ProductPageShell";
import styles from "./RecallClient.module.css";

type Horizon = "due" | "next_30" | "treatment";

type RecallFactor = {
  label: string;
  source: string;
  value: string;
};

type RecallRow = {
  confidence: string;
  due_at: string;
  factors: RecallFactor[];
  id: string;
  insurance: string | null;
  last_touch_days: number;
  last_visit: string | null;
  patient_id: string;
  patient_name: string;
  score: number;
  source_query: string;
  status: string;
  value_cents: number;
};

type RecallResponse = {
  recalls: RecallRow[];
  source_query: string;
};

const queryClient = new QueryClient();

export function RecallClient() {
  return (
    <QueryClientProvider client={queryClient}>
      <RecallSurface />
    </QueryClientProvider>
  );
}

function RecallSurface() {
  const statuses = useIntegrationStatuses();
  const [horizon, setHorizon] = useState<Horizon>("due");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<RecallRow | null>(null);
  const recalls = useQuery({
    queryFn: () => fetchJson<RecallResponse>(`/api/workbench/recall?horizon=${horizon}`),
    queryKey: ["workbench-recall", horizon]
  });
  const rows = useMemo(() => recalls.data?.recalls ?? [], [recalls.data?.recalls]);
  const selected = rows.find((row) => selectedIds.has(row.id)) ?? rows[0] ?? null;
  const totalOpportunity = rows.reduce((total, row) => total + row.value_cents, 0);
  const bookableOpportunity = Math.round(totalOpportunity * 0.6);
  const topCandidate = rows[0] ?? null;

  return (
    <ProductShell
      currentPath="/recall"
      navItems={productNavItems}
      statuses={statuses}
      copilot={
        <PracticeCopilot
          context="Recall patients are scored from due date, unscheduled value, insurance, last visit, and last touch."
          currentPath="/recall"
          selectedResourceId={selected?.id ?? null}
          selectedResourceLabel={selected?.patient_name ?? null}
        />
      }
    >
      <section className={styles.surface} data-screen="RecallWorkbench">
        <header className={styles.header}>
          <div>
            <nav aria-label="Breadcrumb">Practice / Recall</nav>
            <h1>Recall — {rows.length} patients due</h1>
            <p>Prioritized outreach by treatment value, due date, insurance context, and last touch.</p>
          </div>
          <Button
            onClick={() =>
              sendCopilotCommand({ message: "/schedule fill-gaps", mode: "scheduling" })
            }
            size="sm"
          >
            Fill next schedule gap
          </Button>
        </header>

        <section className={styles.opportunityPanel} aria-label="Recall revenue opportunity">
          <div>
            <span>Revenue opportunity</span>
            <strong className={styles.num}>{formatMoney(totalOpportunity)}</strong>
            <small>{rows.length} due patients with unscheduled treatment</small>
          </div>
          <div>
            <span>If 60% book</span>
            <strong className={styles.num}>{formatMoney(bookableOpportunity)}</strong>
            <small>conservative production recovery</small>
          </div>
          <div>
            <span>Top candidate</span>
            <strong>{topCandidate?.patient_name ?? "No patient selected"}</strong>
            <small>
              {topCandidate
                ? `${formatMoney(topCandidate.value_cents)} treatment value, ${(topCandidate.score * 100).toFixed(0)}% score`
                : "Load recall rows to rank outreach"}
            </small>
          </div>
          <div className={styles.actions}>
            <Button
              onClick={() =>
                sendCopilotCommand({
                  message: "Call the top 10 recall patients for this week's gaps",
                  mode: "scheduling"
                })
              }
              size="sm"
            >
              Call top 10
            </Button>
            <Button
              intent="secondary"
              onClick={() =>
                sendCopilotCommand({
                  message: "Find recall patients for today's open schedule gaps",
                  mode: "scheduling"
                })
              }
              size="sm"
            >
              Match to gaps
            </Button>
          </div>
        </section>

        <section aria-label="Recall filters" className={styles.tabs}>
          {[
            ["due", "Due now"],
            ["next_30", "Next 30d"],
            ["treatment", "Unscheduled treatment"]
          ].map(([value, label]) => (
            <button
              aria-pressed={horizon === value}
              className={styles.tab}
              key={value}
              onClick={() => setHorizon(value as Horizon)}
              type="button"
            >
              {label}
            </button>
          ))}
        </section>

        {selectedIds.size > 0 ? (
          <section className={styles.selectedBar}>
            <strong>{selectedIds.size} recall patients selected</strong>
            <div className={styles.actions}>
              <Button
                onClick={() =>
                  sendCopilotCommand({
                    message: "/schedule fill-gaps",
                    mode: "scheduling",
                    resourceId: selected?.id ?? null
                  })
                }
                size="sm"
              >
                Fill a gap
              </Button>
              <Button
                intent="secondary"
                onClick={() => {
                  if (selected) {
                    sendCopilotCommand({
                      message: `assign recall ${selected.id}`,
                      mode: "approval"
                    });
                  }
                }}
                size="sm"
              >
                Assign to front desk
              </Button>
              <Button href="/voice" intent="secondary" size="sm">
                Run outbound block
              </Button>
            </div>
          </section>
        ) : null}

        {recalls.isLoading ? <LoadingSkeleton rows={6} /> : null}
        {recalls.isError ? (
          <EmptyState
            action={<Button onClick={() => void recalls.refetch()}>Retry</Button>}
            detail="Check the recall workbench API and retry."
            title="Recall rows could not load"
          />
        ) : null}

        {recalls.data ? (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Select</th>
                    <th>Score</th>
                    <th>Patient</th>
                    <th>Due date</th>
                    <th>Last visit</th>
                    <th>Value</th>
                    <th>Confidence</th>
                    <th>Last touch</th>
                    <th>Insurance</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr data-source-row={`recall:${row.id}`} key={row.id}>
                      <td>
                        <input
                          aria-label={`Select recall ${row.patient_name}`}
                          checked={selectedIds.has(row.id)}
                          onChange={() => setSelectedIds(toggleSet(selectedIds, row.id))}
                          type="checkbox"
                        />
                      </td>
                      <td className={styles.scoreCell}>
                        <button className={styles.rowButton} onClick={() => setDetail(row)} type="button">
                          {row.score.toFixed(2)}
                        </button>
                        <span style={{ width: `${Math.round(row.score * 100)}%` }} />
                      </td>
                      <td>
                        <button className={styles.rowButton} onClick={() => setDetail(row)} type="button">
                          {row.patient_name}
                        </button>
                      </td>
                      <td className={styles.num}>{shortDate(row.due_at)}</td>
                      <td className={styles.num}>{shortDate(row.last_visit)}</td>
                      <td className={styles.num}>{formatMoney(row.value_cents)}</td>
                      <td>{titleCase(row.confidence)}</td>
                      <td className={styles.num}>{row.last_touch_days}d ago</td>
                      <td>{row.insurance ?? "Self-pay or not recorded"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 ? (
              <EmptyState
                detail="Change the due window or confirm recall sync status."
                title="No recall patients match this view"
              />
            ) : null}
            {detail ? <ScoreInspector recall={detail} /> : null}
          </>
        ) : null}
      </section>
    </ProductShell>
  );
}

function ScoreInspector({ recall }: { recall: RecallRow }) {
  return (
    <section className={styles.inspector} data-screen="ScoreInspector">
      <div>
        <p className={styles.meta}>Score inspector</p>
        <h2>{recall.patient_name}</h2>
        <p>Why this patient is a strong outreach candidate.</p>
      </div>
      <div className={styles.factorGrid}>
        {recall.factors.map((factor) => (
          <article className={styles.factor} key={factor.label}>
            <strong>{factor.label}</strong>
            <span>{factor.value}</span>
            <small>{factor.source}</small>
          </article>
        ))}
      </div>
    </section>
  );
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Request failed with ${response.status}`);
  }
  return (await response.json()) as T;
}

function toggleSet(values: Set<string>, value: string): Set<string> {
  const next = new Set(values);
  if (next.has(value)) {
    next.delete(value);
  } else {
    next.add(value);
  }
  return next;
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}

function shortDate(value: string | null) {
  if (!value) {
    return "none";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  }).format(new Date(value));
}

function titleCase(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}
