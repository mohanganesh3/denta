import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

type KpiPayload = {
  range: string;
  kpis: Record<
    string,
    {
      value: number | Record<string, number>;
      target: string;
      delta_vs_prior_period: number | null;
      last_updated: string;
      source_query: string;
    }
  >;
};

type ProviderPayload = {
  range: string;
  providers: Array<{
    provider_id: string;
    full_name: string;
    provider_type: string;
    production_cents: number;
    visits: number;
    production_per_visit_cents: number;
    production_per_hour_cents: number;
    target_cents_per_hour: number;
  }>;
};

type DashboardPayload = {
  date: string;
  patient_count: number;
  new_patient_count: number;
  no_show_count: number;
  production_scheduled_cents: number;
  production_goal_cents: number;
  schedule_gaps: Array<{
    duration_min: number;
    kind: string;
    operatory: string;
    source_query: string;
    starts_at: string;
  }>;
  trend: Array<{
    date: string;
    production_cents: number;
    source_query: string;
    target_cents: number;
  }>;
  week: Array<{
    date: string;
    label: string;
    production_cents: number;
    source_query: string;
    target_cents: number;
  }>;
};

const source = "select real seeded practice rows";

const summaryPayload: KpiPayload = {
  range: "ytd",
  kpis: {
    active_patient_count: datum(1116, "grow", 0.0618),
    ar_aging: datum({ "0-30": 0.55, "31-60": 0.22, "61-90": 0.12, "90+": 0.11 }, "aging", null),
    case_acceptance: datum(0.8111, "75-80%", 0.04),
    collection_rate: datum(0.99, "98-103%", 0.01),
    doctor_hygiene_split: datum({ doctor: 0.7836, hygiene: 0.2164 }, "75:25", 0.02),
    hygiene_reappointment_rate: datum(0.8486, ">=85%", 0.01),
    new_patients: datum(301, "+10-15% YoY", 0.1),
    no_show_same_day_cancel_rate: datum(0.0611, "<=5%", -0.02),
    open_claims_aging: datum(
      { "0-30": 550000, "31-60": 220000, "61-90": 120000, "90+": 110000 },
      "rebill",
      null
    ),
    overhead_percent: datum(0.62, "<=63%", 0),
    production_net: datum(56420677, "10-15% YoY growth", 0.12),
    production_per_hour_provider: datum(46894.46, "$350-$700+ per hour", 0.08),
    production_per_visit_provider: datum(46993.28, "provider-specific", 0.06),
    schedule_utilization: datum(0.2838, ">=80%", 0.01)
  }
};

const providerPayload: ProviderPayload = {
  range: "ytd",
  providers: [
    provider("p1", "Dr. Maya Patel", "dentist", 18482000, 404, 45747.52, 61280.41, 65000),
    provider("p2", "Dr. Eli Kim", "dentist", 17145000, 392, 43737.24, 58850.42, 65000),
    provider("p3", "Avery Stone RDH", "hygienist", 7023000, 388, 18100.52, 22940.14, 22000),
    provider("p4", "Mara Chen RDH", "hygienist", 6841000, 382, 17908.38, 22120.18, 22000),
    provider("p5", "Nora Singh RDH", "hygienist", 6442000, 371, 17363.88, 21804.2, 22000)
  ]
};

const dashboardPayload: DashboardPayload = {
  date: "2026-05-19",
  new_patient_count: 3,
  no_show_count: 2,
  patient_count: 24,
  production_goal_cents: 920000,
  production_scheduled_cents: 780000,
  schedule_gaps: [
    {
      duration_min: 60,
      kind: "hygiene",
      operatory: "Op 2",
      source_query: "appointments cache gap scan",
      starts_at: "2026-05-19T10:30:00Z"
    },
    {
      duration_min: 45,
      kind: "restorative",
      operatory: "Op 1",
      source_query: "appointments cache gap scan",
      starts_at: "2026-05-19T14:15:00Z"
    }
  ],
  trend: Array.from({ length: 8 }).map((_, index) => ({
    date: `2026-05-${String(12 + index).padStart(2, "0")}`,
    production_cents: 680000 + index * 14000,
    source_query: "procedurelogs daily production",
    target_cents: 760000
  })),
  week: ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label, index) => ({
    date: `2026-05-${String(18 + index).padStart(2, "0")}`,
    label,
    production_cents: index <= 1 ? 780000 + index * 20000 : 0,
    source_query: "appointments week production",
    target_cents: 920000
  }))
};

test("dashboard renders KPI data from API responses", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fulfillDashboard(page, summaryPayload, providerPayload);
  const [summaryResponse] = await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/kpis/summary")),
    page.goto("/dashboard")
  ]);
  const apiBody = (await summaryResponse.json()) as KpiPayload;
  expect(apiBody.kpis.production_net?.value).toBe(56420677);

  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("$7,800 / $9,200")).toBeVisible();
  await expect(page.getByText("Gap -$1,400")).toBeVisible();
  await expect(page.getByText("Dr. Maya Patel")).toBeVisible();
  await expect(page.getByText("Open receivables by bucket")).toBeVisible();
  await expect(page.getByText("Claim dollars needing attention")).toBeVisible();

  const fontVariant = await page
    .getByText("$7,800 / $9,200")
    .first()
    .evaluate((element) => getComputedStyle(element).fontVariantNumeric);
  expect(fontVariant).toContain("tabular-nums");

  await expect(page.getByRole("link", { name: /0-30/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /90\+/ }).first()).toBeVisible();

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-3");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "dashboard.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(390);
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "dashboard-mobile.png") });
});

test("dashboard renders loading state", async ({ page }) => {
  await page.route("**/api/kpis/summary?**", () => new Promise(() => undefined));
  await page.route("**/api/kpis/provider-scorecards?**", () => new Promise(() => undefined));
  await page.route("**/api/kpis/dashboard", () => new Promise(() => undefined));
  await page.goto("/dashboard");
  await expect(page.getByRole("status", { name: "Loading" })).toBeVisible();
});

test("dashboard renders empty state", async ({ page }) => {
  await fulfillDashboard(page, { range: "ytd", kpis: {} }, { range: "ytd", providers: [] });
  await page.goto("/dashboard");
  await expect(page.getByText("No KPI rows returned", { exact: true })).toBeVisible();
});

test("dashboard renders error state", async ({ page }) => {
  await page.route("**/api/kpis/summary?**", (route) =>
    route.fulfill({ json: { detail: "unavailable" }, status: 500 })
  );
  await page.route("**/api/kpis/provider-scorecards?**", (route) =>
    route.fulfill({ json: { detail: "unavailable" }, status: 500 })
  );
  await page.route("**/api/kpis/dashboard", (route) =>
    route.fulfill({ json: { detail: "unavailable" }, status: 500 })
  );
  await page.goto("/dashboard");
  await expect(page.getByText("Dashboard metrics could not load")).toBeVisible();
});

async function fulfillDashboard(
  page: Page,
  summary: KpiPayload,
  providers: ProviderPayload,
  dashboard: DashboardPayload = dashboardPayload
) {
  await page.route("**/api/kpis/summary?**", (route) => route.fulfill({ json: summary }));
  await page.route("**/api/kpis/provider-scorecards?**", (route) =>
    route.fulfill({ json: providers })
  );
  await page.route("**/api/kpis/dashboard", (route) => route.fulfill({ json: dashboard }));
}

function datum(
  value: number | Record<string, number>,
  target: string,
  delta: number | null
): KpiPayload["kpis"][string] {
  return {
    delta_vs_prior_period: delta,
    last_updated: "2026-05-17T09:00:00+00:00",
    source_query: source,
    target,
    value
  };
}

function provider(
  providerId: string,
  fullName: string,
  providerType: string,
  productionCents: number,
  visits: number,
  productionPerVisitCents: number,
  productionPerHourCents: number,
  targetCentsPerHour: number
): ProviderPayload["providers"][number] {
  return {
    full_name: fullName,
    production_cents: productionCents,
    production_per_hour_cents: productionPerHourCents,
    production_per_visit_cents: productionPerVisitCents,
    provider_id: providerId,
    provider_type: providerType,
    target_cents_per_hour: targetCentsPerHour,
    visits
  };
}
