import { authorizationHeaders } from "../../../../_auth";

type RouteContext = {
  params: Promise<{ callId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { callId } = await context.params;
  return proxyVoice(request, `/api/voice/outbound/${callId}/context-switch`);
}

async function proxyVoice(request: Request, path: string) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  try {
    const upstream = await fetch(`${upstreamBase}${path}`, {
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
    return Response.json({ detail: "Voice workflow unavailable" }, { status: 503 });
  }
}
