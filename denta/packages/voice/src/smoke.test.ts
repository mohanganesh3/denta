import { describe, expect, it } from "vitest";

import {
  bargeInWithinBudget,
  firstAudioWithinBudget,
  isTerminalVoiceState,
  pcmEnergy,
  shouldBargeIn,
  vadLevelFromEnergy
} from "./index";

describe("voice package", () => {
  it("tracks terminal state", () => {
    expect(isTerminalVoiceState("idle")).toBe(true);
  });

  it("derives vad and latency gates from audio energy", () => {
    const loud = new Int16Array([12000, -12000, 10000, -10000]);
    expect(vadLevelFromEnergy(pcmEnergy(loud))).toBeGreaterThan(0.35);
    expect(shouldBargeIn(vadLevelFromEnergy(pcmEnergy(loud)), "speaking")).toBe(true);
    expect(firstAudioWithinBudget(1000, 2850)).toBe(true);
    expect(bargeInWithinBudget(1000, 1160)).toBe(true);
  });
});
