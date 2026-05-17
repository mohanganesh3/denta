import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

const streamBody = [
  event("on_tool_start", "sql_executor", {
    sql: "select full_name, production_cents from providers"
  }),
  event("on_tool_end", "sql_executor", {
    row_count: 1,
    rows: [{ full_name: "Nora Singh RDH", production_cents: 3409150 }]
  }),
  event("on_chat_model_stream", "summarizer", { content: "Nora Singh RDH was " }),
  event("on_chat_model_stream", "summarizer", { content: "the top-producing hygienist " }),
  event("on_chat_model_stream", "summarizer", { content: "with $34,092." }),
  event("on_chain_end", "summarizer", {
    answer: "Nora Singh RDH was the top-producing hygienist with $34,092.",
    citations: [{ label: "Nora Singh RDH", pk: "provider-1", table: "providers" }]
  })
].join("");

test("chat streams answer chunks, tool cards, and citation row", async ({ page }) => {
  await page.route("**/api/agent/stream", (route) =>
    route.fulfill({
      body: streamBody,
      contentType: "text/event-stream",
      status: 200
    })
  );
  await page.goto("/chat");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByText("Nora Singh RDH was the top-producing hygienist")).toBeVisible();
  await expect(page.getByText("sql_executor").first()).toBeVisible();
  await page.getByRole("button", { name: "providers:Nora Singh RDH" }).click();
  await expect(page.getByText('"table": "providers"')).toBeVisible();

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-7");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "chat.png") });
});

function event(type: string, name: string, payload: Record<string, unknown>) {
  return `data: ${JSON.stringify({ name, payload, type })}\n\n`;
}
