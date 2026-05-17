import { describe, expect, it } from "vitest";

import { isTerminalVoiceState } from "./index";

describe("voice package", () => {
  it("tracks terminal state", () => {
    expect(isTerminalVoiceState("idle")).toBe(true);
  });
});
