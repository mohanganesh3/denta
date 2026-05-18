import { authorizationHeaders } from "../../../_auth";

type ResumePayload = {
  decision?: string;
  interrupt_id?: string;
};

export async function POST(request: Request) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const payload = (await request.json().catch(() => ({}))) as ResumePayload;
  if (!payload.interrupt_id) {
    return Response.json({ detail: "interrupt_id required", status: "blocked" }, { status: 200 });
  }
  try {
    const upstream = await fetch(
      `${upstreamBase}/api/agent/interrupts/${payload.interrupt_id}/resume`,
      {
        body: JSON.stringify({ decision: payload.decision ?? "approved" }),
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          ...(await authorizationHeaders(request))
        },
        method: "POST"
      }
    );
    const text = await upstream.text();
    const body = text ? JSON.parse(text) : {};
    if (upstream.status === 409) {
      return Response.json({ ...body, status: "blocked" }, { status: 200 });
    }
    return Response.json(body, { status: upstream.status });
  } catch {
    return Response.json(
      { detail: "QuickBooks posting resume unavailable", status: "blocked" },
      { status: 200 }
    );
  }
}
