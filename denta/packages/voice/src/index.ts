export type VoiceTransportState = "idle" | "listening" | "speaking" | "reconnecting";

export function isTerminalVoiceState(state: VoiceTransportState): boolean {
  return state === "idle";
}
