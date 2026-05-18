import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      accessToken: string;
      id: string;
      roles: string[];
      tenantId: string;
    };
  }

  interface User {
    accessToken: string;
    roles: string[];
    tenantId: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    roles?: string[];
    tenantId?: string;
  }
}
