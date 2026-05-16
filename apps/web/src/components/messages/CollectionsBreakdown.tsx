/**
 * CollectionsBreakdown.tsx — Rich card for collections drill-down.
 */
import { collectionsBySource, collectionsByCarrier } from '@/data/kpiBreakdowns'
import { formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'

export function CollectionsBreakdown() {
  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Collections breakdown</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">By source and carrier · MTD</p>
          </div>
          <div className="flex gap-1"><SourceBadge source="QuickBooks" /><SourceBadge source="Dentrix" /></div>
        </div>
        {/* By source */}
        <div className="grid grid-cols-3 gap-px bg-[var(--color-hairline)]">
          {collectionsBySource.map(s => (
            <div key={s.source} className="bg-[var(--color-surface)] p-3">
              <div className="text-[10px] uppercase tracking-[0.05em] font-medium text-[var(--color-ink-tertiary)] mb-1">{s.source}</div>
              <div className="font-display font-semibold text-[15px] tabular text-[var(--color-ink)]">{formatCurrency(Math.abs(s.amount))}</div>
              {s.pctOfTotal > 0 && <div className="text-[10.5px] text-[var(--color-ink-tertiary)] tabular">{s.pctOfTotal}%</div>}
            </div>
          ))}
        </div>
        {/* By carrier */}
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[380px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                <th className="px-4 py-2 font-medium">Carrier</th>
                <th className="px-2 py-2 font-medium text-right">Collected</th>
                <th className="px-2 py-2 font-medium text-right">Outstanding</th>
                <th className="px-4 py-2 font-medium text-right">Avg days</th>
              </tr>
            </thead>
            <tbody>
              {collectionsByCarrier.map(c => (
                <tr key={c.carrier} className="hairline-t">
                  <td className="px-4 py-2 text-[var(--color-ink)] font-medium">{c.carrier}</td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-positive)]">{formatCurrency(c.collected)}</td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-warning)]">{formatCurrency(c.outstanding)}</td>
                  <td className="px-4 py-2 text-right tabular text-[var(--color-ink-muted)]">{c.avgDaysToPayment}d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </AgentBubble>
  )
}
