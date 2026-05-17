/**
 * NewPatientsBreakdown.tsx — Rich card for new patient data.
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'

interface BySource { source: string; count: number; accepted: number; avgFirstVisit: number }

export function NewPatientsBreakdown({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['new-patients'],
    queryFn: () => api.get<{ count: number; acceptedCount: number; bySource: BySource[] }>('/new-patients'),
    enabled: !data?.newPatients,
  })

  const source = data?.newPatients ?? fallback
  const count = source?.count ?? 0
  const accepted = source?.acceptedCount ?? 0
  const bySource: BySource[] = source?.bySource ?? []

  if (count === 0) return null

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">New patients · {count} total</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {accepted} accepted treatment · by referral source
            </p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {bySource.map((s: BySource) => (
            <div key={s.source} className="px-4 py-2.5 flex items-center justify-between">
              <div>
                <span className="text-[12.5px] font-medium text-[var(--color-ink)]">{s.source}</span>
                <span className="text-[11px] text-[var(--color-ink-tertiary)] ml-2">{s.count} patients · {s.accepted} accepted</span>
              </div>
              <span className="text-[12px] font-medium tabular text-[var(--color-ink)]">
                avg {formatCurrency(s.avgFirstVisit)}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </AgentBubble>
  )
}
