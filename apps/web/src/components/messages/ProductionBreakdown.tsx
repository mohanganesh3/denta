/**
 * ProductionBreakdown.tsx — Rich card for production drill-down.
 */
import { productionByProvider, productionByCategory } from '@/data/kpiBreakdowns'
import { formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'

export function ProductionBreakdown() {
  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Production breakdown</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">By provider and procedure category · MTD</p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /></div>
        </div>
        {/* By provider */}
        <div className="divide-y divide-[var(--color-hairline)]">
          {productionByProvider.map(p => (
            <div key={p.providerId} className="px-4 py-2.5">
              <div className="flex items-baseline justify-between">
                <span className="text-[12.5px] font-medium text-[var(--color-ink)]">{p.providerName}</span>
                <span className="font-display font-semibold text-[14px] tabular text-[var(--color-ink)]">{formatCurrency(p.production)}</span>
              </div>
              <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
                {p.role} · {p.procedureCount} procedures · top: {p.topProcedures[0].cdtCode} ({p.topProcedures[0].count}×)
              </div>
            </div>
          ))}
        </div>
        {/* By category */}
        <div className="px-4 py-2.5 hairline-t bg-[var(--color-canvas)]">
          <p className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium mb-2">By category</p>
          <div className="space-y-1">
            {productionByCategory.slice(0, 5).map(c => (
              <div key={c.category} className="flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-[var(--color-hairline)] overflow-hidden">
                  <div className="h-full bg-[var(--color-ink)] rounded-full" style={{ width: `${c.pctOfTotal}%` }} />
                </div>
                <span className="text-[11px] text-[var(--color-ink-muted)] w-20 truncate">{c.category}</span>
                <span className="text-[11px] tabular text-[var(--color-ink)] font-medium w-14 text-right">{c.pctOfTotal}%</span>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </AgentBubble>
  )
}
