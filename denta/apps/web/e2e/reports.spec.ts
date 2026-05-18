import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

test("reports page builds month close and shows QBO approval gate", async ({ page }) => {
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
  await page.route("**/api/agent/interrupts/**/resume", (route) =>
    route.fulfill({
      json: {
        detail: "QuickBooks sandbox credentials are required before posting journal entries."
      },
      status: 409
    })
  );
  await page.goto("/reports");
  await page.getByRole("button", { name: "Build May close" }).click();
  await expect(page.getByLabel("Financial post approval")).toBeVisible();
  await expect(page.getByText("daysheet_generate")).toBeVisible();
  await expect(page.getByText("10 entries")).toBeVisible();
  await page.getByRole("button", { name: "Approve QBO post" }).click();
  await expect(page.getByText("QuickBooks posting blocked")).toBeVisible();
  await expect(page.getByText("QuickBooks sandbox credentials are required")).toBeVisible();

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/v2-goal-10");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "reports-approval.png") });
});
