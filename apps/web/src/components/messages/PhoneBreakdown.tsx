/**
 * PhoneBreakdown.tsx — Rich card for phone workflow stats.
 *
 * Reads from PhoneCall: patientDisplay (masked, e.g. "Rodriguez, M.")
 * and durationSec (formatted as mm:ss).
 */
import { phoneTodayStats, phoneCalls } from '@/data/workflows'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function PhoneBreakdown() {
  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Phone workflow</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">Today's call stats</p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        <div className="grid grid-cols-4 gap-px bg-[var(--color-hairline)]">
          {[
            { label: 'Outbound', value: phoneTodayStats.outboundDialed },
            { label: 'Inbound', value: phoneTodayStats.inboundAnswered },
            { label: 'Booked', value: phoneTodayStats.outboundScheduled + phoneTodayStats.inboundScheduled },
            { label: 'Escalated', value: phoneTodayStats.escalatedToHuman },
          ].map(s => (
            <div key={s.label} className="bg-[var(--color-surface)] p-3 text-center">
              <div className="font-display font-semibold text-[16px] tabular text-[var(--color-ink)]">{s.value}</div>
              <div className="text-[10px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] font-medium">{s.label}</div>
            </div>
          ))}
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {phoneCalls.slice(0, 4).map(c => (
            <div key={c.id} className="px-4 py-2.5 text-[12px]">
              <div className="flex items-baseline justify-between">
                <span className="font-medium text-[var(--color-ink)]">{c.patientDisplay}</span>
                <span className="text-[10.5px] text-[var(--color-ink-tertiary)]">{c.direction} · {formatDuration(c.durationSec)}</span>
              </div>
              <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">{c.outcome} · {c.reason}</div>
            </div>
          ))}
        </div>
      </Card>
    </AgentBubble>
  )
}
