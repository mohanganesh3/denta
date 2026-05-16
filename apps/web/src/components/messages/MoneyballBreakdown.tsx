/**
 * MoneyballBreakdown.tsx — Rich card for moneyball metrics.
 */
import { kpis, benchmarks, formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { cx } from '@/lib/util'

export function MoneyballBreakdown() {
  const moneyball = kpis.filter(k => k.moneyball)
  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Moneyball metrics</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">Peer benchmark comparison · 42-practice cohort</p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /></div>
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {moneyball.map(k => {
            const bench = benchmarks.find(b => b.metric === k.label)
            return (
              <div key={k.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between mb-1">
                  <span className="text-[12px] font-medium text-[var(--color-ink)]">{k.label}</span>
                  <span className={cx('text-[10px] px-1.5 py-0.5 rounded font-medium',
                    k.status === 'flagged' ? 'bg-[var(--color-negative-wash)] text-[var(--color-negative)]' :
                    k.status === 'watch' ? 'bg-[var(--color-warning-wash)] text-[var(--color-warning)]' :
                    'bg-[var(--color-positive-wash)] text-[var(--color-positive)]'
                  )}>{k.status}</span>
                </div>
                <div className="flex items-end gap-3">
                  <span className="font-display font-semibold text-[18px] tabular text-[var(--color-ink)]">{k.value}</span>
                  {bench && (
                    <span className="text-[11px] text-[var(--color-ink-tertiary)] mb-0.5">
                      peer {bench.unit === 'currency' ? formatCurrency(Number(bench.peerMedian)) : `${bench.peerMedian}%`}
                      {' · '}top {bench.unit === 'currency' ? formatCurrency(Number(bench.topQuartile)) : `${bench.topQuartile}%`}
                    </span>
                  )}
                </div>
                {bench && (
                  <div className="mt-1.5 h-1.5 rounded-full bg-[var(--color-hairline)] overflow-hidden relative">
                    <div className="absolute h-full bg-[var(--color-ink)] rounded-full" style={{ width: `${Math.min(100, (Number(k.raw) / Number(bench.topQuartile)) * 100)}%` }} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Card>
    </AgentBubble>
  )
}
