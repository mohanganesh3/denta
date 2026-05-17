/**
 * ProductionBreakdown.tsx — Rich card for production data.
 *
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'

interface ProviderProduction {
  name: string
  providerName?: string
  netProduction: number
  production?: number
  examCount: number
  procedureCount?: number
  productionPerExam: number
}

interface CategoryProduction {
  category: string
  amount: number
  pctOfTotal: number
}

export function ProductionBreakdown({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['production-breakdown'],
    queryFn: () => api.get<{ byProvider: ProviderProduction[]; byCategory: CategoryProduction[] }>('/production/breakdown'),
    enabled: !data?.productionBreakdown,
  })

  const source = data?.productionBreakdown ?? fallback
  const byProvider: ProviderProduction[] = source?.byProvider ?? []
  const byCategory: CategoryProduction[] = source?.byCategory ?? []
  const total = byProvider.reduce((s: number, p: ProviderProduction) => s + (p.netProduction ?? p.production ?? 0), 0)

  if (byProvider.length === 0) return null

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Production breakdown</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Net production by provider and procedure type · total {formatCurrency(total)}
            </p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /></div>
        </div>
        {/* By provider */}
        <div className="divide-y divide-[var(--color-hairline)]">
          {byProvider.map((p: ProviderProduction) => (
            <div key={p.name} className="px-4 py-2.5 flex items-center justify-between">
              <div>
                <span className="text-[12.5px] font-medium text-[var(--color-ink)]">{p.name ?? p.providerName}</span>
                <span className="text-[11px] text-[var(--color-ink-tertiary)] ml-2">
                  {p.examCount ?? p.procedureCount} procedures · {formatCurrency(p.productionPerExam ?? Math.round((p.production ?? 0) / Math.max(1, p.procedureCount ?? 1)))}/procedure
                </span>
              </div>
              <span className="font-display font-semibold text-[14px] tabular text-[var(--color-ink)]">
                {formatCurrency(p.netProduction ?? p.production ?? 0)}
              </span>
            </div>
          ))}
        </div>
        {/* By category */}
        {byCategory.length > 0 && (
          <>
            <div className="px-4 py-2 hairline-t bg-[var(--color-canvas)]">
              <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--color-ink-tertiary)] font-semibold">By procedure category</span>
            </div>
            <div className="divide-y divide-[var(--color-hairline)]">
              {byCategory.map((c: CategoryProduction) => (
                <div key={c.category} className="px-4 py-2 flex items-center justify-between">
                  <span className="text-[12px] text-[var(--color-ink)]">{c.category}</span>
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
