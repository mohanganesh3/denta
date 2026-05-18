export const dentaTokens = {
  color: {
    accent: "#0f6b5c",
    bg0: "#07090a",
    bg1: "#0a0e0d",
    bg2: "#0f1413",
    line1: "rgba(255, 255, 255, 0.06)",
    fg0: "#f4f4f0",
    fgMuted: "rgba(244, 244, 240, 0.68)",
    warn: "#b66b00",
    danger: "#a8302a",
    positive: "#1a7f4c"
  },
  font: {
    display: "Fraunces",
    body: "Inter Tight",
    mono: "Geist Mono"
  },
  radius: {
    base: "8px"
  },
  motion: {
    duration: "200ms",
    ease: "cubic-bezier(0.22, 1, 0.36, 1)"
  },
  grid: "4px"
} as const;

export type DentaTokens = typeof dentaTokens;
