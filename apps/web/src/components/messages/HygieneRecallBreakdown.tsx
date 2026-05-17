/**
 * HygieneRecallBreakdown.tsx — Rich card for hygiene recall patients.
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'
import { cx } from '@/lib/util'

interface RecallPatient {
  id: string
  name: string
  status: string
  lastVisit: string
  provider: string
  estimatedProduction: number
}

export function HygieneRecallBreakdown({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['hygiene-recall'],
    queryFn: () => api.get<RecallPatient[]>('/hygiene-recall'),
    enabled: !data?.recallPatients,
  })

  const patients: RecallPatient[] = data?.recallPatients ?? fallback ?? []
  const overdue = patients.filter((p: RecallPatient) => p.status === 'Overdue')
  const total = patients.reduce((s: number, p: RecallPatient) => s + (p.estimatedProduction || 0), 0)

  if (patients.length === 0) return null

  const statusColor = (s: string) => {
    if (s === 'Overdue') return 'text-[var(--color-negative)] bg-[var(--color-negative-wash)]'
    if (s === 'Due this month') return 'text-[var(--color-warning)] bg-[var(--color-warning-wash)]'
    if (s === 'Scheduled') return 'text-[var(--color-positive)] bg-[var(--color-positive-wash)]'
    return 'text-[var(--color-ink-tertiary)] bg-[var(--color-canvas)]'
  }

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">
              Hygiene recall
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — patients due for cleaning
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {patients.length} total · {overdue.length} overdue · est. {formatCurrency(total)} production
            </p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)] max-h-[280px] overflow-y-auto">
          {patients.slice(0, 15).map((p: RecallPatient) => (
            <div key={p.id} className="px-4 py-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[12.5px] font-medium text-[var(--color-ink)]">{p.name}</span>
                <span className="text-[11px] text-[var(--color-ink-tertiary)] ml-2">last {p.lastVisit}</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={cx('text-[10px] px-1.5 py-0.5 rounded font-medium', statusColor(p.status))}>
                  {p.status}
                </span>
                <span className="text-[11px] tabular text-[var(--color-ink-muted)]">
                  {formatCurrency(p.estimatedProduction || 0)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </AgentBubble>
  )
}
