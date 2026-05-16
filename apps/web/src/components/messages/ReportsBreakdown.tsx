/**
 * ReportsBreakdown.tsx — Rich card for monthly close package.
 *
 * Reads from the `mayClose` data shape: `reconciliationSteps` (the Gross-
 * Production-to-Net-Collections walk) and `pnl` (revenue/expense lines).
 * Net revenue is the first revenue line; total overhead is the sum of
 * expense lines; net income is `mayClose.netIncome`.
 */
import { mayClose } from '@/data/workflows'
import { formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'

export function ReportsBreakdown() {
  const netRevenue = mayClose.pnl.find(l => l.category === 'revenue')?.amount ?? 0
  const totalOverhead = mayClose.pnl
    .filter(l => l.category === 'expense')
    .reduce((sum, l) => sum + l.amount, 0)

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">{mayClose.month} close package</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">P&L summary · CPA-ready</p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /><SourceBadge source="Gusto" /></div>
        </div>
        {/* Revenue reconciliation */}
        <div className="px-4 py-3 hairline-b">
          <p className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium mb-2">Revenue reconciliation</p>
          <div className="space-y-1.5">
            {mayClose.reconciliationSteps.map((step, i) => (
              <div key={i} className="flex items-baseline justify-between text-[12px]">
                <span className="text-[var(--color-ink-muted)]">{step.label}</span>
                <span className="tabular font-medium text-[var(--color-ink)]">
                  {step.amount === 0 ? formatCurrency(step.cumulative) : formatCurrency(step.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
        {/* Key P&L lines */}
        <div className="px-4 py-3 hairline-b">
          <p className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium mb-2">P&L highlights</p>
          <div className="space-y-1.5">
            {[
              { label: 'Net revenue', value: netRevenue },
              { label: 'Total overhead', value: totalOverhead },
              { label: 'Net income', value: mayClose.netIncome },
            ].map(row => (
              <div key={row.label} className="flex items-baseline justify-between text-[12px]">
                <span className="text-[var(--color-ink-muted)]">{row.label}</span>
                <span className="tabular font-semibold text-[var(--color-ink)]">{formatCurrency(row.value)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="px-4 py-2.5 bg-[var(--color-canvas)] text-[11px] text-[var(--color-ink-tertiary)]">
          Net income is {mayClose.netIncomePctOfRevenue.toFixed(1)}% of revenue — within the {mayClose.benchmarkRangeLow}–{mayClose.benchmarkRangeHigh}% target band.
        </div>
      </Card>
    </AgentBubble>
  )
}
