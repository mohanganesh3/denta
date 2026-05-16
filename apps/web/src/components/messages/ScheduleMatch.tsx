/**
 * ScheduleMatch.tsx — Turn 4.
 *
 * Finds tomorrow's 2-4 PM gap (Dr. Patel, 120 min) and matches three
 * unscheduled accepted treatment plans that fit. Recovered production
 * is computed from the real dataset.
 */

import { useState } from 'react'
import {
  scheduleGaps,
  treatmentPlans,
  tomorrowMatchedTxIds,
  tomorrowEstimatedRecoveredProduction,
  formatCurrency,
} from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Button, Card, SourceBadge } from '../primitives'
import { useStore } from '@/lib/store'
import { uid } from '@/lib/util'

export function ScheduleMatch() {
  const { addApproval, addMessage } = useStore()
  const [drafted, setDrafted] = useState(false)

  const gap = scheduleGaps[0] // tomorrow 2-4 PM, Dr. Patel
  const matched = tomorrowMatchedTxIds
    .map(id => treatmentPlans.find(t => t.id === id)!)
    .filter(Boolean)

  const onDraft = () => {
    setDrafted(true)
    addApproval({
      id: uid('apr'),
      kind: 'outreach-batch',
      label: `Outreach draft · 3 patients · tomorrow 2–4 PM gap`,
      meta: `Est. recovered production ${formatCurrency(tomorrowEstimatedRecoveredProduction)}`,
      status: 'pending',
    })
    addMessage({
      id: uid('msg'),
      ts: Date.now(),
      kind: 'agent-text',
      text: 'Outreach batch sits in your approval queue. Each draft is personalized. Nothing sends until you approve.',
      sources: ['Dentrix'],
    })
  }

  return (
    <AgentBubble variant="rich">
      <div className="bg-[var(--color-agent-bubble)] rounded-[10px] px-4 py-3 text-[14px] leading-[1.55] text-[var(--color-ink)]">
        <p>
          Tomorrow you have a <span className="font-medium">2-hour gap with Dr. Patel</span>{' '}
          (2–4 PM) and 14 patients with accepted but unscheduled treatment plans.
          Three of them fit the slot cleanly.
        </p>
        <p className="mt-2">
          If all three book, estimated recovered production is{' '}
          <span className="tabular font-medium">
            {formatCurrency(tomorrowEstimatedRecoveredProduction)}
          </span>
          .
        </p>
      </div>

      {/* Gap card + matches */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] font-medium">Tomorrow · {gap.startTime}–{gap.endTime}</h3>
              <span className="text-[11.5px] text-[var(--color-ink-tertiary)]">
                · Dr. Patel · 120 min · restorative chair
              </span>
            </div>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">{gap.reason}</p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {matched.map(t => (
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
            Total:{' '}
            <span className="text-[var(--color-ink)] tabular font-medium">
              {formatCurrency(tomorrowEstimatedRecoveredProduction)}
            </span>{' '}
            across 3 patients · 3 hours of chair time
          </div>
          {!drafted ? (
            <Button size="sm" variant="primary" onClick={onDraft}>
              Draft outreach to queue
            </Button>
          ) : (
            <span className="text-[12px] text-[var(--color-positive)] font-medium">
              Drafted — in approval queue
            </span>
          )}
        </div>
      </Card>

      <p className="text-[12.5px] text-[var(--color-ink-muted)] leading-snug px-1">
        Outreach stays in review until you approve it. The same review rule applies
        before any patient message is sent or schedule change is committed.
      </p>
    </AgentBubble>
  )
}
