import { describe, expect, it } from "vitest";

import { requiredSuites } from "./index";

describe("eval package", () => {
  it("tracks all required suites", () => {
    expect(requiredSuites).toHaveLength(13);
  });
});
