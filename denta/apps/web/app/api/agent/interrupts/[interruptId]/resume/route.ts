import { authorizationHeaders } from "../../../../_auth";

type RouteContext = {
  params: Promise<{ interruptId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { interruptId } = await context.params;
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const upstream = await fetch(`${upstreamBase}/api/agent/interrupts/${interruptId}/resume`, {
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
}
