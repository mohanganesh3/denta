/**
 * ARAgingWidget.tsx — AR aging visualization + 90+ callout.
 */

import { useQuery } from '@tanstack/react-query'
import { useAskDenta } from '@/lib/useAskDenta'
import { useStore } from '@/lib/store'
import { AlertTriangle, ArrowRight, Loader2 } from 'lucide-react'
import { DentaMark } from '../DentaMark'
import { formatCurrency } from '@/lib/format'
import { Tooltip } from '../primitives'
import { api } from '@/lib/api/client'

const COLORS: Record<string, string> = {
  '0-30 days':  'var(--color-ink)',
  '31-60 days': '#525A68',
  '61-90 days': '#8B93A1',
  '90+ days':   'var(--color-negative)',
}

export function ARAgingWidget() {
  const { ask } = useAskDenta()
  const { setPage } = useStore()

  const { data: arData, isLoading: arLoading } = useQuery({
    queryKey: ['ar-aging'],
    queryFn: () => api.get<any>('/ar-aging'),
  })

  const { data: benchmarks, isLoading: benchLoading } = useQuery({
    queryKey: ['benchmarks'],
    queryFn: () => api.get<any[]>('/benchmarks'),
  })

  if (arLoading || benchLoading || !arData || !benchmarks) {
    return (
      <div className="h-[240px] rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)] flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 text-[var(--color-ink-tertiary)] animate-spin" />
        <span className="text-[11px] text-[var(--color-ink-tertiary)]">Reconciling AR buckets...</span>
      </div>
    )
  }

  const buckets = arData.buckets ?? []
  const arTotal = arData.arTotal ?? buckets.reduce((sum: number, b: { amount: number }) => sum + b.amount, 0)
  const bench = benchmarks.find(b => b.metric === 'AR > 90 days (% of total AR)')!
  const ar90 = buckets.find((b: any) => b.bucket === '90+ days')?.amount || 0
  const ar90Pct = (ar90 / arTotal) * 100

  const onAsk = () => {
    ask('Why is AR aging getting worse, and what is driving the 90+ bucket?', {
      workflow: 'ar-aging',
    })
  }

  return (
    <div
      className="p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className="flex items-baseline justify-between mb-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">
            <Tooltip content="Accounts Receivable aging — money owed to your practice by insurance companies and patients, grouped by how long it's been outstanding. Older = harder to collect." side="bottom">
              AR aging
            </Tooltip>
          </h2>
          <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
            Total {formatCurrency(arTotal)} · QuickBooks × Dentrix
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

      {/* Stacked bar */}
      <div className="h-5 flex rounded-[6px] overflow-hidden border border-[var(--color-hairline)]">
        {buckets.map((b: any) => {
          const pct = (b.amount / arTotal) * 100
          return (
            <div
              key={b.bucket}
              style={{ width: pct + '%', background: COLORS[b.bucket] }}
              title={`${b.bucket}: ${formatCurrency(b.amount)} (${pct.toFixed(1)}%)`}
            />
          )
        })}
      </div>

      {/* Legend */}
      <div className="grid grid-cols-4 gap-2 mt-3">
        {buckets.map((b: any) => (
          <div key={b.bucket} className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-[2px]" style={{ background: COLORS[b.bucket] }} />
              <span className="text-[10.5px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)]">
                {b.bucket}
              </span>
            </div>
            <span className="tabular text-[13px] font-medium text-[var(--color-ink)]">
              {formatCurrency(b.amount)}
            </span>
          </div>
        ))}
      </div>

      {/* 90+ callout */}
      <div className="mt-3 p-2.5 rounded-[6px] bg-[var(--color-negative-wash)] border border-[color:rgb(180_50_26_/_0.18)] flex items-start gap-2">
        <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-negative)] flex-shrink-0 mt-[2px]" strokeWidth={2} />
        <div className="text-[12px] leading-snug">
          <span className="font-medium text-[var(--color-ink)]">
            AR 90+ is {ar90Pct.toFixed(1)}%
          </span>
          <span className="text-[var(--color-ink-muted)]">
            {' '}of your total — peer median is {bench.peerMedian}%. Delta Dental crown claims are the primary driver.
          </span>
        </div>
      </div>

      {/* Navigate link */}
      <button
        onClick={() => setPage('claims')}
        className="mt-3 w-full flex items-center justify-center gap-1.5 h-7 rounded-[6px] border border-[var(--color-hairline)] text-[11.5px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-ink)] transition-colors"
      >
        View claims
        <ArrowRight className="w-3 h-3" strokeWidth={2} />
      </button>
    </div>
  )
}
