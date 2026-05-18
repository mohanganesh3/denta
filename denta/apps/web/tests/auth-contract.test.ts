import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

describe("Auth.js tenant contract", () => {
  it("uses Auth.js v5 credentials and stores tenant scope in the session", () => {
    const source = readFileSync(join(root, "auth.ts"), "utf8");
    expect(source).toContain(`NextAuth({`);
    expect(source).toContain(`id: "denta-credentials"`);
    expect(source).toContain("tenantId");
    expect(source).toContain("roles");
    expect(source).toContain("accessToken");
  });

  it("keeps product API calls behind server-side authorization headers", () => {
    const source = readFileSync(join(root, "app/api/_auth.ts"), "utf8");
    expect(source).toContain("await auth()");
    expect(source).toContain("session?.user.accessToken");
  });
});
