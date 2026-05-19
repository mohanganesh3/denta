import { NextResponse } from "next/server";

import { authorizationHeaders } from "../../_auth";

type CopilotMode = "approval" | "claimBatchAppeal" | "claimBatchPost" | "read" | "scheduling";

type ProactiveCommand = {
  message: string;
  mode: CopilotMode;
};

type ProactiveMessage = {
  body: string;
  command?: ProactiveCommand;
  cta?: string;
  id: string;
  title: string;
};

type DashboardContext = {
  patient_count: number;
  production_goal_cents: number;
  production_scheduled_cents: number;
  schedule_gaps: Array<{ estimated_production_cents: number }>;
};

type ClaimRow = {
  amount_cents: number;
  paid_cents: number;
};

type ClaimsResponse = {
  claims?: ClaimRow[];
};

type RecallRow = {
  patient_name: string;
  score: number;
  value_cents: number;
};

type RecallResponse = {
  recalls?: RecallRow[];
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const currentPath = url.searchParams.get("currentPath") ?? "/dashboard";
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const headers = await authorizationHeaders(request);

  try {
    const [dashboard, deniedClaims, readyClaims, recall] = await Promise.all([
      readUpstream<DashboardContext>(`${upstreamBase}/api/kpis/dashboard`, headers),
      readUpstream<ClaimsResponse>(`${upstreamBase}/api/workbench/claims?status=denied`, headers),
      readUpstream<ClaimsResponse>(`${upstreamBase}/api/workbench/claims?status=ready`, headers),
      readUpstream<RecallResponse>(`${upstreamBase}/api/workbench/recall?horizon=due`, headers)
    ]);
    return NextResponse.json({
      messages: buildMessages(currentPath, dashboard, deniedClaims, readyClaims, recall)
    });
  } catch {
    return NextResponse.json({ messages: [] }, { status: 200 });
  }
}

async function readUpstream<T>(url: string, headers: HeadersInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", headers });
  if (!response.ok) {
    throw new Error(`upstream failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

function buildMessages(
  currentPath: string,
  dashboard: DashboardContext,
  deniedClaims: ClaimsResponse,
  readyClaims: ClaimsResponse,
  recall: RecallResponse
): ProactiveMessage[] {
  const denied = deniedClaims.claims ?? [];
  const ready = readyClaims.claims ?? [];
  const recalls = recall.recalls ?? [];
  const gapCents = Math.max(dashboard.production_goal_cents - dashboard.production_scheduled_cents, 0);
  const fillableCents = dashboard.schedule_gaps.reduce((total, gap) => total + gap.estimated_production_cents, 0);
  const deniedCents = claimBalance(denied);
  const readyCents = claimBalance(ready);
  const recallCents = Math.round(recalls.reduce((total, item) => total + item.value_cents, 0) * 0.6);
  const topRecall = recalls[0];

  if (currentPath === "/schedule") {
    return [
      {
        body: `${dashboard.schedule_gaps.length} bookable gaps could recover about ${money(fillableCents)} today.`,
        command: { message: "Fill schedule gaps with recall patients", mode: "scheduling" },
        cta: "Find fill patients",
        id: "schedule-gaps",
        title: "Open chair time"
      }
    ];
  }
  if (currentPath === "/claims") {
    return [
      {
        body: `${denied.length} denied claims have ${money(deniedCents)} still at risk.`,
        command: { message: "Appeal the denied Delta Dental claims", mode: "claimBatchAppeal" },
        cta: "Draft appeals",
        id: "claims-denied",
        title: "Denied claim recovery"
      },
      {
        body: `${ready.length} ready claims total ${money(readyCents)}.`,
        command: { message: "Post all ready claims", mode: "claimBatchPost" },
        cta: "Post ready claims",
        id: "claims-ready",
        title: "Ready to submit"
      }
    ];
  }
  if (currentPath === "/recall") {
    return [
      {
        body: `${recalls.length} patients are due. Booking 60% would protect about ${money(recallCents)} in production.`,
        command: { message: "Call recall patients for this week's gaps", mode: "scheduling" },
        cta: "Call top recalls",
        id: "recall-due",
        title: "Recall revenue"
      }
    ];
  }
  if (currentPath === "/reports") {
    return [
      {
        body: `Today has ${money(dashboard.production_scheduled_cents)} scheduled production across ${dashboard.patient_count} patients.`,
        command: { message: "Generate today's daysheet", mode: "read" },
        cta: "Generate daysheet",
        id: "reports-daysheet",
        title: "End-of-day prep"
      }
    ];
  }
  if (currentPath === "/inventory") {
    return [
      {
        body: "I do not have live inventory counts yet. I can use QuickBooks vendor spend to draft a reorder preview.",
        command: { message: "Explain inventory preview", mode: "read" },
        cta: "Show preview",
        id: "inventory-preview",
        title: "Pipeline preview"
      }
    ];
  }
  if (currentPath === "/payroll") {
    return [
      {
        body: "Payroll posting is gated until production Gusto approval. I can prepare the dental-aware compensation preview.",
        command: { message: "Explain payroll gate", mode: "read" },
        cta: "Show preview",
        id: "payroll-preview",
        title: "Pipeline preview"
      }
    ];
  }
  return [
    {
      body:
        gapCents > 0
          ? `You are ${money(gapCents)} below target. The schedule has about ${money(fillableCents)} in bookable gaps.`
          : `You are at pace today. The schedule still has about ${money(fillableCents)} in fillable chair time.`,
      command: { message: "Fill schedule gaps with recall patients", mode: "scheduling" },
      cta: "Fill gaps",
      id: "dashboard-gap",
      title: "Production gap"
    },
    {
      body: `${denied.length} denied claims represent ${money(deniedCents)} still recoverable.`,
      command: { message: "Appeal the denied Delta Dental claims", mode: "claimBatchAppeal" },
      cta: "Draft appeals",
      id: "dashboard-denied",
      title: "Claims money at risk"
    },
    {
      body: topRecall
        ? `${topRecall.patient_name} is the top recall candidate. Booking due recalls at 60% protects about ${money(recallCents)}.`
        : "No due recall candidates were returned for this practice.",
      command: { message: "Call recall patients for this week's gaps", mode: "scheduling" },
      cta: "Call top recalls",
      id: "dashboard-recall",
      title: "Recall opportunity"
    }
  ];
}

function claimBalance(claims: ClaimRow[]) {
  return claims.reduce((total, claim) => total + Math.max(claim.amount_cents - claim.paid_cents, 0), 0);
}

function money(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency"
  }).format(value / 100);
}
