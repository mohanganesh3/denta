import { NextResponse } from "next/server";

export async function GET() {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  try {
    const upstream = await fetch(`${upstreamBase}/api/health/integrations`, {
      cache: "no-store",
    });
    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json({ detail: "Health endpoint unavailable" }, { status: 503 });
  }
}
