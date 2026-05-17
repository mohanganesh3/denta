/**
 * ProactiveAlert.tsx — Unprompted agent alert for schedule cancellations.
 *
 * Now renders from `data` prop (agent pipeline) with API fallback.
 * No longer imports hardcoded cancellation data.
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { AgentBubble } from './Bubble'
import { Button, Card, SourceBadge } from '../primitives'
import { useStore } from '@/lib/store'
import { uid } from '@/lib/util'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'

interface CancellationEvent {
  id?: string
  startTime: string
  endTime: string
  provider?: string
  providerId?: string
  chairMinutes: number
  reason: string
}

interface MatchedPlan {
  id: string
  patientDisplay: string
  cdtCode: string
  cdtDescription: string
  chairMinutes: number
  feeEstimate: number
  carrier: string
  acceptedOn: string
}

export function ProactiveAlert({ data }: { data?: any }) {
  const { addApproval, addMessage, sessionId } = useStore()
  const [drafted, setDrafted] = useState(false)
  const [drafting, setDrafting] = useState(false)

  // Agent data comes from get_schedule_gaps + get_treatment_plans
  const { data: fallbackGaps } = useQuery({
    queryKey: ['schedule-gaps'],
    queryFn: () => api.get<CancellationEvent[]>('/schedule/gaps'),
    enabled: !data?.scheduleGaps,
  })

  const { data: fallbackPlans } = useQuery({
    queryKey: ['treatment-plans'],
    queryFn: () => api.get<MatchedPlan[]>('/schedule/plans'),
    enabled: !data?.treatmentPlans,
  })

  const gaps: CancellationEvent[] = data?.scheduleGaps ?? fallbackGaps ?? []
  const allPlans: MatchedPlan[] = data?.treatmentPlans ?? fallbackPlans ?? []

  if (gaps.length === 0) return null

  const cancellation = gaps[0]
  const providerLabel = providerDisplayName(cancellation.provider ?? cancellation.providerId)
  const matched = allPlans
    .filter((p: MatchedPlan) => p.chairMinutes <= cancellation.chairMinutes)
    .slice(0, 3)

  const total = matched.reduce((s: number, t: MatchedPlan) => s + t.feeEstimate, 0)

  const onDraft = async () => {
    if (drafting || matched.length === 0) return
    setDrafting(true)
    setDrafted(true)
    try {
      const approval = await api.post<any>('/outreach/queue', {
        sessionId: sessionId ?? undefined,
        args: {
          gapId: cancellation.id ?? 'gap-1',
          planIds: matched.map((m: MatchedPlan) => m.id),
          channel: 'sms',
        },
      })
      addApproval(approval)
      addMessage({
        id: uid('msg'),
        ts: Date.now(),
        kind: 'agent-text',
        text: `Drafted in Review & release. Each message references the accepted treatment date and the ${cancellation.startTime} slot; the first patient who accepts gets the booking after human confirmation.`,
        sources: ['Dentrix'],
      })
    } catch (err) {
      setDrafted(false)
      addMessage({
        id: uid('msg'),
        ts: Date.now(),
        kind: 'agent-text',
        text: `Could not queue outreach: ${(err as Error).message}. No patient message was created.`,
        sources: ['Dentrix'],
      })
    } finally {
      setDrafting(false)
    }
  }

  return (
    <AgentBubble variant="proactive">
      <div className="flex items-center gap-2 mb-2">
        <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-[var(--color-warning)] font-medium">
          <Bell className="w-3 h-3" strokeWidth={2} />
          Proactive alert · Dentrix event · just now
        </div>
      </div>

      <p className="text-[14px] leading-[1.55]">
        Heads up — a cancellation came in for {providerLabel}, tomorrow at{' '}
        <span className="font-medium tabular">{cancellation.startTime}</span> ({cancellation.chairMinutes} min).{' '}
        {matched.length} patient{matched.length !== 1 ? 's' : ''} on your unscheduled-plan list individually fit{matched.length === 1 ? 's' : ''} that block.
      </p>

      <div className="mt-3">
        <Card padding="none" className="overflow-hidden bg-[var(--color-surface)]">
          <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
            <div>
              <div className="text-[13px] font-medium text-[var(--color-ink)]">
                Tomorrow · {cancellation.startTime}–{cancellation.endTime}
              </div>
              <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
                {providerLabel} · {cancellation.chairMinutes} min · general chair
              </div>
            </div>
            <SourceBadge source="Dentrix" />
          </div>
          <div className="divide-y divide-[var(--color-hairline)]">
            {matched.map((t: MatchedPlan) => (
              <div key={t.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-[12.5px] font-medium text-[var(--color-ink)]">
                      {t.patientDisplay}
                    </span>
                    <span className="text-[11px] text-[var(--color-ink-tertiary)]">
                      · {t.cdtCode}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--color-ink-muted)] tabular mt-0.5">
                    {t.chairMinutes} min · accepted {t.acceptedOn} · {t.carrier}
                  </div>
                </div>
                <div className="font-display font-semibold text-[14px] text-[var(--color-ink)] tabular">
                  {formatCurrency(t.feeEstimate)}
                </div>
              </div>
            ))}
          </div>
          <div className="px-4 py-2.5 hairline-t flex items-center justify-between bg-[var(--color-canvas)]">
            <div className="text-[12px] text-[var(--color-ink-muted)]">
              Total:{' '}
              <span className="text-[var(--color-ink)] tabular font-medium">
                {formatCurrency(total)}
              </span>{' '}
              candidate pipeline; first acceptance books
            </div>
            {!drafted ? (
              <Button size="sm" variant="primary" onClick={onDraft} disabled={drafting || matched.length === 0}>
                {drafting ? 'Queuing...' : 'Queue outreach'}
              </Button>
            ) : (
              <span className="text-[12px] text-[var(--color-positive)] font-medium">
                In Review & release
              </span>
            )}
          </div>
        </Card>
      </div>

      <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-snug mt-3">
        This keeps schedule recovery controlled: draft first, release next, then
        commit the booking only after a patient accepts and a person confirms.
      </p>
    </AgentBubble>
  )
}

function providerDisplayName(value?: string): string {
  const map: Record<string, string> = {
    'dr-chen': 'Dr. Sarah Chen',
    'dr-patel': 'Dr. Raj Patel',
    'hygienist-kim': 'Sarah Kim, RDH',
    'hygienist-torres': 'Mike Torres, RDH',
  }
  if (!value) return 'the assigned provider'
  return map[value] ?? value
}
