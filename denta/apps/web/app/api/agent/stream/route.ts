import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const authorization = request.headers.get("authorization");
  const body = await request.text();
  try {
    const upstream = await fetch(`${upstreamBase}/api/agent/stream`, {
      body,
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        ...(authorization ? { Authorization: authorization } : {})
      },
      method: "POST"
    });
    return new Response(upstream.body, {
      headers: { "content-type": "text/event-stream" },
      status: upstream.status
    });
  } catch {
    return NextResponse.json({ detail: "Agent stream unavailable" }, { status: 503 });
  }
}
