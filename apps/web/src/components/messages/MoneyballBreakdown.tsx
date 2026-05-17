/**
 * MoneyballBreakdown.tsx — Rich card for moneyball metrics.
 *
 * Renders from the `data` prop passed through the agent pipeline.
 * Falls back to API fetch if no data is provided (e.g. proactive alert).
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { cx } from '@/lib/util'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'

interface KpiItem {
  id: string
  label: string
  value: string
  raw: number
  unit: string
  moneyball?: boolean
  goal?: string
  status: string
  delta?: { value: string; direction: string; vs: string }
}

interface BenchmarkItem {
  metric: string
  ourValue: number | string
  peerMedian: number | string
  topQuartile: number | string
  unit: string
  sampleSize: number
  direction: string
}

export function MoneyballBreakdown({ data }: { data?: any }) {
  // If data comes from agent, use it. Otherwise fall back to API.
  const { data: fallbackKpis } = useQuery({
    queryKey: ['kpis', 'moneyball'],
    queryFn: () => api.get<KpiItem[]>('/kpis?moneyball=true'),
    enabled: !data?.kpis,
  })

  const { data: fallbackBenchmarks } = useQuery({
    queryKey: ['benchmarks'],
    queryFn: () => api.get<BenchmarkItem[]>('/benchmarks'),
    enabled: !data?.benchmarks,
  })

  const rawKpis: KpiItem[] = data?.kpis ?? fallbackKpis ?? []
  const moneyball = rawKpis.filter((k: KpiItem) => k.moneyball)
  const benchmarks: BenchmarkItem[] = data?.benchmarks ?? fallbackBenchmarks ?? []

  if (moneyball.length === 0) return null

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">
              Moneyball metrics
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — the 4 that predict profitability
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">Peer benchmark comparison · {benchmarks[0]?.sampleSize ?? 42}-practice cohort</p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /></div>
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {moneyball.map((k: KpiItem) => {
            const bench = benchmarks.find((b: BenchmarkItem) => b.metric === k.label)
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
