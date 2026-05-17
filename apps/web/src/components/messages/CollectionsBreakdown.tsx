/**
 * CollectionsBreakdown.tsx — Rich card for collections data.
 *
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'

interface SourceItem { source: string; amount: number; pctOfTotal: number }
interface CarrierItem { carrier: string; amount: number; pctOfTotal: number }

export function CollectionsBreakdown({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['collections-breakdown'],
    queryFn: () => api.get<{ bySource: SourceItem[]; byCarrier: CarrierItem[] }>('/collections/breakdown'),
    enabled: !data?.collectionsBreakdown,
  })

  const source = data?.collectionsBreakdown ?? fallback
  const bySource: SourceItem[] = source?.bySource ?? []
  const byCarrier: CarrierItem[] = source?.byCarrier ?? []
  const total = bySource.reduce((s: number, x: SourceItem) => s + x.amount, 0)

  if (bySource.length === 0) return null

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Collections breakdown</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              By payment source and carrier · total {formatCurrency(total)}
            </p>
          </div>
          <div className="flex gap-1"><SourceBadge source="QuickBooks" /><SourceBadge source="Dentrix" /></div>
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {bySource.map((s: SourceItem) => (
            <div key={s.source} className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-[12.5px] text-[var(--color-ink)]">{s.source}</span>
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-[var(--color-ink-tertiary)] tabular">{s.pctOfTotal}%</span>
                <span className="text-[12.5px] font-medium tabular text-[var(--color-ink)]">{formatCurrency(s.amount)}</span>
              </div>
            </div>
          ))}
        </div>
        {byCarrier.length > 0 && (
          <>
            <div className="px-4 py-2 hairline-t bg-[var(--color-canvas)]">
              <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--color-ink-tertiary)] font-semibold">By carrier</span>
            </div>
            <div className="divide-y divide-[var(--color-hairline)]">
              {byCarrier.map((c: CarrierItem) => (
                <div key={c.carrier} className="px-4 py-2 flex items-center justify-between">
                  <span className="text-[12px] text-[var(--color-ink)]">{c.carrier}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-[var(--color-ink-tertiary)] tabular">{c.pctOfTotal}%</span>
                    <span className="text-[12px] font-medium tabular text-[var(--color-ink)]">{formatCurrency(c.amount)}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </AgentBubble>
  )
}
