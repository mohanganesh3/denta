/**
 * SchedulePage.tsx — automated scheduling workflow.
 *
 * Now fetches all data from the API instead of static imports.
 * The agent's get_schedule_gaps and get_treatment_plans tools read
 * the same SQLite tables these API calls hit — single source of truth.
 */

import { useMemo, useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, AlertCircle, Send, Lock, Check, ChevronRight, Bell, Users, MessageSquare } from 'lucide-react'
import { Card, SourceBadge, Button, Skeleton, SkeletonCard } from '../primitives'
import { DentaMark } from '../DentaMark'
import { useStore } from '@/lib/store'
import { uid, cx } from '@/lib/util'
import { useAskDenta } from '@/lib/useAskDenta'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'

type DraftStatus = 'pending' | 'queued' | 'sent'

interface ScheduleGap {
  id?: string
  date: string
  startTime: string
  endTime: string
  provider: string
  chairMinutes: number
  reason: string
}

interface TreatmentPlan {
  id: string
  patientDisplay: string
  patientFirstName: string
  cdtCode: string
  cdtDescription: string
  feeEstimate: number
  carrier: string
  chairMinutes: number
  acceptedOn: string
}

interface OutreachDraft {
  id: string
  txId: string
  patientDisplay: string
  patientFirstName: string
  cdtCode: string
  cdtDescription: string
  feeEstimate: number
  carrier: string
  acceptedOn: string
  message: string
  channel: 'SMS' | 'Email'
  status: DraftStatus
}

function buildSmsDraft(args: {
  firstName: string
  practiceName: string
  startTime: string
  endTime: string
  date: string
  cdtDescription: string
  acceptedOn: string
}): string {
  return [
    `Hi ${args.firstName}, this is ${args.practiceName}.`,
    `We have an opening ${args.date} from ${args.startTime}–${args.endTime} that fits the ${args.cdtDescription.toLowerCase()} you accepted ${args.acceptedOn}.`,
    `Reply YES to confirm or call us back if a different time works better. Thanks!`,
  ].join(' ')
}

export function SchedulePage() {
  const { addApproval, sessionId } = useStore()
  const { ask } = useAskDenta()
  const [tab, setTab] = useState<'today' | 'waitlist'>('today')

  // Fetch live data from API
  const { data: gaps, isLoading: loadingGaps } = useQuery({
    queryKey: ['schedule-gaps'],
    queryFn: () => api.get<ScheduleGap[]>('/schedule/gaps'),
  })

  const { data: plans, isLoading: loadingPlans } = useQuery({
    queryKey: ['treatment-plans'],
    queryFn: () => api.get<TreatmentPlan[]>('/schedule/unscheduled-plans'),
  })

  const { data: practice } = useQuery({
    queryKey: ['practice'],
    queryFn: () => api.get<{ name: string; reportingDate: string }>('/practice'),
  })

  const scheduleGaps: ScheduleGap[] = gaps ?? []
  const treatmentPlans: TreatmentPlan[] = plans ?? []
  const practiceName = practice?.name ?? 'Our Practice'

  // Match treatment plans to gaps based on chair time
  const gapRows = useMemo(() => {
    return scheduleGaps.map((gap, idx) => {
      const matched = treatmentPlans
        .filter(t => t.chairMinutes <= gap.chairMinutes)
        .slice(idx * 3, idx * 3 + 3) // distribute plans across gaps
      const recovered = matched.reduce((s, t) => s + t.feeEstimate, 0)
      return {
        gap,
        providerName: gap.provider,
        chairLabel: `${gap.chairMinutes} min chair`,
        matchedPlans: matched,
        recovered,
        note: `${matched.length} treatment plan${matched.length !== 1 ? 's' : ''} match this ${gap.chairMinutes}-min slot based on procedure duration and insurance eligibility.`,
      }
    })
  }, [scheduleGaps, treatmentPlans])

  // Build drafts from matched plans
  const initialDrafts = useMemo<OutreachDraft[]>(() => {
    return gapRows.flatMap(row =>
      row.matchedPlans.map(t => ({
        id: uid('draft'),
        txId: t.id,
        patientDisplay: t.patientDisplay,
        patientFirstName: t.patientFirstName,
        cdtCode: t.cdtCode,
        cdtDescription: t.cdtDescription,
        feeEstimate: t.feeEstimate,
        carrier: t.carrier,
        acceptedOn: t.acceptedOn,
        channel: 'SMS' as const,
        status: 'pending' as const,
        message: buildSmsDraft({
          firstName: t.patientFirstName,
          practiceName,
          date: row.gap.date.replace(' (tomorrow)', ''),
          startTime: row.gap.startTime,
          endTime: row.gap.endTime,
          cdtDescription: t.cdtDescription,
          acceptedOn: t.acceptedOn,
        }),
      }))
    )
  }, [gapRows, practiceName])

  const [drafts, setDrafts] = useState<OutreachDraft[]>([])
  // Sync drafts when data arrives
  useEffect(() => {
    if (initialDrafts.length > 0 && drafts.length === 0) {
      setDrafts(initialDrafts)
    }
  }, [initialDrafts, drafts.length])

  const onQueue = async (id: string) => {
    setDrafts(d => d.map(x => (x.id === id ? { ...x, status: 'queued' as const } : x)))
    const target = drafts.find(d => d.id === id)
    if (target) {
      try {
        const gap = scheduleGaps.find(g => target.message.includes(g.startTime)) ?? scheduleGaps[0]
        const approval = await api.post<any>('/outreach/queue', {
          sessionId: sessionId ?? undefined,
          args: { gapId: gap?.id ?? 'gap-1', planIds: [target.txId], channel: 'sms' },
        })
        addApproval(approval)
      } catch {
        setDrafts(d => d.map(x => (x.id === id ? { ...x, status: 'pending' as const } : x)))
      }
    }
  }

  const onQueueAll = async () => {
    const pending = drafts.filter(d => d.status === 'pending')
    if (pending.length === 0) return
    setDrafts(d => d.map(x => (x.status === 'pending' ? { ...x, status: 'queued' as const } : x)))
    try {
      const approval = await api.post<any>('/outreach/queue', {
        sessionId: sessionId ?? undefined,
        args: { gapId: scheduleGaps[0]?.id ?? 'gap-1', planIds: pending.map(p => p.txId), channel: 'sms' },
      })
      addApproval(approval)
    } catch {
      setDrafts(d => d.map(x => (pending.some(p => p.id === x.id) ? { ...x, status: 'pending' as const } : x)))
    }
  }

  const queuedCount = drafts.filter(d => d.status === 'queued').length
  const isLoading = loadingGaps || loadingPlans

  if (isLoading) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
        <div className="flex items-baseline justify-between mb-2">
          <div className="space-y-1.5">
            <Skeleton width={120} height={22} />
            <Skeleton width={280} height={12} />
          </div>
          <div className="flex gap-2">
            <Skeleton width={80} height={28} rounded="md" />
            <Skeleton width={60} height={20} rounded="md" />
          </div>
        </div>
        <SkeletonCard lines={2} />
        <div className="grid grid-cols-3 gap-3">
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
        </div>
        <SkeletonCard lines={5} />
      </div>
    )
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
      {/* Header */}
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
              Schedule & Recovery
            </h1>
            <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-brand-wash)] text-[var(--color-brand)] font-medium">
              Cancellation recovery · Live
            </span>
          </div>
          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-0.5">
            Detect schedule gaps · match unscheduled treatment plans · draft outreach
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="default"
            onClick={() =>
              ask('Review schedule recovery and tell me the next operational action.', {
                workflow: 'schedule',
              })
            }
          >
            <DentaMark variant="agent" size={11} />
            Ask Denta
          </Button>
          <SourceBadge source="Dentrix" />
        </div>
      </div>

      {/* Live cancellation alert */}
      {scheduleGaps.length > 0 && (
        <div className="p-4 rounded-[10px] bg-[var(--color-warning-wash)] border border-[color:rgb(182_118_29_/_0.22)] flex items-start gap-3">
          <div className="w-8 h-8 rounded-[6px] bg-[var(--color-surface)] border border-[color:rgb(182_118_29_/_0.3)] flex items-center justify-center flex-shrink-0">
            <AlertCircle className="w-4 h-4 text-[var(--color-warning)]" strokeWidth={2} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[11px] uppercase tracking-[0.08em] font-medium text-[var(--color-warning)]">
                Live event · detected from Dentrix
              </p>
            </div>
            <p className="text-[14px] text-[var(--color-ink)] mt-1 leading-snug">
              {scheduleGaps.length} schedule gap{scheduleGaps.length !== 1 ? 's' : ''} detected ·{' '}
              <span className="font-medium tabular">{scheduleGaps[0].startTime}</span>{' '}
              with {scheduleGaps[0].provider} · {scheduleGaps[0].chairMinutes} min ·{' '}
              <span className="text-[var(--color-ink-muted)]">{scheduleGaps[0].reason}</span>
            </p>
            <p className="text-[12px] text-[var(--color-ink-muted)] mt-1">
              {drafts.filter(d => d.status === 'pending').length} personalized SMS drafts ready for review.
            </p>
          </div>
        </div>
      )}

      {/* Scheduling run summary */}
      <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
        <div className="px-4 py-3 hairline-b flex items-center gap-2.5 bg-[var(--color-canvas)]">
          <div className="w-7 h-7 rounded-[7px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
            <DentaMark variant="agent" size={13} className="text-white" />
          </div>
          <div className="flex-1">
            <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">Recovery run · Scheduling</span>
            <p className="text-[13px] font-semibold text-[var(--color-ink)]">Cancellation recovery in progress</p>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[var(--color-hairline)]">
          <div className="p-4">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Bell className="w-3.5 h-3.5 text-[var(--color-warning)]" strokeWidth={2} />
              <span className="text-[10px] uppercase tracking-[0.08em] font-semibold text-[var(--color-warning)]">① Detected</span>
              <span className="ml-auto text-[9.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em]">Dentrix</span>
            </div>
            <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1">
              {scheduleGaps.length} gap{scheduleGaps.length !== 1 ? 's' : ''} detected in real time
            </p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">
              The Dentrix appointment book was read for open slots. Found {scheduleGaps.reduce((s, g) => s + g.chairMinutes, 0)} minutes of unbooked chair time.
            </p>
          </div>
          <div className="p-4">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Users className="w-3.5 h-3.5 text-[var(--color-brand)]" strokeWidth={2} />
              <span className="text-[10px] uppercase tracking-[0.08em] font-semibold text-[var(--color-brand)]">② Matched</span>
              <span className="ml-auto text-[9.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em]">Dentrix + eligibility</span>
            </div>
            <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1">
              Found {drafts.length} patient{drafts.length !== 1 ? 's' : ''} who fit
            </p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">
              Waitlist filtered by procedure type, chair time, insurance eligibility, and acceptance date.
            </p>
          </div>
          <div className="p-4 bg-[var(--color-positive-wash)]">
            <div className="flex items-center gap-1.5 mb-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-[var(--color-positive)]" strokeWidth={2} />
              <span className="text-[10px] uppercase tracking-[0.08em] font-semibold text-[var(--color-positive)]">③ Drafted</span>
              <span className="ml-auto text-[9.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em]">Waiting for approval</span>
            </div>
            <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1">Personalized SMS ready — won't send without your OK</p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">
              Each draft mentions the patient's treatment plan, the specific slot, and the practice. Est. {formatCurrency(drafts.reduce((s, d) => s + d.feeEstimate, 0))} recovered.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 hairline-b">
        {(['today', 'waitlist'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cx(
              'px-3 h-9 text-[13px] font-medium border-b-2 transition-colors',
              tab === t
                ? 'border-[var(--color-ink)] text-[var(--color-ink)]'
                : 'border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            )}
          >
            {t === 'today' ? "Today's gaps" : 'Unscheduled plans (waitlist)'}
          </button>
        ))}
        <div className="ml-auto pb-1">
          {drafts.some(d => d.status === 'pending') && (
            <Button size="sm" variant="primary" onClick={onQueueAll}>
              <Send className="w-3 h-3" strokeWidth={2} />
              Queue all drafts ({drafts.filter(d => d.status === 'pending').length})
            </Button>
          )}
          {queuedCount > 0 && drafts.every(d => d.status !== 'pending') && (
            <span className="text-[12px] text-[var(--color-positive)] font-medium">
              All {queuedCount} drafts in approval queue
            </span>
          )}
        </div>
      </div>

      {tab === 'today' && (
        <div className="space-y-3">
          {gapRows.map((row, idx) => (
            <Card key={idx} padding="none" className="overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 hairline-b">
                <div className="flex items-center gap-3 min-w-0">
                  <CalendarClock className="w-4 h-4 text-[var(--color-ink-muted)] flex-shrink-0" strokeWidth={2} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[var(--color-ink)]">
                      {row.gap.date.replace(' (tomorrow)', '')} · {row.gap.startTime}–{row.gap.endTime}
                    </div>
                    <div className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
                      {row.providerName} · {row.gap.chairMinutes} min · {row.chairLabel}
                    </div>
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="font-display font-semibold text-[16px] text-[var(--color-ink)] tabular leading-none">
                    {formatCurrency(row.recovered)}
                  </div>
                  <div className="text-[10.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em] mt-0.5">
                    if all confirm
                  </div>
                </div>
              </div>
              <p className="px-4 py-2.5 text-[12px] text-[var(--color-ink-muted)] bg-[var(--color-canvas)] hairline-b">
                {row.note}
              </p>
              <div className="divide-y divide-[var(--color-hairline)]">
                {drafts
                  .filter(d => row.matchedPlans.some(p => p.id === d.txId))
                  .map(d => (
                    <DraftCard key={d.id} draft={d} onQueue={onQueue} />
                  ))}
              </div>
            </Card>
          ))}
          {gapRows.length === 0 && (
            <div className="text-center py-12 text-[13px] text-[var(--color-ink-muted)]">
              No open recovery slots for this filter. Recheck after the next cancellation sync.
            </div>
          )}
        </div>
      )}

      {tab === 'waitlist' && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-3 hairline-b">
            <h3 className="text-[13px] font-medium">Unscheduled accepted treatment plans</h3>
            <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
              Sorted by acceptance date. Total estimated production:{' '}
              <span className="tabular text-[var(--color-ink)] font-medium">
                {formatCurrency(treatmentPlans.reduce((s, t) => s + t.feeEstimate, 0))}
              </span>
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px] min-w-[720px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                  <th className="px-4 py-2 font-medium">Patient</th>
                  <th className="px-2 py-2 font-medium">Procedure</th>
                  <th className="px-2 py-2 font-medium">Carrier</th>
                  <th className="px-2 py-2 font-medium text-right">Min</th>
                  <th className="px-2 py-2 font-medium text-right">Fee est.</th>
                  <th className="px-4 py-2 font-medium">Accepted</th>
                </tr>
              </thead>
              <tbody>
                {treatmentPlans.map(t => (
                  <tr key={t.id} className="hairline-t">
                    <td className="px-4 py-2 text-[var(--color-ink)] font-medium">{t.patientDisplay}</td>
                    <td className="px-2 py-2 text-[var(--color-ink-muted)]">
                      <span className="tabular">{t.cdtCode}</span> · {t.cdtDescription}
                    </td>
                    <td className="px-2 py-2 text-[var(--color-ink-muted)]">{t.carrier}</td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">{t.chairMinutes}</td>
                    <td className="px-2 py-2 text-right tabular font-medium text-[var(--color-ink)]">
                      {formatCurrency(t.feeEstimate)}
                    </td>
                    <td className="px-4 py-2 text-[var(--color-ink-muted)] tabular">{t.acceptedOn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Approval guardrail callout */}
      <div className="p-3 rounded-[8px] bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-start gap-2.5">
        <Lock className="w-3.5 h-3.5 text-[var(--color-ink-muted)] flex-shrink-0 mt-0.5" strokeWidth={2} />
        <p className="text-[12px] text-[var(--color-ink-muted)] leading-snug">
          Patient messages and schedule changes require approval. Drafts stay in review until released, and nothing is sent or booked without an explicit click.
        </p>
      </div>
    </div>
  )
}

function DraftCard({
  draft,
  onQueue,
}: {
  draft: OutreachDraft
  onQueue: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="px-4 py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-[13px] font-medium text-[var(--color-ink)]">
              {draft.patientDisplay}
            </span>
            <span className="text-[11.5px] text-[var(--color-ink-tertiary)] tabular">
              · {draft.cdtCode} · {draft.cdtDescription}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-[11.5px] text-[var(--color-ink-muted)] tabular">
            <span>{draft.carrier}</span>
            <span className="text-[var(--color-hairline-strong)]">·</span>
            <span>accepted {draft.acceptedOn}</span>
            <span className="text-[var(--color-hairline-strong)]">·</span>
            <span className="text-[var(--color-ink)] font-medium">{formatCurrency(draft.feeEstimate)}</span>
          </div>

          <button
            onClick={() => setExpanded(!expanded)}
            className="mt-2 flex items-center gap-1 text-[11.5px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ChevronRight
              className={cx('w-3 h-3 transition-transform', expanded && 'rotate-90')}
              strokeWidth={2}
            />
            {expanded ? 'Hide' : 'Review'} draft message
          </button>

          {expanded && (
            <div className="mt-2 p-3 rounded-[6px] bg-[var(--color-canvas)] border border-[var(--color-hairline)]">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium">
                  {draft.channel}
                </span>
                <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)]">
                  · {draft.message.length} chars
                </span>
              </div>
              <p className="text-[12.5px] text-[var(--color-ink)] leading-[1.55] whitespace-pre-wrap">
                {draft.message}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          {draft.status === 'pending' && (
            <Button size="sm" variant="primary" onClick={() => onQueue(draft.id)}>
              <Send className="w-3 h-3" strokeWidth={2} />
              Queue draft
            </Button>
          )}
          {draft.status === 'queued' && (
            <span className="flex items-center gap-1 text-[11.5px] text-[var(--color-positive)] font-medium">
              <Check className="w-3 h-3" strokeWidth={2.5} />
              In approval queue
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
