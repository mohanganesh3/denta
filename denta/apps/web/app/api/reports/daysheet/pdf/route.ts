import { authorizationHeaders } from "../../../_auth";

export async function GET(request: Request) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? "2026-05-22";
  try {
    const upstream = await fetch(
      `${upstreamBase}/api/reports/daysheet/pdf?date=${encodeURIComponent(date)}`,
      {
        cache: "no-store",
        headers: await authorizationHeaders(request),
        method: "GET"
      }
    );
    return new Response(await upstream.arrayBuffer(), {
      headers: {
        "content-disposition":
          upstream.headers.get("content-disposition") ?? `inline; filename="denta-daysheet-${date}.pdf"`,
        "content-type": upstream.headers.get("content-type") ?? "application/pdf"
      },
      status: upstream.status
    });
  } catch {
    return Response.json({ detail: "Daysheet PDF unavailable" }, { status: 503 });
  }
}
