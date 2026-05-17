/**
 * MorningBriefing.tsx — the first agent message.
 *
 * Now renders from `data` prop (agent pipeline) with API fallback.
 * The data comes from the agent card payload, with API fallback if needed.
 */

import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { BenchmarkLine, Card, SourceBadge, StatusDot } from '../primitives'
import { formatCurrency, formatPercent } from '@/lib/format'
import { api } from '@/lib/api/client'

interface KpiItem {
  id: string
  label: string
  value: string
  raw: number
  unit: string
  moneyball?: boolean
  status: string
}

interface BenchmarkItem {
  metric: string
  peerMedian: number | string
  topQuartile: number | string
  unit: string
  sampleSize: number
}

export function MorningBriefing({ data }: { data?: any }) {
  // If data comes from agent, reconstruct. Otherwise fetch from API.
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

  const { data: fallbackPractice } = useQuery({
    queryKey: ['practice'],
    queryFn: () => api.get<{ name: string; reportingDate: string }>('/practice'),
    enabled: !data?.practice,
  })

  const rawKpis: KpiItem[] = data?.kpis ?? fallbackKpis ?? []
  const moneyball = rawKpis.filter((k: KpiItem) => k.moneyball)
  const benchmarks: BenchmarkItem[] = data?.benchmarks ?? fallbackBenchmarks ?? []
  const practiceDate = data?.practice?.reportingDate ?? fallbackPractice?.reportingDate ?? 'today'

  // Derive anomalies from data instead of hardcoding
  const anomalies = data?.anomalies ?? deriveAnomalies(moneyball, data)

  const byMetric: Record<string, BenchmarkItem> = {}
  for (const b of benchmarks) byMetric[b.metric] = b
  const getBench = (label: string) => byMetric[label]

  const formatValue = (b: BenchmarkItem, v: number | string): string => {
    if (typeof v === 'string') return v
    if (b.unit === 'currency') return formatCurrency(v)
    if (b.unit === 'percent') return formatPercent(v, v % 1 === 0 ? 0 : 1)
    return String(v)
  }

  const toneForKpi = (kpi: KpiItem): 'positive' | 'negative' | 'neutral' => {
    if (kpi.status === 'flagged') return 'negative'
    if (kpi.status === 'watch') return 'negative'
    return 'positive'
  }

  if (moneyball.length === 0) return null

  return (
    <AgentBubble variant="rich">
      {/* Narrative */}
      <div className="bg-[var(--color-agent-bubble)] rounded-[10px] px-4 py-3 text-[14px] text-[var(--color-ink)] leading-[1.55]">
        <p>
          Good morning. I walked through Dentrix, QuickBooks, and Gusto overnight.
          Here's your{' '}
          <span className="font-medium">{practiceDate}</span> briefing,
          framed by the four Moneyball metrics for your practice.
        </p>
      </div>

      {/* Moneyball metric card */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 hairline-b">
          <div>
            <h3 className="text-[13px] font-medium text-[var(--color-ink)]">
              Moneyball metrics
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — the 4 that predict profitability
              </span>
            </h3>
          </div>
          <SourceBadge source="Benchmarks · Denta Pro" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {moneyball.map((kpi: KpiItem) => {
            const bench = getBench(kpi.label)
            const tone = toneForKpi(kpi)
            return (
              <div key={kpi.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusDot status={kpi.status as any} />
                    <span className="text-[13px] text-[var(--color-ink)] font-medium">
                      {kpi.label}
                    </span>
                  </div>
                  {bench && (
                    <div className="mt-1 ml-[14px]">
                      <BenchmarkLine
                        ours={kpi.value}
                        peerMedian={formatValue(bench, bench.peerMedian)}
                        topQuartile={formatValue(bench, bench.topQuartile)}
                        tone={tone}
                      />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      {/* Anomaly chips — dynamically derived */}
      {anomalies.length > 0 && (
        <div>
          <p className="text-[11px] uppercase tracking-[0.08em] text-[var(--color-ink-tertiary)] font-medium mb-2">
            {anomalies.length} things worth a look
          </p>
          <div className="grid grid-cols-3 gap-2">
            {anomalies.slice(0, 3).map((a: { label: string; value: string; detail: string; tone: string }, i: number) => (
              <AnomalyChip key={i} {...a} tone={a.tone as 'positive' | 'negative' | 'neutral'} />
            ))}
          </div>
        </div>
      )}

      <p className="text-[12.5px] text-[var(--color-ink-muted)] leading-snug px-1">
        Ask me about any of these. Or use the quick questions below.
      </p>
    </AgentBubble>
  )
}

/** Derive anomalies from the KPI/AR data the agent actually fetched */
function deriveAnomalies(moneyball: KpiItem[], data?: any): Array<{ label: string; value: string; detail: string; tone: string }> {
  const anomalies: Array<{ label: string; value: string; detail: string; tone: string }> = []

  // Flag moneyball items that are below benchmark
  for (const kpi of moneyball) {
    if (kpi.status === 'flagged' || kpi.status === 'watch') {
      anomalies.push({
        label: kpi.label,
        value: kpi.value,
        detail: `Status: ${kpi.status}`,
        tone: 'negative',
      })
    }
  }

  // AR aging anomaly from agent data
  if (data?.arAging) {
    const arData = data.arAging
    const bucket90 = arData.buckets?.find((b: any) => b.bucket?.includes('90'))
    if (bucket90) {
      anomalies.push({
        label: 'AR 90+ growing',
        value: formatCurrency(bucket90.amount),
        detail: `Out of ${formatCurrency(arData.arTotal)} total AR`,
        tone: 'negative',
      })
    }
  }

  // Schedule gap anomaly
  if (data?.scheduleGaps) {
    const gaps = data.scheduleGaps
    if (Array.isArray(gaps) && gaps.length > 0) {
      const gap = gaps[0]
      anomalies.push({
        label: 'Schedule gap',
        value: `${gap.startTime}–${gap.endTime}`,
        detail: `${gap.provider || 'Provider'} · ${gap.chairMinutes || 60} min`,
        tone: 'neutral',
      })
    }
  }

  return anomalies.slice(0, 3)
}

function AnomalyChip({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: string
  detail: string
  tone: 'positive' | 'negative' | 'neutral'
}) {
  const valueColor =
    tone === 'negative'
      ? 'text-[var(--color-negative)]'
      : tone === 'positive'
        ? 'text-[var(--color-positive)]'
        : 'text-[var(--color-ink)]'
  return (
    <div className="p-3 rounded-[8px] bg-[var(--color-surface)] border border-[var(--color-hairline)]">
      <p className="text-[11px] text-[var(--color-ink-muted)] leading-tight">{label}</p>
      <p className={`font-display font-semibold text-[16px] tabular mt-1 ${valueColor}`}>
        {value}
      </p>
      <p className="text-[11px] text-[var(--color-ink-tertiary)] leading-snug mt-1">{detail}</p>
    </div>
  )
}
