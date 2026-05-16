/**
 * ARAgingWidget.tsx — AR aging visualization + 90+ callout.
 */

import { arAging, arTotal, benchmarks, formatCurrency } from '@/data/practice'
import { useAskDenta } from '@/lib/useAskDenta'
import { AlertTriangle } from 'lucide-react'
import { DentaMark } from '../DentaMark'

const COLORS: Record<string, string> = {
  '0-30 days':  'var(--color-ink)',
  '31-60 days': '#525A68',
  '61-90 days': '#8B93A1',
  '90+ days':   'var(--color-negative)',
}

export function ARAgingWidget() {
  const { ask } = useAskDenta()
  const bench = benchmarks.find(b => b.metric === 'AR > 90 days (% of total AR)')!
  const ar90 = arAging.find(b => b.bucket === '90+ days')!.amount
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
            AR aging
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
        {arAging.map(b => {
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
        {arAging.map(b => (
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
            {' '}of your total — peer median is {bench.peerMedian}%. Three Delta Dental D2740 claims stalled with missing pre-auth drive most of it.
          </span>
        </div>
      </div>
    </div>
  )
}
