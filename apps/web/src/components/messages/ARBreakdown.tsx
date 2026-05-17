/**
 * ARBreakdown.tsx — Turn 1 answer.
 *
 * Shows: brief prose, a progress-strip of steps executed, the AR-by-carrier
 * table, and a pattern-match callout pinning the Delta Dental D2740 issue.
 */

import { AgentBubble } from './Bubble'
import { BenchmarkLine, Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/client'

interface ARData {
  buckets: Array<{ bucket: string; amount: number }>
  arTotal: number
  carrierAR: Array<{
    carrier: string
    current: number
    d31_60: number
    d61_90: number
    d90plus: number
    total: number
    flag?: string
  }>
}

type ARCardData = ARData | { arAging?: ARData }

export function ARBreakdown({ data }: { data?: ARCardData }) {
  const { data: benchmarks } = useQuery({
    queryKey: ['benchmarks'],
    queryFn: () => api.get<any[]>('/benchmarks'),
  })

  const source = unwrapArData(data)
  if (!source) return null

  const buckets = Array.isArray(source.buckets) ? source.buckets : []
  const arTotal = source.arTotal ?? 0
  const carrierAR = Array.isArray(source.carrierAR) ? source.carrierAR : []
  const safeTotal = arTotal || buckets.reduce((sum, b) => sum + b.amount, 0)
  const ar90Bucket = buckets.find(b => b.bucket === '90+ days')
  const ar90Pct = ar90Bucket && safeTotal ? (ar90Bucket.amount / safeTotal) * 100 : 0
  const bench = benchmarks?.find(b => b.metric === 'AR > 90 days (% of total AR)')

  return (
    <AgentBubble variant="rich">
      {/* Prose */}
      <div className="bg-[var(--color-agent-bubble)] rounded-[10px] px-4 py-3 text-[14px] leading-[1.55] text-[var(--color-ink)]">
        <p>
          AR over 90 days sits at <span className="tabular font-medium">{formatCurrency(ar90Bucket?.amount || 0)}</span>
          , which is <span className="tabular font-medium">{ar90Pct.toFixed(1)}%</span> of your total AR
          {bench && (
            <> versus a peer median of <span className="tabular font-medium">{bench.peerMedian}%</span>.</>
          )}
        </p>
      </div>

      {/* Carrier table */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 hairline-b">
          <div>
            <h3 className="text-[13px] font-medium">AR by carrier</h3>
            {bench && (
              <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
                {bench.sampleSize}-practice benchmark available for comparison
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <SourceBadge source="QuickBooks" />
            <SourceBadge source="Dentrix" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] min-w-[480px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                <th className="px-4 py-2 font-medium">Carrier</th>
                <th className="px-2 py-2 font-medium text-right">0–30</th>
                <th className="px-2 py-2 font-medium text-right">31–60</th>
                <th className="px-2 py-2 font-medium text-right">61–90</th>
                <th className="px-2 py-2 font-medium text-right">90+</th>
                <th className="px-4 py-2 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {carrierAR.map((row, i) => (
                <tr
                  key={i}
                  className={
                    row.flag === 'pattern-match'
                      ? 'bg-[var(--color-negative-wash)]'
                      : 'hairline-t'
                  }
                >
                  <td className="px-4 py-2 align-middle">
                    <div className="flex items-center gap-2">
                      <span>{row.carrier}</span>
                      {row.flag === 'pattern-match' && (
                        <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-negative)] font-medium">
                          pattern match
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                    {formatCurrency(row.current)}
                  </td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                    {formatCurrency(row.d31_60)}
                  </td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                    {formatCurrency(row.d61_90)}
                  </td>
                  <td
                    className={
                      'px-2 py-2 text-right tabular font-medium ' +
                      (row.d90plus >= 1000 ? 'text-[var(--color-negative)]' : 'text-[var(--color-ink-muted)]')
                    }
                  >
                    {formatCurrency(row.d90plus)}
                  </td>
                  <td className="px-4 py-2 text-right tabular font-medium text-[var(--color-ink)]">
                    {formatCurrency(row.total || row.current + row.d31_60 + row.d61_90 + row.d90plus)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Benchmark call-out */}
      {bench && (
        <div className="px-1">
          <BenchmarkLine
            label="AR > 90 days as % of total AR"
            ours={ar90Pct.toFixed(1) + '%'}
            peerMedian={bench.peerMedian + '%'}
            topQuartile={bench.topQuartile + '%'}
            tone="negative"
          />
          <p className="text-[11px] text-[var(--color-ink-tertiary)] leading-snug mt-1 tabular">
            Cohort: {bench.sampleSize} similar multi-provider GPs on Denta Pro (anonymized).
          </p>
        </div>
      )}
    </AgentBubble>
  )
}

function unwrapArData(data?: ARCardData): ARData | null {
  if (!data) return null
  const candidate = 'arAging' in data ? data.arAging : data
  if (!candidate) return null
  if (!('buckets' in candidate) || !('carrierAR' in candidate)) return null
  return candidate
}
