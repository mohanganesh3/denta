import { NextResponse } from "next/server";

import { authorizationHeaders } from "../../_auth";

type RouteContext = {
  params: Promise<{ feature: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { feature } = await context.params;
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  try {
    const upstream = await fetch(`${upstreamBase}/api/preview/${encodeURIComponent(feature)}`, {
      cache: "no-store",
      headers: await authorizationHeaders(request)
    });
    const body = await upstream.text();
    return new Response(body, {
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
      status: upstream.status
    });
  } catch {
    return NextResponse.json({ detail: "PreviewAgent service unavailable" }, { status: 503 });
  }
}
