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
  await page.route("**/api/agent/actions/start", (route) =>
    route.fulfill({
      body: JSON.stringify({ detail: "read-only question" }),
      contentType: "application/json",
      status: 422
    })
  );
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

test("approval card renders before and after diff for resume decisions", async ({ page }) => {
  let startCount = 0;
  await page.route("**/api/agent/actions/start", (route) => {
    startCount += 1;
    const requestBody = JSON.parse(route.request().postData() ?? "{}") as { message: string };
    const claimId = requestBody.message.includes("22222222")
      ? "22222222-2222-2222-2222-222222222222"
      : "11111111-1111-1111-1111-111111111111";
    route.fulfill({
      body: JSON.stringify({
        approval: {
          action: "post_claim",
          after: { claim_id: claimId, status: "submitted" },
          before: { claim_id: claimId, status: "ready" },
          diff: {
            after: { status: "submitted" },
            before: { status: "ready" }
          },
          resource: "claims",
          resource_id: claimId
        },
        interrupt_id: `int-${startCount}`,
        run_id: `run-${startCount}`,
        status: "interrupted"
      }),
      contentType: "application/json",
      status: 200
    });
  });
  await page.route("**/api/agent/interrupts/**/resume", async (route) => {
    const requestBody = JSON.parse(route.request().postData() ?? "{}") as { decision: string };
    route.fulfill({
      body: JSON.stringify({ status: requestBody.decision }),
      contentType: "application/json",
      status: 200
    });
  });
  await page.goto("/chat");
  await page
    .getByLabel("Question")
    .fill("post claim 11111111-1111-1111-1111-111111111111");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByLabel("Approval card")).toBeVisible();
  await expect(page.getByText("Before", { exact: true })).toBeVisible();
  await expect(page.getByText("After", { exact: true })).toBeVisible();
  await expect(page.getByText('"status": "ready"')).toBeVisible();
  await expect(page.getByText('"status": "submitted"')).toBeVisible();

  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Approved and applied")).toBeVisible();
  await expect(page.getByText("approved", { exact: true })).toBeVisible();

  await page
    .getByLabel("Question")
    .fill("post claim 22222222-2222-2222-2222-222222222222");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByLabel("Approval card")).toBeVisible();
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByText("Rejected with no change")).toBeVisible();
  await expect(page.getByText("rejected", { exact: true })).toBeVisible();

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-9");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "chat-approval.png") });
});

function event(type: string, name: string, payload: Record<string, unknown>) {
  return `data: ${JSON.stringify({ name, payload, type })}\n\n`;
}
