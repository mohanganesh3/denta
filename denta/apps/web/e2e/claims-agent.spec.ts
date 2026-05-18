import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

const claimIds = [
  "51111111-1111-4111-8111-111111111111",
  "52222222-2222-4222-8222-222222222222",
  "53333333-3333-4333-8333-333333333333"
];

test("claims workbench batch posts three claims through HITL", async ({ page }) => {
  let resumeDecision = "";
  await page.route("**/api/workbench/claims?**", (route) =>
    route.fulfill({
      json: {
        claims: claimIds.map((id, index) => ({
          age_days: 12 + index,
          amount_cents: 118000 + index * 42000,
          carrier: index === 0 ? "Delta Dental" : "Aetna",
          claim_number: `55${index + 10}`,
          id,
          line_count: 2,
          paid_cents: 0,
          patient_name: ["Adams, Lila", "Baker, Sam", "Carter, Noemi"][index],
          provider: "Dr. Maya Patel",
          source_query: "claims join patients providers",
          status: "ready"
        })),
        source_query: "claims workbench browser-check rows"
      },
      status: 200
    })
  );
  await page.route("**/api/claims/batch/propose", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as {
      action: string;
      claim_ids: string[];
    };
    expect(body.action).toBe("post");
    expect(body.claim_ids).toEqual(claimIds);
    route.fulfill({
      json: {
        approval: {
          action: "claim_batch_post",
          after: {
            claims: claimIds.map((id) => ({ claim_id: id, status: "submitted" })),
            status: "submitted"
          },
          before: {
            claims: claimIds.map((id) => ({ claim_id: id, status: "ready" }))
          },
          claim_ids: claimIds,
          diff: {
            after: { status: "submitted" },
            before: { claim_count: 3 }
          },
          resource: "claims",
          resource_id: claimIds[0],
          tool_trace: ["claim_list", "claim_batch_action"]
        },
        interrupt_id: "interrupt-claims-batch",
        run_id: "run-claims-batch",
        status: "interrupted",
        thread_id: "thread-claims-batch"
      },
      status: 200
    });
  });
  await page.route("**/api/agent/interrupts/**/resume", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as { decision: string };
    resumeDecision = body.decision;
    route.fulfill({
      json: {
        after: { claims: claimIds.map((id) => ({ claim_id: id, status: "submitted" })) },
        before: { claims: claimIds.map((id) => ({ claim_id: id, status: "ready" })) },
        status: body.decision
      },
      status: 200
    });
  });

  await page.goto("/claims");
  for (const claimId of ["5510", "5511", "5512"]) {
    await page.getByLabel(`Select claim ${claimId}`).check();
  }
  await page.getByRole("button", { name: "Post selected claims" }).click();
  const approvalCard = page.getByLabel("HITL approval card");
  await expect(approvalCard).toBeVisible();
  await expect(approvalCard).toContainText("claim_batch_post");
  await expect(page.getByText("claim_batch_action")).toBeVisible();
  await approvalCard.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Approved and audit logged")).toBeVisible();
  expect(resumeDecision).toBe("approved");

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-7");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "claims-batch-post-hitl.png") });
});
