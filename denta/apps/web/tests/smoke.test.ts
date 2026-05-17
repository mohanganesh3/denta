import { describe, expect, it } from "vitest";

describe("web scaffold", () => {
  it("has a deterministic smoke check", () => {
    expect("denta").toBe("denta");
  });
});
