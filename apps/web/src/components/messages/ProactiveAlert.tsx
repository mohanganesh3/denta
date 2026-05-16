/**
 * ProactiveAlert.tsx — Turn 6 · the unprompted agent message.
 *
 * Slides in after short demo idle time. Announces a fresh cancellation event
 * in Dentrix, matches three unscheduled plans, and offers to draft outreach.
 * This is the closer: it proves the agent is event-driven, not just reactive.
 */

import { useState } from 'react'
import { Bell } from 'lucide-react'
import {
  proactiveCancellation,
  proactiveMatchedTxIds,
  treatmentPlans,
  formatCurrency,
} from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Button, Card, SourceBadge } from '../primitives'
import { useStore } from '@/lib/store'
import { uid } from '@/lib/util'

export function ProactiveAlert() {
  const { addApproval, addMessage } = useStore()
  const [drafted, setDrafted] = useState(false)

  const matched = proactiveMatchedTxIds.map(id => treatmentPlans.find(t => t.id === id)!).filter(Boolean)
  const total = matched.reduce((s, t) => s + t.feeEstimate, 0)

  const onDraft = () => {
    setDrafted(true)
    addApproval({
      id: uid('apr'),
      kind: 'outreach-batch',
      label: `Outreach draft · 3 patients · 2:30 PM cancellation`,
      meta: `Est. recovered production ${formatCurrency(total)}`,
      status: 'pending',
    })
    addMessage({
      id: uid('msg'),
      ts: Date.now(),
      kind: 'agent-text',
      text: 'Drafted and queued. Each message references the patient\'s accepted treatment plan date and the specific 2:30 PM slot tomorrow. Approval required before anything sends.',
      sources: ['Dentrix'],
    })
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
        Heads up — a cancellation came in two minutes ago. Dr. Chen, tomorrow at{' '}
        <span className="font-medium tabular">2:30 PM</span> (60 min). Three patients
        on your unscheduled-plan list fit a 60-minute restorative block.
      </p>

      <div className="mt-3">
        <Card padding="none" className="overflow-hidden bg-[var(--color-surface)]">
          <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
            <div>
              <div className="text-[13px] font-medium text-[var(--color-ink)]">
                Tomorrow · {proactiveCancellation.startTime}–{proactiveCancellation.endTime}
              </div>
              <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
                Dr. Chen · 60 min · general chair
              </div>
            </div>
            <SourceBadge source="Dentrix" />
          </div>
          <div className="divide-y divide-[var(--color-hairline)]">
            {matched.map(t => (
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
              recovered if all three book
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
      </div>

      <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-snug mt-3">
        This keeps schedule recovery inside review: draft first, approve next, then
        send outreach and commit any booking change.
      </p>
    </AgentBubble>
  )
}
