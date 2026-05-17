/**
 * primitives.tsx — shared UI atoms.
 */

import type { ReactNode, ErrorInfo } from 'react'
import { Component, useState } from 'react'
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

// ───────────────────────────────────────────────────────────
// Skeleton — pulse placeholder for loading states
// ───────────────────────────────────────────────────────────

export function Skeleton({
  className,
  width,
  height,
  rounded = 'md',
}: {
  className?: string
  width?: string | number
  height?: string | number
  rounded?: 'sm' | 'md' | 'lg' | 'full'
}) {
  const r = { sm: '4px', md: '6px', lg: '10px', full: '9999px' }[rounded]
  return (
    <div
      className={cx('animate-pulse bg-[var(--color-hairline)]', className)}
      style={{
        width: typeof width === 'number' ? width + 'px' : width,
        height: typeof height === 'number' ? height + 'px' : height,
        borderRadius: r,
      }}
    />
  )
}

/** Pre-built skeleton layouts for common page patterns */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div
      className="p-4 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[8px] space-y-3"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <Skeleton width="40%" height={14} />
      <Skeleton width="60%" height={11} />
      <div className="space-y-2 mt-2">
        {Array.from({ length: lines }).map((_, i) => (
          <Skeleton key={i} width={`${85 - i * 10}%`} height={10} />
        ))}
      </div>
    </div>
  )
}

export function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Skeleton width={28} height={28} rounded="lg" />
      <div className="flex-1 space-y-1.5">
        <Skeleton width="45%" height={12} />
        <Skeleton width="70%" height={10} />
      </div>
      <Skeleton width={60} height={24} rounded="md" />
    </div>
  )
}

export function SkeletonTable({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-0 divide-y divide-[var(--color-hairline)]">
      <div className="flex items-center gap-4 py-2">
        {[1, 2, 3, 4].map(i => (
          <Skeleton key={i} width={`${20 + i * 5}%`} height={10} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-2.5">
          {[1, 2, 3, 4].map(j => (
            <Skeleton key={j} width={`${15 + j * 8}%`} height={11} />
          ))}
        </div>
      ))}
    </div>
  )
}

// ───────────────────────────────────────────────────────────
// ErrorBoundary — catches render crashes with retry
// ───────────────────────────────────────────────────────────

// ───────────────────────────────────────────────────────────

interface ErrorBoundaryProps {
  children: ReactNode
  fallback?: ReactNode
}
interface ErrorBoundaryState {
  error: Error | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback
      return (
        <div className="p-6 rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] text-center">
          <div className="w-10 h-10 rounded-full bg-[#fff5f5] flex items-center justify-center mx-auto mb-3">
            <span className="text-[var(--color-negative)] text-[18px]">!</span>
          </div>
          <p className="text-[13px] font-medium text-[var(--color-ink)] mb-1">Something went wrong</p>
          <p className="text-[11.5px] text-[var(--color-ink-muted)] mb-3">
            {this.state.error.message}
          </p>
          <button
            onClick={() => this.setState({ error: null })}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-[6px] border border-[var(--color-ink)] text-[12px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)] transition-colors"
          >
            Retry
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

// ───────────────────────────────────────────────────────────
// EmptyState — zero-data friendly message
// ───────────────────────────────────────────────────────────

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      {icon && (
        <div className="w-12 h-12 rounded-full bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <p className="text-[14px] font-medium text-[var(--color-ink)] mb-1">{title}</p>
      {description && (
        <p className="text-[12px] text-[var(--color-ink-muted)] max-w-[280px] leading-relaxed">
          {description}
        </p>
      )}
      {action && (
        <button
          onClick={action.onClick}
          className="mt-3 inline-flex items-center gap-1.5 h-7 px-3 rounded-[6px] border border-[var(--color-ink)] text-[12px] font-medium text-[var(--color-ink)] hover:bg-[var(--color-canvas)] transition-colors"
        >
          {action.label}
        </button>
      )}
    </div>
  )
}

// ───────────────────────────────────────────────────────────
// Tooltip — hover explanation for dental jargon
// ───────────────────────────────────────────────────────────

// Tooltip — hover explanation for dental jargon

export function Tooltip({
  children,
  content,
  side = 'top',
}: {
  children: ReactNode
  content: string
  side?: 'top' | 'bottom'
}) {
  const [show, setShow] = useState(false)

  return (
    <span
      className="relative inline-flex cursor-help"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
      tabIndex={0}
    >
      <span className="border-b border-dotted border-[var(--color-ink-tertiary)]">
        {children}
      </span>
      {show && (
        <span
          role="tooltip"
          className={cx(
            'absolute left-1/2 -translate-x-1/2 z-50 px-2.5 py-1.5 rounded-[6px] bg-[var(--color-ink)] text-white text-[11px] leading-snug whitespace-normal max-w-[240px] shadow-lg pointer-events-none',
            side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          )}
        >
          {content}
          <span
            className={cx(
              'absolute left-1/2 -translate-x-1/2 w-2 h-2 bg-[var(--color-ink)] rotate-45',
              side === 'top' ? 'top-full -mt-1' : 'bottom-full -mb-1'
            )}
          />
        </span>
      )}
    </span>
  )
}
