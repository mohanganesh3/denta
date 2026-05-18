import { authorizationHeaders } from "../../_auth";

export async function GET(request: Request) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const url = new URL(request.url);
  const month = url.searchParams.get("month") ?? "2026-05";
  try {
    const upstream = await fetch(
      `${upstreamBase}/api/reports/summary?month=${encodeURIComponent(month)}`,
      {
        cache: "no-store",
        headers: await authorizationHeaders(request),
        method: "GET"
      }
    );
    return new Response(await upstream.text(), {
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
      status: upstream.status
    });
  } catch {
    return Response.json({ detail: "Reports summary unavailable" }, { status: 503 });
  }
}
