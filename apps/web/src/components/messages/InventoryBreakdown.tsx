/**
 * InventoryBreakdown.tsx — Rich card for inventory data.
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'
import { cx } from '@/lib/util'

interface InventoryItem {
  id: string
  name: string
  category: string
  vendor: string
  unit: string
  onHand: number
  parLevel?: number
  par?: number
  reorderPoint?: number
  unitCost: number
  lastOrdered: string
}

interface ReorderSuggestion {
  itemId: string
  reason: string
  suggestedQty: number
  suggestedCost: number
}

export function InventoryBreakdown({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['inventory'],
    queryFn: () => api.get<{ items: InventoryItem[]; suggestions: ReorderSuggestion[] }>('/inventory'),
    enabled: !data?.inventory,
  })

  const source = data?.inventory ?? fallback
  const items: InventoryItem[] = source?.items ?? []
  const suggestions: ReorderSuggestion[] = source?.suggestions ?? []

  if (items.length === 0) return null

  const needsReorder = items.filter((i: InventoryItem) => suggestions.some((s: ReorderSuggestion) => s.itemId === i.id))

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">
              Inventory
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — supplies on hand vs. minimum levels
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {items.length} items tracked · {needsReorder.length} need reorder
            </p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)] max-h-[300px] overflow-y-auto">
          {items.map((item: InventoryItem) => {
            const sug = suggestions.find((s: ReorderSuggestion) => s.itemId === item.id)
            const parLevel = item.parLevel ?? item.par ?? item.reorderPoint ?? 0
            const belowPar = item.onHand < parLevel
            return (
              <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[12.5px] font-medium text-[var(--color-ink)]">{item.name}</span>
                    <span className="text-[10px] text-[var(--color-ink-tertiary)]">{item.vendor}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                    <span className={cx(
                      'tabular font-medium',
                      belowPar ? 'text-[var(--color-negative)]' : 'text-[var(--color-ink-muted)]'
                    )}>
                      {item.onHand} / {parLevel} {item.unit}
                    </span>
                    {sug && (
                      <span className="text-[var(--color-brand)] font-medium">
                        reorder {sug.suggestedQty} · {formatCurrency(sug.suggestedCost)}
                      </span>
                    )}
                  </div>
                </div>
                {belowPar && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-[var(--color-negative-wash)] text-[var(--color-negative)] flex-shrink-0">
                    below par
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </Card>
    </AgentBubble>
  )
}
