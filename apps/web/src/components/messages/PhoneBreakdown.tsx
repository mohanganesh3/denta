/**
 * PhoneBreakdown.tsx — Rich card for phone call data.
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { api } from '@/lib/api/client'
import { cx } from '@/lib/util'

interface PhoneCall {
  id: string
  direction: string
  patientName?: string
  patientDisplay?: string
  reason: string
  outcome: string
  duration: string
  durationSec?: number
  time?: string
  occurredAt?: string
  transcript?: string | Array<{ speaker: string; text: string }>
}

export function PhoneBreakdown({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['phone-calls'],
    queryFn: () => api.get<PhoneCall[]>('/phone/calls'),
    enabled: !data?.phoneCalls,
  })

  const calls: PhoneCall[] = data?.phoneCalls ?? fallback ?? []

  if (calls.length === 0) return null

  const outcomeColor = (o: string) => {
    if (o === 'Booked' || o === 'Confirmed' || o === 'Resolved') return 'text-[var(--color-positive)]'
    if (o === 'No answer' || o === 'Voicemail') return 'text-[var(--color-warning)]'
    if (o === 'Escalated') return 'text-[var(--color-negative)]'
    return 'text-[var(--color-ink-muted)]'
  }

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">
              Phone activity
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — AI-handled calls
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">{calls.length} calls</p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)] max-h-[300px] overflow-y-auto">
          {calls.slice(0, 10).map((c: PhoneCall) => (
            <div key={c.id} className="px-4 py-2.5">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-[12.5px] font-medium text-[var(--color-ink)]">{c.patientName ?? c.patientDisplay}</span>
                  <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)]">
                    {c.direction} · {c.time ?? formatTime(c.occurredAt)}
                  </span>
                </div>
                <span className={cx('text-[11px] font-medium', outcomeColor(c.outcome))}>
                  {c.outcome}
                </span>
              </div>
              <p className="text-[11.5px] text-[var(--color-ink-muted)]">{c.reason}</p>
            </div>
          ))}
        </div>
      </Card>
    </AgentBubble>
  )
}

function formatTime(value?: string): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}
