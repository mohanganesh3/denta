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

test("copilot mic sends Saaras transcript through the agent and starts Bulbul speech", async ({ page }) => {
  await installVoiceMocks(page);
  await page.route("**/api/agent/proactive?**", (route) =>
    route.fulfill({ json: { messages: [] }, status: 200 })
  );
  await page.route("**/api/workbench/claims?**", (route) =>
    route.fulfill({
      json: { claims: [], source_query: "voice spec empty claims" },
      status: 200
    })
  );
  await page.route("**/api/agent/stream", (route) =>
    route.fulfill({
      body: [
        event("on_tool_start", "metric_compute", { metric: "production_net", range: "today" }),
        event("on_tool_end", "metric_compute", { value_cents: 820000 }),
        event("on_chat_model_stream", "summarizer", { content: "Production today is " }),
        event("on_chat_model_stream", "summarizer", { content: "$8,200." }),
        event("on_chain_end", "summarizer", {
          citations: [{ label: "today", pk: "2026-05-22", table: "procedures" }]
        })
      ].join(""),
      contentType: "text/event-stream",
      status: 200
    })
  );

  await page.goto("/claims");
  await page.getByRole("button", { name: "Start voice mode" }).click();
  await expect(page.getByText("Transcript: what is my production today?")).toBeVisible();
  await expect(page.getByText("Production today is $8,200.")).toBeVisible();
  await expect(page.getByText("Answer is shown above")).toBeVisible();
});

function event(type: string, name: string, payload: Record<string, unknown>) {
  return `data: ${JSON.stringify({ name, payload, type })}\n\n`;
}

async function installVoiceMocks(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    class MockVoiceWebSocket {
      static readonly CLOSED = 3;
      static readonly CLOSING = 2;
      static readonly CONNECTING = 0;
      static readonly OPEN = 1;
      readonly url: string;
      readyState = MockVoiceWebSocket.CONNECTING;
      onclose: ((event: CloseEvent) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;
      onmessage: ((event: MessageEvent) => void) | null = null;
      onopen: ((event: Event) => void) | null = null;

      constructor(url: string) {
        this.url = url;
        window.setTimeout(() => {
          this.readyState = MockVoiceWebSocket.OPEN;
          this.onopen?.(new Event("open"));
          if (url.includes("stt-proxy")) {
            window.setTimeout(() => {
              this.onmessage?.(
                new MessageEvent("message", {
                  data: JSON.stringify({ text: "what is my production today?", type: "transcript" })
                })
              );
            }, 30);
          }
        }, 0);
      }

      close() {
        this.readyState = MockVoiceWebSocket.CLOSED;
        this.onclose?.(new CloseEvent("close"));
      }

      send(data: string) {
        if (this.url.includes("tts-proxy") && data.includes("flush")) {
          window.setTimeout(() => {
            this.onmessage?.(
              new MessageEvent("message", {
                data: JSON.stringify({ data: { event_type: "final" }, type: "final" })
              })
            );
            this.close();
          }, 20);
        }
      }
    }

    window.WebSocket = function webSocket(url: string | URL, protocols?: string | string[]) {
      const href = String(url);
      if (href.includes("/api/voice/")) {
        return new MockVoiceWebSocket(href) as unknown as WebSocket;
      }
      return new NativeWebSocket(url, protocols);
    } as unknown as typeof WebSocket;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => ({
          getTracks: () => [{ stop() {} }]
        })
      }
    });

    class MockAudioContext {
      audioWorklet = { addModule: async () => undefined };
      destination = {};

      close() {
        return Promise.resolve();
      }

      createBuffer(_channels: number, length: number, sampleRate: number) {
        return {
          duration: length / sampleRate,
          getChannelData: () => new Float32Array(length)
        };
      }

      createBufferSource() {
        return {
          buffer: null,
          connect() {},
          start() {}
        };
      }

      createMediaStreamSource() {
        return {
          connect() {},
          disconnect() {}
        };
      }

      decodeAudioData() {
        return Promise.reject(new Error("raw pcm"));
      }
    }

    class MockAudioWorkletNode {
      port: { onmessage: ((event: MessageEvent<{ pcm: ArrayBuffer }>) => void) | null } = {
        onmessage: null
      };

      connect() {
        window.setTimeout(() => {
          this.port.onmessage?.(
            new MessageEvent("message", { data: { pcm: new ArrayBuffer(320) } })
          );
        }, 5);
      }

      disconnect() {}
    }

    window.AudioContext = MockAudioContext as unknown as typeof AudioContext;
    window.AudioWorkletNode = MockAudioWorkletNode as unknown as typeof AudioWorkletNode;
  });
}
