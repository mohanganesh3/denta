/**
 * ARBreakdown.tsx — Turn 1 answer.
 *
 * Shows: brief prose, a progress-strip of steps executed, the AR-by-carrier
 * table, and a pattern-match callout pinning the Delta Dental D2740 issue.
 */

import {
  arAging,
  arTotal,
  carrierAR,
  benchmarks,
  formatCurrency,
} from '@/data/practice'
import { AgentBubble } from './Bubble'
import { BenchmarkLine, Card, SourceBadge } from '../primitives'

export function ARBreakdown() {
  const ar90Pct = (arAging.find(b => b.bucket === '90+ days')!.amount / arTotal) * 100
  const bench = benchmarks.find(b => b.metric === 'AR > 90 days (% of total AR)')!

  return (
    <AgentBubble variant="rich">
      {/* Prose */}
      <div className="bg-[var(--color-agent-bubble)] rounded-[10px] px-4 py-3 text-[14px] leading-[1.55] text-[var(--color-ink)]">
        <p>
          AR over 90 days sits at <span className="tabular font-medium">$7,540</span>
          , which is <span className="tabular font-medium">17.4%</span> of your total AR
          versus a peer median of <span className="tabular font-medium">8.5%</span>.
          The growth is almost entirely one carrier: Delta Dental PPO.
        </p>
        <p className="mt-2">
          Three porcelain crown claims (CDT D2740) for the same procedure code
          stalled 67+ days ago. Each is missing pre-auth documentation. That's
          the pattern.
        </p>
      </div>

      {/* Carrier table */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 hairline-b">
          <div>
            <h3 className="text-[13px] font-medium">AR by carrier</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {bench.sampleSize}-practice benchmark available for comparison
            </p>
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
            {carrierAR.map(row => (
              <tr
                key={row.carrier}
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
                  {formatCurrency(row.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </Card>

      {/* Benchmark call-out */}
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

      <p className="text-[12.5px] text-[var(--color-ink-muted)] leading-snug px-1">
        Want me to draft appeals for the three stalled claims? They would go to
        your approval queue — nothing submitted without your review.
      </p>
    </AgentBubble>
  )
}
