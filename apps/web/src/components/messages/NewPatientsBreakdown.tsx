/**
 * NewPatientsBreakdown.tsx — Rich card for new patients drill-down.
 */
import { getNewPatientsBySource, newPatientRecords } from '@/data/kpiBreakdowns'
import { formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'

export function NewPatientsBreakdown() {
  const bySource = getNewPatientsBySource()
  const acceptedCount = newPatientRecords.filter(p => p.treatmentAccepted).length
  const acceptRate = Math.round((acceptedCount / newPatientRecords.length) * 100)
  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">New patients</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">{newPatientRecords.length} patients · {acceptRate}% accepted treatment</p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {bySource.map(s => (
            <div key={s.source} className="px-4 py-2.5 flex items-center justify-between">
              <div>
                <span className="text-[12px] font-medium text-[var(--color-ink)]">{s.source}</span>
                <span className="text-[11px] text-[var(--color-ink-tertiary)] ml-2">{s.accepted}/{s.count} accepted</span>
              </div>
              <div className="text-right">
                <span className="font-display font-semibold text-[14px] tabular text-[var(--color-ink)]">{s.count}</span>
                <span className="text-[11px] text-[var(--color-ink-tertiary)] ml-2">avg {formatCurrency(s.avgFirstVisit)}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </AgentBubble>
  )
}
