import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const huddlePayload = {
  collections: {
    source_query: "/payments dateStart/dateEnd",
    source_refs: ["payments:301"],
    source_system: "opendental",
    value_cents: 52000
  },
  connection_banner: null,
  date: "2026-05-19",
  fetched_at: "2026-05-19T12:00:00+00:00",
  gap_to_goal_cents: -36000,
  practice_id: "north-park",
  production: {
    source_query: "/procedurelogs dateStart/dateEnd",
    source_refs: ["procedurelogs:101", "procedurelogs:102"],
    source_system: "opendental",
    value_cents: 120000
  },
  production_goal: {
    source_query: "month-to-date procedurelogs average daily production",
    source_refs: ["procedurelogs:101", "procedurelogs:102"],
    source_system: "opendental",
    value_cents: 84000
  },
  recall_candidates: [
    {
      due_date: "2026-05-01",
      estimated_value_cents: 60000,
      likely_to_book: 0.68,
      patient_ref: "PatNum 2841",
      source_ref: "recalls:77"
    }
  ],
  source_system: "opendental",
  today: [
    {
      appointment_ref: "AptNum 8801",
      operatory_ref: "Op 2",
      patient_ref: "PatNum 2841",
      provider_ref: "ProvNum 7",
      source_ref: "appointments:8801",
      starts_at: "2026-05-19T14:15:00",
      status: "Scheduled"
    }
  ]
};

const kpiPayload = {
  kpis: {
    collection_rate: datum(0.92, "98-103%", -0.034, "semantic collection_rate"),
    open_claims_aging: datum(
      { "0-30": 900000, "31-60": 280000, "61-90": 820000, "90+": 660000 },
      "rebill",
      null,
      "semantic open_claims_aging"
    ),
    production_net: datum(18240000, "10-15% YoY growth", 0.11, "semantic production_net")
  },
  range: "mtd"
};

const payrollPayload = {
  configured: false,
  employees: [],
  honest_dialog:
    "I don't have Gusto demo credentials wired up yet - here's what I CAN do: build the dental payroll preview shape from Open Dental hours, keep payroll posting gated, and export approved totals to a QBO JournalEntry once accounting is connected.",
  pay_schedules: []
};

test("Huddle View renders Open Dental sourced rows", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fulfillSurfaces(page);
  const [response] = await Promise.all([
    page.waitForResponse((item) => item.url().includes("/api/surfaces/huddle")),
    page.goto("/huddle")
  ]);
  const body = (await response.json()) as typeof huddlePayload;
  expect(body.source_system).toBe("opendental");
  await expect(page.locator('[data-screen="HuddleHome"]')).toBeVisible();
  await expect(page.getByText("PatNum 2841").first()).toBeVisible();
  await expect(page.getByText("appointments:8801")).toBeVisible();
  await expect(page.getByText("/procedurelogs dateStart/dateEnd")).toBeVisible();
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/v2-goal-7");
  mkdirSync(evidenceDir, { recursive: true });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "huddle.png") });
});

test("Ops Cockpit renders KPI and payroll API data", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fulfillSurfaces(page);
  await page.goto("/ops");
  await expect(page.locator('[data-screen="OpsHome"]')).toBeVisible();
  await expect(page.getByText("$182,400")).toBeVisible();
  await expect(page.getByText("semantic collection_rate")).toBeVisible();
  await expect(page.getByText("Waiting for Gusto")).toBeVisible();
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/v2-goal-7");
  mkdirSync(evidenceDir, { recursive: true });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "ops.png") });
});

async function fulfillSurfaces(page: Page) {
  await page.route("**/api/surfaces/huddle?**", (route) => route.fulfill({ json: huddlePayload }));
  await page.route("**/api/kpis/summary?**", (route) => route.fulfill({ json: kpiPayload }));
  await page.route("**/api/payroll/preview", (route) =>
    route.fulfill({ json: payrollPayload })
  );
}

function datum(value: number | Record<string, number>, target: string, delta: number | null, query: string) {
  return {
    delta_vs_prior_period: delta,
    last_updated: "2026-05-19T12:00:00+00:00",
    source_query: query,
    target,
    value
  };
}
