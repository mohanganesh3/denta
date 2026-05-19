import { NextResponse } from "next/server";

type LoginPayload = {
  email: string;
  password: string;
};

export function GET(request: Request) {
  return NextResponse.redirect(new URL("/login", request.url));
}

export async function POST(request: Request) {
  const upstreamBase = process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
  const payload = await loginPayload(request);
  const upstream = await fetch(`${upstreamBase}/api/auth/login`, {
    body: JSON.stringify(payload),
    cache: "no-store",
    headers: { "content-type": "application/json" },
    method: "POST"
  });
  const body = await upstream.json().catch(() => ({}));
  if (!upstream.ok || typeof body.access_token !== "string") {
    return NextResponse.json(body, { status: upstream.status });
  }
  if (isFormPost(request)) {
    const response = new NextResponse(null, {
      headers: { Location: "/dashboard" },
      status: 303
    });
    response.cookies.set("access_token", body.access_token, {
      httpOnly: true,
      path: "/",
      sameSite: "lax"
    });
    return response;
  }
  const response = NextResponse.json(body, { status: upstream.status });
  response.cookies.set("access_token", body.access_token, {
    httpOnly: true,
    path: "/",
    sameSite: "lax"
  });
  return response;
}

async function loginPayload(request: Request): Promise<LoginPayload> {
  if (isFormPost(request)) {
    const form = await request.formData();
    return {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? "")
    };
  }
  return (await request.json()) as LoginPayload;
}

function isFormPost(request: Request): boolean {
  return request.headers.get("content-type")?.includes("application/x-www-form-urlencoded") ?? false;
}
