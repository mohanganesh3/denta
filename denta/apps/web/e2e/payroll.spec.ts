import { expect, test } from "@playwright/test";

test("payroll preview renders honest Gusto credential fallback", async ({ page }) => {
  await page.route("**/api/payroll/preview", (route) =>
    route.fulfill({
      json: {
        configured: false,
        employees: [],
        honest_dialog:
          "I don't have Gusto demo credentials yet - here's what I CAN do: build the dental payroll preview shape from Open Dental hours, keep payroll posting gated, and export approved totals to a QBO JournalEntry once accounting is connected.",
        pay_schedules: []
      }
    })
  );
  await page.goto("/payroll");
  await expect(page.locator('[data-screen="PayrollPreview"]')).toBeVisible();
  await expect(page.getByText("I don't have Gusto demo credentials yet")).toBeVisible();
  await expect(page.getByText("Blocked behind approval")).toBeVisible();
  await page.screenshot({
    path: "../../docs/test-evidence/v2-goal-6/payroll.png",
    fullPage: true
  });
});
