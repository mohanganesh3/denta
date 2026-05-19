import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

test("reports page builds month close and shows QBO approval gate", async ({ page }) => {
  await page.route("**/api/reports/summary?**", (route) =>
    route.fulfill({
      json: {
        ar_aging: [
          { amount_cents: 1820000, bucket: "61-90", claim_count: 12 },
          { amount_cents: 680000, bucket: "90+", claim_count: 4 }
        ],
        daysheet: {
          collections_cents: 741200,
          day: "2026-05-15",
          production_cents: 803000,
          source_query: "ledger_entries grouped by type, posted_at, and tenant_id",
          writeoff_cents: 64240
        },
        month_close: {
          balanced: true,
          collections_cents: 4283200,
          entry_count: 10,
          month: "2026-05",
          production_cents: 4620100,
          qbo_status: "credentials required",
          source_query: "ledger_entries grouped by type, posted_at, and tenant_id",
          writeoff_cents: 369608
        },
        pnl: {
          collections_cents: 4283200,
          expense_cents: 2600000,
          net_income_cents: 1313592,
          overhead_pct: 0.607,
          production_cents: 4620100,
          source_query: "ledger_entries grouped by type, posted_at, and tenant_id",
          writeoff_cents: 369608
        },
        provider_compensation: [
          {
            compensation_cents: 620000,
            provider: "Dr. Maya Patel",
            production_cents: 1937500,
            rate: 0.32
          }
        ],
        recent_runs: [
          {
            export: "PDF",
            qbo_status: "not posted",
            run_id: "day-2026-05-15",
            source_systems: "OD cache, ledger",
            status: "complete",
            type: "Daysheet"
          },
          {
            export: "PDF",
            qbo_status: "credentials required",
            run_id: "close-2026-05",
            source_systems: "OD cache, ledger, QBO",
            status: "needs HITL",
            type: "Month close"
          }
        ]
      }
    })
  );
  await page.route("**/api/reports/month-close/propose", (route) =>
    route.fulfill({
      json: {
        approval: {
          after: {
            entry_count: 10,
            entries: Array.from({ length: 10 }, (_, index) => ({
              day: `2026-05-${String(index + 1).padStart(2, "0")}`,
              doc_number: `DENTA-NORTH-${index + 1}`,
              request_id: `request-${index + 1}`,
              total_credits_cents: 920000,
              total_debits_cents: 920000
            })),
            month: "2026-05",
            total_credits_cents: 9200000,
            total_debits_cents: 9200000
          },
          tool_trace: ["daysheet_generate", "month_close_build", "qbo_journalentry_create"]
        },
        interrupt_id: "report-interrupt-1",
        run_id: "report-run-1",
        status: "interrupted"
      }
    })
  );
  await page.route("**/api/reports/month-close/resume", (route) =>
    route.fulfill({
      json: {
        detail: "QuickBooks sandbox credentials are required before posting journal entries.",
        status: "blocked"
      },
      status: 200
    })
  );
  await page.goto("/reports");
  await expect(page.locator("h2").filter({ hasText: "2026-05-15" })).toBeVisible();
  await page.getByRole("button", { name: "Month-Close" }).click();
  await expect(page.getByText("QuickBooks: credentials required")).toBeVisible();
  await page.getByRole("button", { name: "Build packet" }).click();
  const approval = page.getByLabel("Financial post approval");
  await expect(approval).toBeVisible();
  await expect(page.getByText("daysheet_generate")).toBeVisible();
  await expect(approval).toContainText("Entries");
  await expect(approval).toContainText("10");
  await page.getByRole("button", { name: "Approve QuickBooks post" }).click();
  await expect(page.getByText("QuickBooks posting blocked")).toBeVisible();
  await expect(page.getByText("QuickBooks sandbox credentials are required")).toBeVisible();

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-8");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "reports-approval.png") });
});
