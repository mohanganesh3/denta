import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

const callId = "call-e2e";
const patientId = "patient-e2e";

test("outbound voice handles takeover, date change, hand-back, and HITL booking", async ({
  page
}) => {
  await page.route("**/api/voice/outbound/start", (route) =>
    route.fulfill({
      body: JSON.stringify(voiceResponse("live", ["recall_score_batch", "call_start"], null)),
      contentType: "application/json",
      status: 200
    })
  );
  await page.route(`**/api/voice/outbound/${callId}/takeover`, (route) =>
    route.fulfill({
      body: JSON.stringify(
        voiceResponse("takeover", ["recall_score_batch", "call_start", "call_takeover"], null)
      ),
      contentType: "application/json",
      status: 200
    })
  );
  await page.route(`**/api/voice/outbound/${callId}/context-switch`, (route) =>
    route.fulfill({
      body: JSON.stringify(
        voiceResponse(
          "date_objection",
          ["recall_score_batch", "call_start", "call_takeover", "call_transcript_get"],
          null
        )
      ),
      contentType: "application/json",
      status: 200
    })
  );
  await page.route(`**/api/voice/outbound/${callId}/handback`, (route) =>
    route.fulfill({
      body: JSON.stringify(
        voiceResponse(
          "interrupted",
          [
            "recall_score_batch",
            "call_start",
            "call_takeover",
            "call_transcript_get",
            "schedule_book"
          ],
          approval()
        )
      ),
      contentType: "application/json",
      status: 200
    })
  );
  await page.route("**/api/agent/interrupts/interrupt-e2e/resume", (route) =>
    route.fulfill({
      body: JSON.stringify({ status: "approved" }),
      contentType: "application/json",
      status: 200
    })
  );

  await page.goto("/voice");
  await page.getByRole("button", { name: "Start recall calls" }).click();
  await expect(page.getByText("Ranked recall patients for the open slot")).toBeVisible();
  await expect(page.getByText("Denta responded promptly.")).toBeVisible();

  await page.getByRole("button", { name: "Take over" }).click();
  await expect(page.getByText("You are on the call. Denta is paused until you hand it back.")).toBeVisible();
  await expect(page.getByText("Paused agent and handed the call to the operator")).toBeVisible();

  await page.getByRole("button", { name: "Patient asks to move" }).click();
  await expect(page.getByText("The patient changed dates. Denta saved the new context and did not book anything.")).toBeVisible();
  await expect(page.getByText("schedule_book")).toHaveCount(0);

  await page.getByRole("button", { name: "Hand back" }).click();
  await expect(page.getByLabel("VoiceConfirm approval card")).toBeVisible();
  await expect(page.getByText("Prepared appointment booking for approval")).toBeVisible();

  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Appointment booked and audit logged")).toBeVisible();

  const evidenceDir = resolve(process.cwd(), "../../docs/test-evidence/goal-9");
  mkdirSync(evidenceDir, { recursive: true });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.screenshot({ fullPage: true, path: resolve(evidenceDir, "voice-outbound.png") });
});

function voiceResponse(state: string, trace: string[], approvalBody: ReturnType<typeof approval> | null) {
  return {
    approval: approvalBody,
    call_id: callId,
    interrupt_id: approvalBody ? "interrupt-e2e" : null,
    patient_id: patientId,
    patient_name: "Henry P.",
    run_id: approvalBody ? "run-e2e" : null,
    state,
    status: state,
    tool_trace: trace,
    transcript: transcriptFor(state)
  };
}

function transcriptFor(state: string) {
  if (state === "live") {
    return [
      {
        speaker: "agent",
        stt_conf: 0.99,
        t_start_ms: 0,
        text: "Hi Henry P. This is Denta calling for North Park Dental."
      },
      {
        speaker: "patient",
        stt_conf: 0.94,
        t_start_ms: 2180,
        text: "I can talk, but I need to ask about insurance before I pick a time."
      }
    ];
  }
  if (state === "takeover") {
    return [
      {
        speaker: "patient",
        stt_conf: 0.91,
        t_start_ms: 6020,
        text: "Will my new BCBS PPO cover the crown if I switch in June?"
      }
    ];
  }
  return [
    {
      speaker: "operator",
      stt_conf: 0.99,
      t_start_ms: 14300,
      text: "Book the recall visit for June 12 morning after the insurance note."
    }
  ];
}

function approval() {
  return {
    action: "appointment_book",
    after: {
      appointment_type: "recall",
      patient_id: patientId,
      patient_name: "Henry P.",
      scheduled_start: "2026-06-12T09:30:00+00:00",
      status: "scheduled"
    },
    approval_card_type: "VoiceConfirm",
    before: { status: "empty_slot" },
    tool_trace: [
      "recall_score_batch",
      "call_start",
      "call_takeover",
      "call_transcript_get",
      "schedule_book"
    ],
    transcript_snippet: "Book the recall visit for June 12 morning after the insurance note."
  };
}
