/**
 * InventoryBreakdown.tsx — Rich card for inventory reorder suggestions.
 */
import { computeReorderSuggestions, inventoryItems } from '@/data/workflows'
import { formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { cx } from '@/lib/util'

export function InventoryBreakdown() {
  const suggestions = computeReorderSuggestions()
  const belowPar = suggestions.filter(s => s.reason === 'below-par')
  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Inventory control</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {belowPar.length} items below par · {formatCurrency(belowPar.reduce((s, i) => s + i.suggestedCost, 0))} reorder total
            </p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /></div>
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {belowPar.map(sug => {
            const item = inventoryItems.find(i => i.id === sug.itemId)
            if (!item) return null
            const pctOfPar = Math.round((item.onHand / item.par) * 100)
            return (
              <div key={sug.itemId} className="px-4 py-2.5">
                <div className="flex items-baseline justify-between mb-1">
                  <span className="text-[12px] font-medium text-[var(--color-ink)]">{item.name}</span>
                  <span className="text-[11px] tabular text-[var(--color-ink-muted)]">{formatCurrency(sug.suggestedCost)}</span>
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <div className="flex-1 h-1.5 rounded-full bg-[var(--color-hairline)] overflow-hidden">
                    <div className={cx('h-full rounded-full', pctOfPar < 40 ? 'bg-[var(--color-negative)]' : 'bg-[var(--color-warning)]')}
                      style={{ width: `${Math.min(100, pctOfPar)}%` }} />
                  </div>
                  <span className="text-[10.5px] tabular text-[var(--color-ink-tertiary)] w-20 text-right">
                    {item.onHand}/{item.par} {item.unit}
                  </span>
                </div>
                <div className="text-[10.5px] text-[var(--color-ink-tertiary)]">
                  {item.vendor} · reorder {sug.suggestedQty} {item.unit}
                </div>
              </div>
            )
          })}
        </div>
      </Card>
    </AgentBubble>
  )
}
