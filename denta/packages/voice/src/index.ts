export type VoiceTransportState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "reconnecting";

export const VOICE_SAMPLE_RATE = 16000;
export const VOICE_CHUNK_MS = 100;
export const SILERO_VAD_MODEL_PATH = "/vad/silero_vad.onnx";

export function isTerminalVoiceState(state: VoiceTransportState): boolean {
  return state === "idle";
}

export function pcmEnergy(samples: Int16Array): number {
  if (samples.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const sample of samples) {
    const normalized = sample / 32768;
    sum += normalized * normalized;
  }
  return Math.min(1, Math.sqrt(sum / samples.length));
}

export function vadLevelFromEnergy(energy: number): number {
  return Math.max(0, Math.min(1, energy / 0.12));
}

export function shouldBargeIn(level: number, state: VoiceTransportState): boolean {
  return state === "speaking" && level >= 0.35;
}

export function firstAudioWithinBudget(startedAt: number, firstAudioAt: number): boolean {
  return firstAudioAt - startedAt <= 2000;
}

export function bargeInWithinBudget(speechAt: number, cancelledAt: number): boolean {
  return cancelledAt - speechAt <= 200;
}
