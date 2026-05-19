import { NextResponse } from "next/server";

import { authorizationHeaders } from "../../../../_auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ threadId: string }> }
) {
  const { threadId } = await params;
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  try {
    const upstream = await fetch(
      `${upstreamBase}/api/agent/threads/${threadId}/messages`,
      {
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          ...(await authorizationHeaders(request)),
        },
      }
    );
    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json([], { status: 503 });
  }
}
