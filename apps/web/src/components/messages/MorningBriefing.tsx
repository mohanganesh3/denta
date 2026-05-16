/**
 * MorningBriefing.tsx — the pre-rendered first agent message.
 *
 * The first wow moment. Framed by the four Moneyball metrics from
 * Jack's blog post. Three anomaly chips flag the things worth a look.
 */

import { practice, benchmarks, getMoneyballKpis, treatmentPlans, formatPercent, formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { BenchmarkLine, Card, SourceBadge, StatusDot } from '../primitives'

export function MorningBriefing() {
  const moneyball = getMoneyballKpis()

  // map each moneyball kpi to its benchmark row for peer comparison
  const byMetric: Record<string, (typeof benchmarks)[number]> = {}
  for (const b of benchmarks) byMetric[b.metric] = b
  const getBench = (label: string) => byMetric[label]

  const formatValue = (b: (typeof benchmarks)[number], v: number | string): string => {
    if (typeof v === 'string') return v
    if (b.unit === 'currency') return formatCurrency(v)
    if (b.unit === 'percent') return formatPercent(v, v % 1 === 0 ? 0 : 1)
    return String(v)
  }

  const toneForKpi = (kpi: (typeof moneyball)[number]): 'positive' | 'negative' | 'neutral' => {
    if (kpi.status === 'flagged') return 'negative'
    if (kpi.status === 'watch') return 'negative'
    return 'positive'
  }

  return (
    <AgentBubble variant="rich">
      {/* Narrative */}
      <div className="bg-[var(--color-agent-bubble)] rounded-[10px] px-4 py-3 text-[14px] text-[var(--color-ink)] leading-[1.55]">
        <p>
          Good morning. I walked through Dentrix, QuickBooks, and Gusto overnight.
          Here's your{' '}
          <span className="font-medium">{practice.reportingDate}</span> briefing,
          framed by the four Moneyball metrics for your practice.
        </p>
      </div>

      {/* Moneyball metric card */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 hairline-b">
          <div>
            <h3 className="text-[13px] font-medium text-[var(--color-ink)]">
              Moneyball metrics
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              The four that actually predict profitability — per trydenta.com/blog
            </p>
          </div>
          <SourceBadge source="Benchmarks · Denta Pro" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {moneyball.map(kpi => {
            const bench = getBench(kpi.label)
            const tone = toneForKpi(kpi)
            return (
              <div key={kpi.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusDot status={kpi.status} />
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

      {/* Anomaly chips */}
      <div>
        <p className="text-[11px] uppercase tracking-[0.08em] text-[var(--color-ink-tertiary)] font-medium mb-2">
          Three things worth a look
        </p>
        <div className="grid grid-cols-3 gap-2">
          <AnomalyChip
            label="AR 90+ growing"
            value="$7,540"
            detail="3 Delta Dental claims · D2740 · missing pre-auth"
            tone="negative"
          />
          <AnomalyChip
            label="Reappointment drop"
            value="−6pt"
            detail="68% vs peer median 79% · concentrated in hygiene"
            tone="negative"
          />
          <AnomalyChip
            label="Schedule gap tomorrow"
            value="2–4 PM"
            detail={`Dr. Patel · 120 min · ${treatmentPlans.length} unscheduled plans in waitlist`}
            tone="neutral"
          />
        </div>
      </div>

      <p className="text-[12.5px] text-[var(--color-ink-muted)] leading-snug px-1">
        Ask me about any of these. Or use the quick questions below.
      </p>
    </AgentBubble>
  )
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
