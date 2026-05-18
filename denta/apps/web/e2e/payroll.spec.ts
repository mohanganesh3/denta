import { expect, test } from "@playwright/test";

test("payroll preview renders honest Gusto credential fallback", async ({ page }) => {
  await page.goto("/payroll");
  await expect(page.getByText("PayrollPreview")).toBeVisible();
  await expect(page.getByText("I don't have Gusto demo credentials yet")).toBeVisible();
  await expect(page.locator('[data-screen="ApprovalGate"]')).toBeVisible();
  await page.screenshot({
    path: "../../docs/test-evidence/v2-goal-6/payroll.png",
    fullPage: true
  });
});
