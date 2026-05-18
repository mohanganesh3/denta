import { authorizationHeaders } from "../../../_auth";

export async function GET(request: Request) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const url = new URL(request.url);
  const month = url.searchParams.get("month") ?? "2026-05";
  try {
    const upstream = await fetch(
      `${upstreamBase}/api/reports/month-close/pdf?month=${encodeURIComponent(month)}`,
      {
        cache: "no-store",
        headers: await authorizationHeaders(request),
        method: "GET"
      }
    );
    return new Response(await upstream.arrayBuffer(), {
      headers: {
        "content-disposition":
          upstream.headers.get("content-disposition") ?? `inline; filename="denta-${month}.pdf"`,
        "content-type": upstream.headers.get("content-type") ?? "application/pdf"
      },
      status: upstream.status
    });
  } catch {
    return Response.json({ detail: "Month-close PDF unavailable" }, { status: 503 });
  }
}
