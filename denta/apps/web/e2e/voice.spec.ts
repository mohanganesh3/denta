import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const voiceAnswer = [
  event("on_tool_start", "sql_executor", {
    sql: "select claims.id from claims join providers on providers.tenant_id = claims.tenant_id"
  }),
  event("on_tool_end", "sql_executor", {
    row_count: 2,
    rows: [
      { claim_id: "claim-61", provider: "Dr. Maya Patel", status: "submitted" },
      { claim_id: "claim-78", provider: "Dr. Maya Patel", status: "submitted" }
    ]
  }),
  event("on_chat_model_stream", "summarizer", {
    content: "Dr. Patel has two unpaid claims older than 60 days."
  }),
  event("on_chain_end", "summarizer", {
    citations: [{ label: "claim-61", pk: "claim-61", table: "claims" }]
  })
].join("");

test("voice route streams transcript, answer audio timing, barge-in, and reconnect banner", async ({
  page
}) => {
  await page.addInitScript(() => {
    (window as Window & { __DENTA_VOICE_TEST__?: boolean }).__DENTA_VOICE_TEST__ = true;
  });
  await page.route("**/api/agent/stream", (route) =>
    route.fulfill({
      body: voiceAnswer,
      contentType: "text/event-stream",
      status: 200
    })
  );
  await page.goto("/voice");
  await page.getByRole("button", { name: "Run recorded call" }).click();
  await expect(
    page.getByText("show me unpaid claims older than 60 days for Dr. Patel")
  ).toBeVisible();
  await expect(page.getByText("Dr. Patel has two unpaid claims older than 60 days.")).toBeVisible();
  await expect(page.getByText("First audio arrived inside the two-second budget.")).toBeVisible();
  const firstAudio = await metric(page, "First audio");
  expect(Number.parseInt(firstAudio)).toBeLessThanOrEqual(2000);

  await page.getByRole("button", { name: "Barge in" }).click();
  await expect(page.getByText("Playback cancelled inside the barge-in budget.")).toBeVisible();
  const bargeIn = await metric(page, "Barge-in");
  expect(Number.parseInt(bargeIn)).toBeLessThanOrEqual(200);

  await page.getByRole("button", { name: "Network flap" }).click();
  await expect(
    page.getByText("Voice socket reconnected after a short network interruption.")
  ).toBeVisible();

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-10");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "voice.png") });
});

async function metric(page: Page, label: string) {
  return page.locator(".voice-metrics div").filter({ hasText: label }).locator("dd").innerText();
}

function event(type: string, name: string, payload: Record<string, unknown>) {
  return `data: ${JSON.stringify({ name, payload, type })}\n\n`;
}
