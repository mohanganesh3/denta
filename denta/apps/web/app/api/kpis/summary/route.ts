import { NextResponse } from "next/server";

export async function GET(request: Request) {
  return proxyKpiRequest(request, "/api/kpis/summary");
}

async function proxyKpiRequest(request: Request, path: string) {
  const url = new URL(request.url);
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const authorization = request.headers.get("authorization");
  try {
    const upstream = await fetch(`${upstreamBase}${path}?${url.searchParams.toString()}`, {
      cache: "no-store",
      headers: authorization ? { Authorization: authorization } : {}
    });
    const body = await upstream.text();
    return new Response(body, {
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
      status: upstream.status
    });
  } catch {
    return NextResponse.json({ detail: "KPI service unavailable" }, { status: 503 });
  }
}
