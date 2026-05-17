/**
 * ScheduleMatch.tsx — Schedule gap recovery card.
 *
 * Renders from `data` prop (agent pipeline) with API fallback.
 * No longer imports hardcoded gap IDs or treatment plan arrays.
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Button, Card, SourceBadge } from '../primitives'
import { useStore } from '@/lib/store'
import { uid } from '@/lib/util'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'

interface ScheduleGap {
  id?: string
  date: string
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
  patientFirstName: string
  cdtCode: string
  cdtDescription: string
  chairMinutes: number
  feeEstimate: number
  carrier: string
  acceptedOn: string
}

export function ScheduleMatch({ data }: { data?: any }) {
  const { addApproval, addMessage, sessionId } = useStore()
  const [drafted, setDrafted] = useState(false)
  const [drafting, setDrafting] = useState(false)

  // Agent data comes from get_schedule_gaps + get_treatment_plans
  const { data: fallbackGaps } = useQuery({
    queryKey: ['schedule-gaps'],
    queryFn: () => api.get<ScheduleGap[]>('/schedule/gaps'),
    enabled: !data?.scheduleGaps,
  })

  const { data: fallbackPlans } = useQuery({
    queryKey: ['treatment-plans'],
    queryFn: () => api.get<MatchedPlan[]>('/schedule/plans'),
    enabled: !data?.treatmentPlans,
  })

  const gaps: ScheduleGap[] = data?.scheduleGaps ?? fallbackGaps ?? []
  const allPlans: MatchedPlan[] = data?.treatmentPlans ?? fallbackPlans ?? []

  if (gaps.length === 0) return null

  const gap = gaps[0]
  const providerLabel = providerDisplayName(gap.provider ?? gap.providerId)
  // Match plans that fit within the gap's chair time
  const matched = allPlans
    .filter((p: MatchedPlan) => p.chairMinutes <= gap.chairMinutes)
    .slice(0, 3)

  const totalRecoverable = matched.reduce((s: number, t: MatchedPlan) => s + t.feeEstimate, 0)

  const onDraft = async () => {
    if (drafting || matched.length === 0) return
    setDrafting(true)
    setDrafted(true)
    try {
      const approval = await api.post<any>('/outreach/queue', {
        sessionId: sessionId ?? undefined,
        args: { gapId: gap.id ?? 'gap-1', planIds: matched.map((m: MatchedPlan) => m.id), channel: 'sms' },
      })
      addApproval(approval)
      addMessage({
        id: uid('msg'),
        ts: Date.now(),
        kind: 'agent-text',
        text: 'Outreach drafts are in Review & release. The messages can go to multiple candidates, but the schedule write-back only books the first patient who accepts the slot.',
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
    <AgentBubble variant="rich">
      <div className="bg-[var(--color-agent-bubble)] rounded-[10px] px-4 py-3 text-[14px] leading-[1.55] text-[var(--color-ink)]">
        <p>
          Tomorrow you have a <span className="font-medium">{gap.chairMinutes}-min gap</span>{' '}
          ({gap.startTime}–{gap.endTime}) and {allPlans.length} patients with accepted but unscheduled treatment plans.
          {matched.length > 0 && <> {matched.length} candidates individually fit the slot.</>}
        </p>
        {totalRecoverable > 0 && (
          <p className="mt-2">
            Ranked outreach pipeline is{' '}
            <span className="tabular font-medium">
              {formatCurrency(totalRecoverable)}
            </span>
            ; the first patient who accepts gets the appointment.
          </p>
        )}
      </div>

      {/* Gap card + matches */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] font-medium">{gap.date} · {gap.startTime}–{gap.endTime}</h3>
              <span className="text-[11.5px] text-[var(--color-ink-tertiary)]">
                · {providerLabel} · {gap.chairMinutes} min
              </span>
            </div>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">{gap.reason}</p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {matched.map((t: MatchedPlan) => (
            <div key={t.id} className="px-4 py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-[13px] font-medium text-[var(--color-ink)]">
                    {t.patientDisplay}
                  </span>
                  <span className="text-[11.5px] text-[var(--color-ink-tertiary)]">
                    · {t.cdtCode} · {t.cdtDescription}
                  </span>
                </div>
                <div className="flex items-center gap-3 mt-1 text-[11.5px] text-[var(--color-ink-muted)] tabular">
                  <span>{t.chairMinutes} min</span>
                  <span className="text-[var(--color-hairline-strong)]">·</span>
                  <span>{t.carrier}</span>
                  <span className="text-[var(--color-hairline-strong)]">·</span>
                  <span>accepted {t.acceptedOn}</span>
                </div>
              </div>
              <div className="flex-shrink-0 text-right">
                <div className="font-display font-semibold text-[15px] text-[var(--color-ink)] tabular">
                  {formatCurrency(t.feeEstimate)}
                </div>
                <div className="text-[11px] text-[var(--color-ink-tertiary)]">fee est.</div>
              </div>
            </div>
          ))}
        </div>
        <div className="px-4 py-2.5 hairline-t bg-[var(--color-canvas)] flex items-center justify-between">
          <div className="text-[12px] text-[var(--color-ink-muted)]">
            Candidate pipeline:{' '}
            <span className="text-[var(--color-ink)] tabular font-medium">
              {formatCurrency(totalRecoverable)}
            </span>{' '}
            across {matched.length} candidates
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

      <p className="text-[12.5px] text-[var(--color-ink-muted)] leading-snug px-1">
        Outreach stays in review until released. Denta never commits a schedule
        change until a patient accepts and a human confirms the write-back.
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
  if (!value) return 'assigned provider'
  return map[value] ?? value
}
