import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

const claimId = "11111111-1111-4111-8111-111111111111";

test("right-side copilot streams tools, highlights claim citations, and resumes HITL", async ({ page }) => {
  let resumeDecision = "";
  await page.route("**/api/workbench/claims?**", (route) =>
    route.fulfill({
      json: {
        claims: [
          {
            age_days: 72,
            amount_cents: 210000,
            carrier: "Delta Dental",
            claim_number: "4473",
            id: claimId,
            line_count: 3,
            paid_cents: 0,
            patient_name: "Lee, K",
            provider: "Dr. Kim",
            source_query: "claims join patients providers",
            status: "ready"
          },
          {
            age_days: 18,
            amount_cents: 124000,
            carrier: "Aetna",
            claim_number: "4471",
            id: "22222222-2222-4222-8222-222222222222",
            line_count: 2,
            paid_cents: 124000,
            patient_name: "Johnson, M",
            provider: "Dr. Patel",
            source_query: "claims join patients providers",
            status: "paid"
          }
        ],
        source_query: "claims workbench browser-check rows"
      },
      status: 200
    })
  );
  await page.route("**/api/agent/stream", (route) =>
    route.fulfill({
      body: [
        event("thread", "agent_thread", { run_id: "run-copilot", thread_id: "thread-copilot" }),
        event("on_chain_end", "router", {
          intent: "open_claims",
          rationale: "semantic metric profile matched open_claims",
          subagent: "info"
        }),
        event("on_tool_start", "sql_executor", {
          semantic_metric: "open_claims",
          sql: "select claim rows older than 60 days"
        }),
        event("on_tool_end", "sql_executor", {
          row_count: 1,
          rows: [{ age_days: 72, claim_id: claimId, outstanding_cents: 210000 }]
        }),
        event("on_chat_model_stream", "summarizer", { content: "I found 1 unpaid claim over 60 days: " }),
        event("on_chat_model_stream", "summarizer", { content: "claim 4473 for $2,100." }),
        event("on_chain_end", "summarizer", {
          answer: "I found 1 unpaid claim over 60 days: claim 4473 for $2,100.",
          citations: [{ label: "4473", pk: claimId, table: "claims" }]
        })
      ].join(""),
      contentType: "text/event-stream",
      status: 200
    })
  );
  await page.route("**/api/claims/batch/propose", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as {
      action: string;
      claim_ids: string[];
    };
    expect(body.action).toBe("post");
    expect(body.claim_ids).toEqual([claimId]);
    route.fulfill({
      json: {
        approval: {
          action: "claim_batch_post",
          after: { claim_id: claimId, status: "submitted" },
          before: { claim_id: claimId, status: "ready" },
          claim_ids: [claimId],
          diff: {
            after: { status: "submitted" },
            before: { claim_count: 1 }
          },
          resource: "claims",
          resource_id: claimId,
          tool_trace: ["claim_list", "claim_batch_action"]
        },
        interrupt_id: "interrupt-copilot",
        run_id: "run-hitl",
        status: "interrupted",
        thread_id: "thread-copilot"
      },
      status: 200
    });
  });
  await page.route("**/api/agent/interrupts/**/resume", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as { decision: string };
    resumeDecision = body.decision;
    route.fulfill({ json: { status: body.decision }, status: 200 });
  });

  await page.goto("/claims");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("claim 4473 for $2,100")).toBeVisible();
  await expect(page.getByText("sql_executor").first()).toBeVisible();
  await page.getByRole("button", { name: "claims:4473" }).click();
  await expect(page.locator(`tr[data-source-row="claims:${claimId}"]`)).toHaveAttribute("aria-current", "true");
  await expect(page.getByText("Claim detail")).toBeVisible();

  await page.getByLabel("Select claim 4473").check();
  await page.getByRole("button", { name: "Post selected claims" }).click();
  const approvalCard = page.getByLabel("HITL approval card");
  await expect(approvalCard).toBeVisible();
  await expect(approvalCard).toContainText("claim_batch_post");
  await expect(approvalCard).toContainText("submitted");
  await approvalCard.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Approved and audit logged")).toBeVisible();
  expect(resumeDecision).toBe("approved");

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-5");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "copilot-claims-hitl.png") });
});

function event(type: string, name: string, payload: Record<string, unknown>) {
  return `data: ${JSON.stringify({ name, payload, type })}\n\n`;
}
