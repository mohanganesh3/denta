import { NextResponse } from "next/server";

import { authorizationHeaders } from "../../_auth";

export async function GET(request: Request) {
  return proxyWorkbenchRequest(request, "/api/workbench/patients");
}

async function proxyWorkbenchRequest(request: Request, upstreamPath: string) {
  const url = new URL(request.url);
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  try {
    const upstream = await fetch(
      `${upstreamBase}${upstreamPath}?${url.searchParams.toString()}`,
      {
        cache: "no-store",
        headers: await authorizationHeaders(request)
      }
    );
    const body = await upstream.text();
    return new Response(body, {
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
      status: upstream.status
    });
  } catch {
    return NextResponse.json({ detail: "Patients workbench unavailable" }, { status: 503 });
  }
}
