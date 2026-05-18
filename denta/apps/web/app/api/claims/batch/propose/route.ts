import { NextResponse } from "next/server";

import { authorizationHeaders } from "../../../_auth";

export async function POST(request: Request) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  try {
    const upstream = await fetch(`${upstreamBase}/api/claims/batch/propose`, {
      body: await request.text(),
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        ...(await authorizationHeaders(request))
      },
      method: "POST"
    });
    return new Response(await upstream.text(), {
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
      status: upstream.status
    });
  } catch {
    return NextResponse.json({ detail: "Claims batch proposal unavailable" }, { status: 503 });
  }
}
