/**
 * DentaMark.tsx — the single visual symbol of the Denta agent.
 *
 * Replaces every generic AI sparkle / fingerprint emoji used in the
 * product. Two presentation modes:
 *
 *   variant="logo"     — filled tooth glyph, used in TopBar and avatars
 *   variant="agent"    — outlined tooth glyph with a center dot, the
 *                        "Ask Denta" / agent-action mark used wherever
 *                        Lucide Sparkles used to live
 *
 * Geometry is tooth-shaped on purpose — the only AI mark in the product
 * should still be unmistakably dental. The center dot in the agent
 * variant is the "intelligence" cue without resorting to a generic
 * spark or wand.
 */

interface Props {
  variant?: 'logo' | 'agent'
  size?: number
  className?: string
  strokeWidth?: number
}

export function DentaMark({
  variant = 'agent',
  size = 14,
  className = '',
  strokeWidth = 1.6,
}: Props) {
  if (variant === 'logo') {
    return (
      <svg
        viewBox="0 0 16 16"
        width={size}
        height={size}
        className={className}
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M5 4.3c-.8 0-1.5.5-1.5 1.4 0 1.1.4 2.2.8 3.1.2.4.3 1 .4 1.5.2.7.3 1.3 1 1.3.5 0 .7-.5.9-1.2.2-.6.4-1.4.8-1.4s.7.8.9 1.4c.2.7.4 1.2.9 1.2.7 0 .8-.6 1-1.3.2-.5.3-1.1.4-1.5.4-.9.8-2 .8-3.1 0-.9-.7-1.4-1.5-1.4-.5 0-1 .2-1.5.4-.3.1-.5.1-.8.1s-.5 0-.8-.1c-.5-.2-1-.4-1.5-.4z" />
      </svg>
    )
  }

  // agent: outlined tooth with a center "intelligence" dot
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 4.3c-.8 0-1.5.5-1.5 1.4 0 1.1.4 2.2.8 3.1.2.4.3 1 .4 1.5.2.7.3 1.3 1 1.3.5 0 .7-.5.9-1.2.2-.6.4-1.4.8-1.4s.7.8.9 1.4c.2.7.4 1.2.9 1.2.7 0 .8-.6 1-1.3.2-.5.3-1.1.4-1.5.4-.9.8-2 .8-3.1 0-.9-.7-1.4-1.5-1.4-.5 0-1 .2-1.5.4-.3.1-.5.1-.8.1s-.5 0-.8-.1c-.5-.2-1-.4-1.5-.4z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <circle cx="8" cy="8.2" r="1" fill="currentColor" />
    </svg>
  )
}
