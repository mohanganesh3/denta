import { dentaTokens } from "./index";

const preset = {
  theme: {
    extend: {
      colors: {
        "denta-accent": dentaTokens.color.accent,
        "denta-bg-0": dentaTokens.color.bg0,
        "denta-bg-1": dentaTokens.color.bg1,
        "denta-bg-2": dentaTokens.color.bg2,
        "denta-line-1": dentaTokens.color.line1,
        "denta-fg": dentaTokens.color.fg0,
        "denta-muted": dentaTokens.color.fgMuted,
        "denta-warn": dentaTokens.color.warn,
        "denta-danger": dentaTokens.color.danger,
        "denta-positive": dentaTokens.color.positive
      },
      borderRadius: {
        denta: dentaTokens.radius.base
      },
      transitionDuration: {
        denta: dentaTokens.motion.duration
      },
      transitionTimingFunction: {
        denta: dentaTokens.motion.ease
      },
      fontFamily: {
        display: [dentaTokens.font.display, "serif"],
        sans: [dentaTokens.font.body, "ui-sans-serif", "system-ui"],
        mono: [dentaTokens.font.mono, "ui-monospace", "monospace"]
      }
    }
  }
};

export default preset;
