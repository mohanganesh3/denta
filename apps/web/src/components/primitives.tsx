/**
 * primitives.tsx — shared UI atoms.
 */

import type { ReactNode } from 'react'
import { cx } from '@/lib/util'

// ───────────────────────────────────────────────────────────
// Source badge — "Dentrix", "QuickBooks", "Gusto"
// ───────────────────────────────────────────────────────────

export function SourceBadge({ source }: { source: string }) {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--color-ink-muted)] bg-[var(--color-canvas)] border border-[var(--color-hairline)]">
      <span className="w-1 h-1 rounded-full bg-[var(--color-ink-muted)]" />
      {source}
    </span>
  )
}

// ───────────────────────────────────────────────────────────
// Status indicator — small colored square
// ───────────────────────────────────────────────────────────

export function StatusDot({
  status,
  className,
}: {
  status: 'healthy' | 'watch' | 'flagged'
  className?: string
}) {
  const color = {
    healthy: 'bg-[var(--color-positive)]',
    watch: 'bg-[var(--color-warning)]',
    flagged: 'bg-[var(--color-negative)]',
  }[status]
  return <span className={cx('inline-block w-1.5 h-1.5 rounded-full', color, className)} />
}

// ───────────────────────────────────────────────────────────
// Delta arrow with color (up-good / down-good agnostic)
// ───────────────────────────────────────────────────────────

export function Delta({
  value,
  direction,
  vs,
  tone = 'auto',
  size = 'sm',
}: {
  value: string
  direction: 'up' | 'down' | 'flat'
  vs?: string
  tone?: 'positive' | 'negative' | 'neutral' | 'auto'
  size?: 'sm' | 'xs'
}) {
  const arrow = direction === 'up' ? '↑' : direction === 'down' ? '↓' : '·'
  const color =
    tone === 'positive'
      ? 'text-[var(--color-positive)]'
      : tone === 'negative'
        ? 'text-[var(--color-negative)]'
        : 'text-[var(--color-ink-muted)]'
  return (
    <span
      className={cx(
        'inline-flex items-baseline gap-1 tabular',
        size === 'xs' ? 'text-[11px]' : 'text-[12px]',
        color
      )}
    >
      <span aria-hidden="true">{arrow}</span>
      <span>{value}</span>
      {vs && <span className="text-[var(--color-ink-tertiary)]">{vs}</span>}
    </span>
  )
}

// ───────────────────────────────────────────────────────────
// Card — surface container
// ───────────────────────────────────────────────────────────

export function Card({
  children,
  className,
  padding = 'md',
}: {
  children: ReactNode
  className?: string
  padding?: 'sm' | 'md' | 'lg' | 'none'
}) {
  const pad =
    padding === 'none' ? '' : padding === 'sm' ? 'p-3' : padding === 'lg' ? 'p-5' : 'p-4'
  return (
    <div
      className={cx(
        'bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[8px]',
        pad,
        className
      )}
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      {children}
    </div>
  )
}

// ───────────────────────────────────────────────────────────
// Progress strip — "Reading Dentrix → Joining QuickBooks → Computing"
// Shown while an agent response is "being computed" before rendering.
// ───────────────────────────────────────────────────────────

export function ProgressStrip({ steps }: { steps: string[] }) {
  return (
    <div className="space-y-1.5">
      <div className="progress-bar rounded-full" />
      <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--color-ink-tertiary)] tabular">
        {steps.map((s, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">→</span>}
            <span>{s}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

// ───────────────────────────────────────────────────────────
// Button — quiet, precise. Two variants.
// ───────────────────────────────────────────────────────────

export function Button({
  children,
  onClick,
  variant = 'default',
  size = 'md',
  disabled,
  type = 'button',
  className,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'default' | 'primary' | 'ghost'
  size?: 'sm' | 'md'
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-[6px] transition-colors whitespace-nowrap'
  const sizeCls = size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-8 px-3 text-[13px]'
  const variantCls = {
    default:
      'border border-[var(--color-ink)] text-[var(--color-ink)] bg-[var(--color-surface)] hover:bg-[var(--color-canvas)]',
    primary:
      'bg-[var(--color-ink)] text-white hover:bg-black border border-[var(--color-ink)]',
    ghost: 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-canvas)]',
  }[variant]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        base,
        sizeCls,
        variantCls,
        disabled && 'opacity-40 cursor-not-allowed hover:bg-transparent',
        className
      )}
    >
      {children}
    </button>
  )
}

// ───────────────────────────────────────────────────────────
// Benchmark row — "68% · peer median 79% · top quartile 86%"
// ───────────────────────────────────────────────────────────

export function BenchmarkLine({
  label,
  ours,
  peerMedian,
  topQuartile,
  tone = 'neutral',
}: {
  label?: string
  ours: string
  peerMedian: string
  topQuartile?: string
  tone?: 'positive' | 'negative' | 'neutral'
}) {
  const toneCls =
    tone === 'positive'
      ? 'text-[var(--color-positive)]'
      : tone === 'negative'
        ? 'text-[var(--color-negative)]'
        : 'text-[var(--color-ink)]'
  return (
    <div className="flex items-baseline gap-2 text-[12.5px] tabular">
      {label && <span className="text-[var(--color-ink-muted)]">{label}</span>}
      <span className={cx('font-medium', toneCls)}>{ours}</span>
      <span className="text-[var(--color-ink-tertiary)]">·</span>
      <span className="text-[var(--color-ink-muted)]">peer median {peerMedian}</span>
      {topQuartile && (
        <>
          <span className="text-[var(--color-ink-tertiary)]">·</span>
          <span className="text-[var(--color-ink-muted)]">top quartile {topQuartile}</span>
        </>
      )}
    </div>
  )
}
