/**
 * SchedulePage.tsx — automated scheduling workflow.
 *
 * Demonstrates the full cancellation-recovery loop end-to-end:
 *
 *   1. A live cancellation event is detected (Dr. Chen, 2:30 PM).
 *   2. The agent matches it against the unscheduled-treatment-plan
 *      waitlist using procedure category + chair time + carrier.
 *   3. For each matched patient, the agent personalizes an SMS draft
 *      that references the plan acceptance date, the slot, and the
 *      practice name.
 *   4. Drafts queue for human approval. Nothing sends without an
 *      explicit click — modify-schedule and send-patient-comm are both
 *      gated capabilities per the agent's policy.
 *
 * The point of this page: scheduling, like billing, is not a single
 * "press button" event. It's a sequence of decisions. The agent makes
 * the routing choices and writes the messages; the human keeps the
 * authority to send.
 */

import { useMemo, useState } from 'react'
import { CalendarClock, AlertCircle, Send, Lock, Check, ChevronRight, Bell, Users, MessageSquare } from 'lucide-react'
import {
  scheduleGaps,
  treatmentPlans,
  proactiveMatchedTxIds,
  proactiveCancellation,
  tomorrowMatchedTxIds,
  tomorrowEstimatedRecoveredProduction,
  formatCurrency,
  practice,
} from '@/data/practice'
import { Card, SourceBadge, Button } from '../primitives'
import { DentaMark } from '../DentaMark'
import { useStore } from '@/lib/store'
import { uid, cx } from '@/lib/util'
import { useAskDenta } from '@/lib/useAskDenta'

type DraftStatus = 'pending' | 'queued' | 'sent'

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
  const { addApproval } = useStore()
  const { ask } = useAskDenta()
  const [tab, setTab] = useState<'today' | 'waitlist'>('today')

  // Compose the live drafts for both gaps as state so we can flip them to "queued"
  const initialDrafts = useMemo<OutreachDraft[]>(() => {
    const seed = (gapDate: string, gapStart: string, gapEnd: string) =>
      (id: string): OutreachDraft | null => {
        const t = treatmentPlans.find(t => t.id === id)
        if (!t) return null
        return {
          id: uid('draft'),
          txId: t.id,
          patientDisplay: t.patientDisplay,
          patientFirstName: t.patientFirstName,
          cdtCode: t.cdtCode,
          cdtDescription: t.cdtDescription,
          feeEstimate: t.feeEstimate,
          carrier: t.carrier,
          acceptedOn: t.acceptedOn,
          channel: 'SMS',
          status: 'pending',
          message: buildSmsDraft({
            firstName: t.patientFirstName,
            practiceName: practice.name,
            date: gapDate,
            startTime: gapStart,
            endTime: gapEnd,
            cdtDescription: t.cdtDescription,
            acceptedOn: t.acceptedOn,
          }),
        }
      }

    const slotPatel = scheduleGaps[0] // tomorrow 2-4PM Patel
    const drafts = [
      ...tomorrowMatchedTxIds
        .map(seed(slotPatel.date.replace(' (tomorrow)', ''), slotPatel.startTime, slotPatel.endTime))
        .filter(Boolean),
      ...proactiveMatchedTxIds
        .map(seed(proactiveCancellation.date.replace(' (tomorrow)', ''), proactiveCancellation.startTime, proactiveCancellation.endTime))
        .filter(Boolean),
    ] as OutreachDraft[]
    return drafts
  }, [])

  const [drafts, setDrafts] = useState<OutreachDraft[]>(initialDrafts)

  const onQueue = (id: string) => {
    setDrafts(d => d.map(x => (x.id === id ? { ...x, status: 'queued' as const } : x)))
    const target = drafts.find(d => d.id === id)
    if (target) {
      addApproval({
        id: uid('apr'),
        kind: 'outreach-batch',
        label: `SMS · ${target.patientDisplay} · ${target.cdtCode}`,
        meta: `Est. recovered ${formatCurrency(target.feeEstimate)}`,
        status: 'pending',
      })
    }
  }

  const onQueueAll = () => {
    const pending = drafts.filter(d => d.status === 'pending')
    setDrafts(d => d.map(x => (x.status === 'pending' ? { ...x, status: 'queued' as const } : x)))
    for (const target of pending) {
      addApproval({
        id: uid('apr'),
        kind: 'outreach-batch',
        label: `SMS · ${target.patientDisplay} · ${target.cdtCode}`,
        meta: `Est. recovered ${formatCurrency(target.feeEstimate)}`,
        status: 'pending',
      })
    }
  }

  const queuedCount = drafts.filter(d => d.status === 'queued').length

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
      {/* Header */}
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
              Schedule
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
      <div className="p-4 rounded-[10px] bg-[var(--color-warning-wash)] border border-[color:rgb(182_118_29_/_0.22)] flex items-start gap-3">
        <div className="w-8 h-8 rounded-[6px] bg-[var(--color-surface)] border border-[color:rgb(182_118_29_/_0.3)] flex items-center justify-center flex-shrink-0">
          <AlertCircle className="w-4 h-4 text-[var(--color-warning)]" strokeWidth={2} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-[11px] uppercase tracking-[0.08em] font-medium text-[var(--color-warning)]">
              Live event · just now
            </p>
            <span className="text-[11px] text-[var(--color-ink-muted)]">
              · Detected from Dentrix appointment book
            </span>
          </div>
          <p className="text-[14px] text-[var(--color-ink)] mt-1 leading-snug">
            Cancellation tomorrow{' '}
            <span className="font-medium tabular">{proactiveCancellation.startTime}</span>{' '}
            with Dr. Chen · 60 min ·{' '}
            <span className="text-[var(--color-ink-muted)]">{proactiveCancellation.reason}</span>
          </p>
          <p className="text-[12px] text-[var(--color-ink-muted)] mt-1">
            3 patients on the unscheduled-plan list match this slot. Personalized SMS outreach is ready for review.
          </p>
        </div>
      </div>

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
            <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1">Cancellation detected in real time</p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">Patient called in. Dr. Chen's 2:30 PM tomorrow just opened — 60 minutes, general chair. The Dentrix appointment book was read instantly.</p>
          </div>
          <div className="p-4">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Users className="w-3.5 h-3.5 text-[var(--color-brand)]" strokeWidth={2} />
              <span className="text-[10px] uppercase tracking-[0.08em] font-semibold text-[var(--color-brand)]">② Matched</span>
              <span className="ml-auto text-[9.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em]">Dentrix + eligibility</span>
            </div>
            <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1">Found 3 patients who fit this exact slot</p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">Waitlist filtered by procedure type (45-min chair), insurance eligibility, and acceptance date. 3 composite/buildup plans matched perfectly.</p>
          </div>
          <div className="p-4 bg-[var(--color-positive-wash)]">
            <div className="flex items-center gap-1.5 mb-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-[var(--color-positive)]" strokeWidth={2} />
              <span className="text-[10px] uppercase tracking-[0.08em] font-semibold text-[var(--color-positive)]">③ Drafted</span>
              <span className="ml-auto text-[9.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em]">Waiting for approval</span>
            </div>
            <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1">Personalized SMS ready — won't send without your OK</p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">Each draft mentions the patient's treatment plan by name, the specific slot, and the practice. Approval releases outreach; reminders follow the same review rule. Est. $915 recovered.</p>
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
          {/* Gaps + matched drafts */}
          {[
            {
              gap: scheduleGaps[0],
              providerName: 'Dr. Patel',
              chairLabel: 'Restorative chair · Op 2',
              matchedIds: tomorrowMatchedTxIds,
              recovered: tomorrowEstimatedRecoveredProduction,
              note:
                'Two restorative slots opened from yesterday\'s 4 PM cancellation, plus today\'s 9 AM cancellation. Three D2740/D3330 plans accepted in the last 2 weeks fit the duration and provider.',
            },
            {
              gap: proactiveCancellation,
              providerName: 'Dr. Chen',
              chairLabel: 'General chair · Op 1',
              matchedIds: proactiveMatchedTxIds,
              recovered: proactiveMatchedTxIds.reduce(
                (s, id) => s + (treatmentPlans.find(t => t.id === id)?.feeEstimate || 0),
                0
              ),
              note:
                'Just-detected cancellation. Three composite/buildup plans match the 60-minute window. Two patients have current eligibility (last verified <30 days).',
            },
          ].map((row, idx) => (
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
                  .filter(d => row.matchedIds.includes(d.txId))
                  .map(d => (
                    <DraftCard key={d.id} draft={d} onQueue={onQueue} />
                  ))}
              </div>
            </Card>
          ))}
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
