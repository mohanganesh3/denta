/**
 * MoneyballRow.tsx — the four metrics that actually predict profitability.
 *
 * One row per metric, with a horizontal benchmark bar showing where our
 * practice sits between peer median and top quartile. Source: Jack's
 * "What Dental Practices Can Learn from Moneyball" blog post.
 */

import { useQuery } from '@tanstack/react-query'
import { cx } from '@/lib/util'
import { useAskDenta } from '@/lib/useAskDenta'
import { DentaMark } from '../DentaMark'
import { formatCurrency, formatPercent } from '@/lib/format'
import { api } from '@/lib/api/client'
import { Loader2 } from 'lucide-react'
import { Tooltip } from '../primitives'

/** Plain-English tooltips for dental jargon */
const METRIC_TOOLTIPS: Record<string, string> = {
  'Net production per exam': 'Revenue generated per patient exam after insurance adjustments. Higher means you\'re doing more productive procedures per visit.',
  'Case acceptance': 'Percentage of treatment plans patients say "yes" to. Higher means patients trust your recommendations.',
  'Schedule utilization': 'How much of your available chair time is actually booked with patients. Empty chairs = lost revenue.',
  'Collection rate': 'Percentage of billed production you actually collect. 95%+ is healthy; below 90% signals billing or insurance issues.',
  'Hygiene reappointment': 'Percentage of hygiene patients who schedule their next cleaning before leaving. The #1 driver of patient retention.',
  'AR aging 90+ pct': 'Percentage of your accounts receivable that is 90+ days old. High values mean money is stuck with insurance companies.',
}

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
        <span className="text-[13px] text-[var(--color-ink)] font-medium">
          {METRIC_TOOLTIPS[metric] ? (
            <Tooltip content={METRIC_TOOLTIPS[metric]} side="bottom">{metric}</Tooltip>
          ) : metric}
        </span>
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
        <div
          className="absolute top-[-3px] bottom-[-3px] w-[1px] bg-[var(--color-ink-tertiary)]"
          style={{ left: `${pctOf(peerMedian)}%` }}
          aria-hidden="true"
        />
        <div
          className="absolute top-[-3px] bottom-[-3px] w-[1px] bg-[var(--color-ink-muted)]"
          style={{ left: `${pctOf(topQuartile)}%` }}
          aria-hidden="true"
        />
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

  const { data: kpis, isLoading: kpisLoading } = useQuery({
    queryKey: ['kpis-moneyball'],
    queryFn: () => api.get<any[]>('/kpis?moneyball=true'),
  })

  const { data: benchmarks, isLoading: benchmarksLoading } = useQuery({
    queryKey: ['benchmarks'],
    queryFn: () => api.get<any[]>('/benchmarks'),
  })

  const isLoading = kpisLoading || benchmarksLoading

  const byLabel: Record<string, any> = {}
  if (benchmarks) {
    for (const b of benchmarks) byLabel[b.metric] = b
  }

  const onAsk = () => {
    ask('Of the four Moneyball metrics, which one should I focus on this month and why?', {
      workflow: 'moneyball',
    })
  }

  if (isLoading) {
    return (
      <div className="h-[240px] rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)] flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 text-[var(--color-brand)] animate-spin" />
        <span className="text-[11px] text-[var(--color-ink-tertiary)]">Loading peer benchmarks...</span>
      </div>
    )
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
            The four that actually predict profitability · benchmarked against similar practices on Denta Pro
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
        {kpis?.map(k => {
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
