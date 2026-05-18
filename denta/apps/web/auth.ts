import NextAuth, { type NextAuthResult } from "next-auth";
import Credentials from "next-auth/providers/credentials";

type ApiTokenResponse = {
  access_token: string;
  token_type: string;
};

type ApiMeResponse = {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string;
  roles: string[];
};

function apiBaseUrl(): string {
  return process.env.DENTA_API_BASE_URL ?? "http://127.0.0.1:8000";
}

function stringField(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function validTokenResponse(value: unknown): value is ApiTokenResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const body = value as Record<string, unknown>;
  return typeof body.access_token === "string" && body.token_type === "bearer";
}

function validMeResponse(value: unknown): value is ApiMeResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const body = value as Record<string, unknown>;
  return (
    typeof body.id === "string" &&
    typeof body.tenant_id === "string" &&
    typeof body.email === "string" &&
    typeof body.full_name === "string" &&
    Array.isArray(body.roles) &&
    body.roles.every((role) => typeof role === "string")
  );
}

const nextAuth: NextAuthResult = NextAuth({
  pages: {
    signIn: "/login"
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      id: "denta-credentials",
      name: "Denta workspace",
      async authorize(credentials) {
        const email = stringField(credentials?.email).trim();
        const password = stringField(credentials?.password);
        if (!email || !password) {
          return null;
        }
        const login = await fetch(`${apiBaseUrl()}/api/auth/login`, {
          body: JSON.stringify({ email, password }),
          cache: "no-store",
          headers: { "content-type": "application/json" },
          method: "POST"
        });
        if (!login.ok) {
          return null;
        }
        const tokenBody: unknown = await login.json();
        if (!validTokenResponse(tokenBody)) {
          return null;
        }
        const me = await fetch(`${apiBaseUrl()}/api/auth/me`, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${tokenBody.access_token}` }
        });
        if (!me.ok) {
          return null;
        }
        const meBody: unknown = await me.json();
        if (!validMeResponse(meBody)) {
          return null;
        }
        return {
          accessToken: tokenBody.access_token,
          email: meBody.email,
          id: meBody.id,
          name: meBody.full_name,
          roles: meBody.roles,
          tenantId: meBody.tenant_id
        };
      }
    })
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.accessToken = user.accessToken;
        token.tenantId = user.tenantId;
        token.roles = user.roles;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && typeof token.sub === "string") {
        session.user.id = token.sub;
        session.user.accessToken = stringField(token.accessToken);
        session.user.tenantId = stringField(token.tenantId);
        session.user.roles = Array.isArray(token.roles)
          ? token.roles.filter((role): role is string => typeof role === "string")
          : [];
      }
      return session;
    }
  },
  session: {
    strategy: "jwt"
  },
  secret: process.env.AUTH_SECRET ?? "local-development-auth-secret",
  trustHost: true
});

export const auth: NextAuthResult["auth"] = nextAuth.auth;
export const handlers: NextAuthResult["handlers"] = nextAuth.handlers;
export const signIn: NextAuthResult["signIn"] = nextAuth.signIn;
export const signOut: NextAuthResult["signOut"] = nextAuth.signOut;
