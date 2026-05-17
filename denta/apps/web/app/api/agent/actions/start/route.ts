export async function POST(request: Request) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const authorization = request.headers.get("authorization");
  const upstream = await fetch(`${upstreamBase}/api/agent/actions/start`, {
    body: await request.text(),
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      ...(authorization ? { Authorization: authorization } : {})
    },
    method: "POST"
  });
  return new Response(await upstream.text(), {
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
    status: upstream.status
  });
}
