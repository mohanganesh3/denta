import { auth } from "../../auth";

export async function authorizationHeaders(request: Request): Promise<HeadersInit> {
  const explicit = request.headers.get("authorization");
  const cookieToken = accessTokenFromCookie(request.headers.get("cookie"));
  const session = explicit || cookieToken ? null : await auth();
  const token = explicit ?? cookieToken ?? session?.user.accessToken;
  return token ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` } : {};
}

function accessTokenFromCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) {
    return null;
  }
  for (const part of cookieHeader.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (name === "access_token") {
      return decodeURIComponent(valueParts.join("="));
    }
  }
  return null;
}
