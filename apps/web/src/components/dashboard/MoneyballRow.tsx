/**
 * MoneyballRow.tsx — the four metrics that actually predict profitability.
 *
 * One row per metric, with a horizontal benchmark bar showing where our
 * practice sits between peer median and top quartile. Source: Jack's
 * "What Dental Practices Can Learn from Moneyball" blog post.
 */

import { benchmarks, benchmarkCohortSize, formatPercent, formatCurrency, getMoneyballKpis } from '@/data/practice'
import { cx } from '@/lib/util'
import { useAskDenta } from '@/lib/useAskDenta'
import { DentaMark } from '../DentaMark'

function formatVal(value: number, unit: 'currency' | 'percent' | 'number' | 'days'): string {
  switch (unit) {
    case 'currency': return formatCurrency(value)
    case 'percent':  return formatPercent(value, value % 1 === 0 ? 0 : 1)
    case 'days':     return value.toFixed(0) + 'd'
    default:         return String(value)
  }
}

function MoneyballRow({ metric, ours, peerMedian, topQuartile, direction, unit }: {
  metric: string
  ours: number
  peerMedian: number
  topQuartile: number
  direction: 'higher-better' | 'lower-better'
  unit: 'currency' | 'percent' | 'number' | 'days'
}) {
  // Scale: from min(ours, peerMedian, topQuartile) to max
  const vals = [ours, peerMedian, topQuartile]
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const range = hi - lo || 1
  const pctOf = (v: number) => Math.max(4, Math.min(96, ((v - lo) / range) * 100))

  const isGood = direction === 'higher-better' ? ours >= peerMedian : ours <= peerMedian
  const barColor = isGood ? 'var(--color-positive)' : 'var(--color-negative)'

  return (
    <div className="py-3 hairline-b last:border-b-0">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[13px] text-[var(--color-ink)] font-medium">{metric}</span>
        <div className="flex items-baseline gap-3 text-[12px] tabular">
          <span className={cx('font-medium', isGood ? 'text-[var(--color-positive)]' : 'text-[var(--color-negative)]')}>
            {formatVal(ours, unit)}
          </span>
          <span className="text-[var(--color-ink-tertiary)]">
            peer median <span className="text-[var(--color-ink-muted)]">{formatVal(peerMedian, unit)}</span>
          </span>
          <span className="text-[var(--color-ink-tertiary)]">
            top quartile <span className="text-[var(--color-ink-muted)]">{formatVal(topQuartile, unit)}</span>
          </span>
        </div>
      </div>

      <div className="relative h-1.5 rounded-full bg-[var(--color-canvas)] border border-[var(--color-hairline)]">
        {/* peer median tick */}
        <div
          className="absolute top-[-3px] bottom-[-3px] w-[1px] bg-[var(--color-ink-tertiary)]"
          style={{ left: `${pctOf(peerMedian)}%` }}
          aria-hidden="true"
        />
        {/* top quartile tick */}
        <div
          className="absolute top-[-3px] bottom-[-3px] w-[1px] bg-[var(--color-ink-muted)]"
          style={{ left: `${pctOf(topQuartile)}%` }}
          aria-hidden="true"
        />
        {/* ours dot */}
        <div
          className="absolute top-[-4px] w-[10px] h-[10px] rounded-full border-2 border-white"
          style={{ left: `calc(${pctOf(ours)}% - 5px)`, background: barColor, boxShadow: 'var(--shadow-xs)' }}
          aria-hidden="true"
        />
      </div>
    </div>
  )
}

export function MoneyballRowWidget() {
  const { ask } = useAskDenta()
  const moneyball = getMoneyballKpis()

  const byLabel: Record<string, (typeof benchmarks)[number]> = {}
  for (const b of benchmarks) byLabel[b.metric] = b

  const onAsk = () => {
    ask('Of the four Moneyball metrics, which one should I focus on this month and why?', {
      workflow: 'moneyball',
    })
  }

  return (
    <div
      className="p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className="flex items-start justify-between mb-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">
            Moneyball metrics
          </h2>
          <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
            The four that actually predict profitability · benchmarked against {benchmarkCohortSize} similar practices on Denta Pro
          </p>
        </div>
        <button
          onClick={onAsk}
          className="flex items-center gap-1 text-[11.5px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] px-2 py-1 rounded-[5px] hover:bg-[var(--color-canvas)]"
        >
          <DentaMark variant="agent" size={11} />
          Ask
        </button>
      </div>

      <div className="mt-2">
        {moneyball.map(k => {
          const bench = byLabel[k.label]
          if (!bench) return null
          return (
            <MoneyballRow
              key={k.id}
              metric={k.label}
              ours={typeof bench.ourValue === 'number' ? bench.ourValue : 0}
              peerMedian={typeof bench.peerMedian === 'number' ? bench.peerMedian : 0}
              topQuartile={typeof bench.topQuartile === 'number' ? bench.topQuartile : 0}
              direction={bench.direction}
              unit={bench.unit}
            />
          )
        })}
      </div>
    </div>
  )
}
