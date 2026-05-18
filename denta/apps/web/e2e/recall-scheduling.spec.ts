import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

const recallId = "33333333-3333-4333-8333-333333333333";
const patientId = "44444444-4444-4444-8444-444444444444";

test("recall workbench routes fill-gap flow through SchedulingAgent HITL", async ({ page }) => {
  let resumeDecision = "";
  await page.route("**/api/workbench/recall?**", (route) =>
    route.fulfill({
      json: {
        recalls: [
          {
            confidence: "high",
            due_at: "2026-05-14T12:00:00+00:00",
            factors: [
              { label: "Recall due", source: "recall_targets.due_at", value: "5 days overdue" },
              {
                label: "Unscheduled value",
                source: "treatment_plan_procedures.fee_cents",
                value: "$3,400"
              },
              { label: "Insurance", source: "patients.primary_insurance_id", value: "Delta Dental" },
              { label: "Last touch", source: "recall_targets.updated_at", value: "19 days ago" }
            ],
            id: recallId,
            insurance: "Delta Dental",
            last_touch_days: 19,
            last_visit: "2026-01-19",
            patient_id: patientId,
            patient_name: "Watson, Henry",
            score: 0.81,
            source_query: "recall target scored from due date and treatment value",
            status: "due",
            value_cents: 340000
          }
        ],
        source_query: "recall workbench browser-check rows"
      },
      status: 200
    })
  );
  await page.route("**/api/scheduling/propose", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as {
      recall_id?: string | null;
      target_date?: string;
      thread_id?: string | null;
    };
    expect(body.recall_id).toBe(recallId);
    expect(body.target_date).toBe("2026-05-19");
    route.fulfill({
      json: {
        approval: {
          action: "appointment_book",
          after: {
            appointment_type: "hygiene",
            idempotency_key: "recall-gap-key",
            patient_id: patientId,
            patient_name: "Henry W.",
            scheduled_start: "2026-05-19T14:15:00+00:00",
            status: "scheduled"
          },
          before: {
            slot_id: "op-2:2026-05-19T14:15:00+00:00",
            status: "empty_slot"
          },
          diff: {
            after: { status: "scheduled" },
            before: { status: "empty_slot" }
          },
          resource: "appointments",
          resource_id: "recall-gap-key",
          tool_trace: [
            "od_appointment_slots_find",
            "od_recall_score_batch",
            "od_appointment_create"
          ]
        },
        interrupt_id: "interrupt-recall-gap",
        run_id: "run-recall-gap",
        status: "interrupted",
        thread_id: "thread-recall-gap"
      },
      status: 200
    });
  });
  await page.route("**/api/agent/interrupts/**/resume", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as { decision: string };
    resumeDecision = body.decision;
    route.fulfill({ json: { status: body.decision }, status: 200 });
  });

  await page.goto("/recall");
  await expect(page.locator('[data-screen="RecallWorkbench"]')).toBeVisible();
  await expect(page.getByRole("button", { exact: true, name: "Watson, Henry" })).toBeVisible();
  await page.getByLabel("Select recall Watson, Henry").check();
  await page.getByRole("button", { name: "Fill a gap" }).click();
  const approvalCard = page.getByLabel("HITL approval card");
  await expect(approvalCard).toBeVisible();
  await expect(page.getByText("od_appointment_slots_find")).toBeVisible();
  await expect(approvalCard).toContainText("appointment_book");
  await approvalCard.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Approved and audit logged")).toBeVisible();
  expect(resumeDecision).toBe("approved");

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-6");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "recall-scheduling-hitl.png") });
});
