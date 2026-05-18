import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

test("Huddle scheduling flow renders HITL approval and resumes", async ({ page }) => {
  await page.route("**/api/surfaces/huddle?**", (route) =>
    route.fulfill({
      json: {
        collections: metric(52000, "/payments dateStart/dateEnd"),
        connection_banner: null,
        date: "2026-05-19",
        fetched_at: "2026-05-19T12:00:00+00:00",
        gap_to_goal_cents: 140000,
        practice_id: "north-park",
        production: metric(780000, "/procedurelogs dateStart/dateEnd"),
        production_goal: metric(920000, "month-to-date procedurelogs average daily production"),
        recall_candidates: [
          {
            due_date: "2026-05-01",
            estimated_value_cents: 34000,
            likely_to_book: 0.78,
            patient_ref: "Maria G.",
            source_ref: "recalls:2841"
          }
        ],
        source_system: "opendental",
        today: []
      }
    })
  );
  await page.route("**/api/scheduling/propose", (route) =>
    route.fulfill({
      json: {
        approval: {
          action: "appointment_book",
          after: {
            idempotency_key: "slot-key-1",
            patient_name: "Maria G.",
            scheduled_start: "2026-05-19T14:15:00+00:00",
            status: "scheduled"
          },
          before: { slot_id: "op-2:2026-05-19T14:15:00+00:00", status: "empty_slot" },
          tool_trace: [
            "od_appointment_slots_find",
            "od_recall_score_batch",
            "od_appointment_create"
          ]
        },
        interrupt_id: "interrupt-1",
        run_id: "run-1",
        status: "interrupted"
      }
    })
  );
  await page.route("**/api/agent/interrupts/**/resume", (route) =>
    route.fulfill({ json: { status: "approved" } })
  );
  await page.goto("/huddle");
  await page.getByRole("button", { name: "Fill 2:15" }).click();
  const approvalCard = page.getByLabel("HITL approval card");
  await expect(approvalCard).toBeVisible();
  await expect(approvalCard.getByText("od_appointment_slots_find")).toBeVisible();
  await expect(approvalCard).toContainText("Maria G.");
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Booked in Open Dental cache")).toBeVisible();
  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/v2-goal-9");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "huddle-scheduling.png") });
});

function metric(value_cents: number, source_query: string) {
  return {
    source_query,
    source_refs: ["opendental:test"],
    source_system: "opendental",
    value_cents
  };
}
