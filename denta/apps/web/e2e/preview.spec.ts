import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const requiredText = "here's what I CAN do";

test("Inventory preview renders the honest reorder workflow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fulfillPreview(page);
  await page.goto("/inventory");

  await expect(page.locator('[data-screen="InventoryHome"]')).toBeVisible();
  await expect(page.getByText("I don't have QBO vendor bills wired up yet")).toBeVisible();
  await expect(page.getByText(requiredText)).toBeVisible();
  await expect(page.getByText("preview_explain -> preview_draft_workflow")).toBeVisible();
  await capture(page, "inventory.png");
});

test("Inbound preview renders the telephony bridge boundary", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fulfillPreview(page);
  await page.goto("/inbound");

  const inboundSurface = page.locator('[data-screen="InboundQueue"]');
  await expect(inboundSurface).toBeVisible();
  await expect(inboundSurface.getByText("I don't have production telephony wired up yet")).toBeVisible();
  await expect(inboundSurface.getByText(requiredText)).toBeVisible();
  await expect(inboundSurface.getByText("docs:inbound-telephony")).toBeVisible();
  await capture(page, "inbound.png");
});

test("Payroll preview is owned by PreviewAgent", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fulfillPreview(page);
  await page.goto("/payroll");

  const payrollSurface = page.locator('[data-screen="PayrollPreview"]');
  await expect(payrollSurface).toBeVisible();
  await expect(payrollSurface.getByText("I don't have Gusto demo credentials wired up yet")).toBeVisible();
  await expect(payrollSurface.getByText(requiredText)).toBeVisible();
  await expect(payrollSurface.getByText("quickbooks_sandbox:JournalEntry")).toBeVisible();
  await capture(page, "payroll.png");
});

test("Honest preview surfaces fit the mobile product shell", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fulfillPreview(page);

  for (const route of [
    { name: "inventory-mobile.png", path: "/inventory", screen: "InventoryHome" },
    { name: "inbound-mobile.png", path: "/inbound", screen: "InboundQueue" },
    { name: "payroll-mobile.png", path: "/payroll", screen: "PayrollPreview" }
  ]) {
    await page.goto(route.path);
    await expect(page.locator(`[data-screen="${route.screen}"]`)).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(390);
    await capture(page, route.name);
  }
});

async function fulfillPreview(page: Page) {
  await page.route("**/api/preview/inventory", (route) =>
    route.fulfill({
      json: previewPayload({
        dialog:
          "I don't have QBO vendor bills wired up yet - here's what I CAN do: show the reorder workflow shape, keep live operatory inventory counts in our pipeline, and draft the supplier reorder workflow once accounting bills are connected.",
        feature: "inventory",
        refs: ["quickbooks_sandbox:Vendor", "quickbooks_sandbox:Bill"],
        screen: "InventoryHome",
        sourceLabel: "Supplier spend"
      })
    })
  );
  await page.route("**/api/preview/inbound_voice", (route) =>
    route.fulfill({
      json: previewPayload({
        dialog:
          "I don't have production telephony wired up yet - here's what I CAN do: answer simulated calls right now with the Sarvam voice pipeline, persist transcripts, and point the Twilio SIP bridge path to docs/inbound-telephony.md.",
        feature: "inbound_voice",
        refs: ["voice_pipeline:sarvam", "docs:inbound-telephony"],
        screen: "InboundQueue",
        sourceLabel: "Production telephony"
      })
    })
  );
  await page.route("**/api/preview/payroll", (route) =>
    route.fulfill({
      json: previewPayload({
        dialog:
          "I don't have Gusto demo credentials wired up yet - here's what I CAN do: build the dental payroll preview shape from Open Dental hours, keep payroll posting gated, and export approved totals to a QBO JournalEntry once accounting is connected.",
        feature: "payroll",
        refs: ["gusto_demo:Employees", "quickbooks_sandbox:JournalEntry"],
        screen: "PayrollPreview",
        sourceLabel: "Gusto demo reads"
      })
    })
  );
}

function previewPayload({
  dialog,
  feature,
  refs,
  screen,
  sourceLabel
}: {
  dialog: string;
  feature: "inventory" | "inbound_voice" | "payroll";
  refs: string[];
  screen: string;
  sourceLabel: string;
}) {
  return {
    configured: false,
    feature,
    honest_dialog: dialog,
    source_refs: refs,
    source_status: [
      {
        detail: "Source credentials are required before this source can be read.",
        label: sourceLabel,
        source_system: refs[0],
        state: "needs_credentials"
      },
      {
        detail: "The write side remains gated until the operator approves the workflow.",
        label: "Write gate",
        source_system: "hitl",
        state: "not_wired"
      }
    ],
    surface: screen,
    tool_trace: ["preview_explain", "preview_draft_workflow"],
    workflow_action_label: "Review workflow",
    workflow_steps: [
      "Read connected source rows.",
      "Draft the workflow without implying a live write.",
      "Pause before any external system changes."
    ]
  };
}

async function capture(page: Page, name: string) {
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-11");
  mkdirSync(evidenceDir, { recursive: true });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, name) });
}
