import { expect, test } from "@playwright/test";

test("payroll preview renders honest Gusto credential fallback", async ({ page }) => {
  await page.route("**/api/preview/payroll", (route) =>
    route.fulfill({
      json: {
        configured: false,
        feature: "payroll",
        honest_dialog:
          "I don't have Gusto demo credentials wired up yet - here's what I CAN do: build the dental payroll preview shape from Open Dental hours, keep payroll posting gated, and export approved totals to a QBO JournalEntry once accounting is connected.",
        source_refs: ["gusto_demo:Employees", "quickbooks_sandbox:JournalEntry"],
        source_status: [
          {
            detail: "Gusto demo credentials are required before employee rows are read.",
            label: "Gusto demo reads",
            source_system: "gusto_demo",
            state: "needs_credentials"
          }
        ],
        surface: "PayrollPreview",
        tool_trace: ["preview_explain", "preview_draft_workflow"],
        workflow_action_label: "Build payroll review",
        workflow_steps: ["Build a payroll review packet without posting payroll."]
      }
    })
  );
  await page.goto("/payroll");
  await expect(page.locator('[data-screen="PayrollPreview"]')).toBeVisible();
  await expect(page.getByText("I don't have Gusto demo credentials wired up yet")).toBeVisible();
  await expect(page.getByText("preview_explain -> preview_draft_workflow")).toBeVisible();
  await page.screenshot({
    path: "../../docs/test-evidence/v2-goal-12/payroll-legacy-spec.png",
    fullPage: true
  });
});
