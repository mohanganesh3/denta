/**
 * ClaimsPosted.tsx — Rich card for auto-posted claims summary.
 */
import { autoPostedClaims, autoPostedAvgDays, getAutoPostedByCarrier } from '@/data/claimsData'
import { formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'

export function ClaimsPosted() {
  const byCarrier = getAutoPostedByCarrier()
  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Auto-posted claims</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {autoPostedClaims.length} clean claims · avg {autoPostedAvgDays}d to payment
            </p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[380px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                <th className="px-4 py-2 font-medium">Carrier</th>
                <th className="px-2 py-2 font-medium text-right">Count</th>
                <th className="px-2 py-2 font-medium text-right">Total</th>
                <th className="px-4 py-2 font-medium text-right">Avg days</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(byCarrier).sort(([,a],[,b]) => b.count - a.count).map(([carrier, data]) => (
                <tr key={carrier} className="hairline-t">
                  <td className="px-4 py-2 text-[var(--color-ink)] font-medium">{carrier}</td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">{data.count}</td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">{formatCurrency(data.total)}</td>
                  <td className="px-4 py-2 text-right tabular text-[var(--color-ink-muted)]">{data.avgDays}d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </AgentBubble>
  )
}
