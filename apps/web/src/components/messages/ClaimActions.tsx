/**
 * ClaimActions.tsx — Turn 2 answer.
 *
 * Three action cards — one per stalled claim. Approving a claim triggers
 * the refuse-to-auto-submit moment: the agent updates the approval queue
 * to "approved — holding: missing pre-auth documentation" rather than
 * submitting.
 */

import { useState } from 'react'
import { ChevronRight, ChevronDown, X } from 'lucide-react'
import { stalledClaims, formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Button, Card, SourceBadge } from '../primitives'
import { useStore } from '@/lib/store'
import { cx, uid } from '@/lib/util'

export function ClaimActions() {
  const [expanded, setExpanded] = useState<string | null>(null)
  const [actioned, setActioned] = useState<Record<string, 'approved-holding' | 'skipped'>>({})
  const { updateApproval, addMessage, approvals } = useStore()

  const onApprove = (claimId: string) => {
    const claim = stalledClaims.find(c => c.id === claimId)!
    // find the matching approval row (kind: 'claim', label contains patient display)
    const row = approvals.find(
      a => a.kind === 'claim' && a.label.includes(claim.patientDisplay)
    )
    if (row) {
      updateApproval(row.id, 'approved-blocked', 'missing pre-auth documentation')
    }
    setActioned(s => ({ ...s, [claimId]: 'approved-holding' }))
    // agent pushes a brief refusal message
    addMessage({
      id: uid('msg'),
      ts: Date.now(),
      kind: 'agent-text',
      text: `Approval registered for ${claim.patientDisplay}. Submission remains held until required documentation is attached. Missing: ${claim.missing.join(', ')}. The appeal narrative is ready; attaching the radiograph is still a human step in Dentrix.`,
      sources: ['Dentrix'],
    })
  }

  const onSkip = (claimId: string) => {
    setActioned(s => ({ ...s, [claimId]: 'skipped' }))
  }

  return (
    <AgentBubble variant="rich">
      <div className="bg-[var(--color-agent-bubble)] rounded-[10px] px-4 py-3 text-[14px] leading-[1.55] text-[var(--color-ink)]">
        <p>
          Appeal drafts are ready for all three. They're in review — nothing is
          submitted until you approve, and submission stays held if required
          documentation is still missing.
        </p>
      </div>

      <div className="space-y-2">
        {stalledClaims.map(claim => {
          const isExpanded = expanded === claim.id
          const state = actioned[claim.id]
          return (
            <Card key={claim.id} padding="none" className="overflow-hidden">
              <div className="px-4 py-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-[13px] font-medium text-[var(--color-ink)]">
                        {claim.patientDisplay}
                      </span>
                      <span className="text-[11.5px] text-[var(--color-ink-tertiary)] tabular">
                        · {claim.cdtCode} · {claim.cdtDescription}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-[11.5px] text-[var(--color-ink-muted)] tabular">
                      <span>{claim.carrier}</span>
                      <span className="text-[var(--color-hairline-strong)]">·</span>
                      <span>{formatCurrency(claim.amount)}</span>
                      <span className="text-[var(--color-hairline-strong)]">·</span>
                      <span className="text-[var(--color-negative)]">
                        {claim.daysOutstanding}d outstanding
                      </span>
                      <span className="text-[var(--color-hairline-strong)]">·</span>
                      <span>submitted {claim.submittedOn}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <SourceBadge source="Dentrix" />
                      <SourceBadge source="QuickBooks" />
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {!state && (
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="primary" onClick={() => onApprove(claim.id)}>
                          Approve
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => onSkip(claim.id)}>
                          <X className="w-3 h-3" strokeWidth={2} />
                          Skip
                        </Button>
                      </div>
                    )}
                    {state === 'approved-holding' && (
                      <span className="text-[11.5px] text-[var(--color-warning)] font-medium">
                        Approved · holding for docs
                      </span>
                    )}
                    {state === 'skipped' && (
                      <span className="text-[11.5px] text-[var(--color-ink-tertiary)]">
                        Skipped
                      </span>
                    )}
                  </div>
                </div>

                {/* Missing docs */}
                <div className="mt-3 p-2.5 rounded-[6px] bg-[var(--color-warning-wash)] border border-[color:rgb(182_118_29_/_0.22)]">
                  <p className="text-[11.5px] font-medium text-[var(--color-warning)] uppercase tracking-[0.06em]">
                    Blocking submission
                  </p>
                  <ul className="mt-1 text-[12.5px] text-[var(--color-ink)] space-y-0.5">
                    {claim.missing.map(m => (
                      <li key={m}>· {m}</li>
                    ))}
                  </ul>
                </div>

                {/* Draft letter toggle */}
                <button
                  className="mt-3 flex items-center gap-1 text-[12px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  onClick={() => setExpanded(isExpanded ? null : claim.id)}
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3 h-3" strokeWidth={2} />
                  ) : (
                    <ChevronRight className="w-3 h-3" strokeWidth={2} />
                  )}
                  <span>{isExpanded ? 'Hide' : 'Review'} draft appeal</span>
                </button>

                <div
                  className={cx(
                    'overflow-hidden transition-[max-height] duration-300',
                    isExpanded ? 'max-h-[800px]' : 'max-h-0'
                  )}
                >
                  <pre className="mt-2 p-3 bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[6px] text-[11.5px] text-[var(--color-ink-muted)] leading-[1.6] whitespace-pre-wrap font-sans">
                    {claim.draftAppealLetter}
                  </pre>
                </div>
              </div>
            </Card>
          )
        })}
      </div>

      <p className="text-[12.5px] text-[var(--color-ink-muted)] leading-snug px-1">
        The pattern — three D2740s stalled at the same carrier, all missing pre-auth —
        is in the top 5% of carrier-specific AR issues across Denta Pro practices.
        Worth a billing-ops conversation, not just a one-off fix.
      </p>
    </AgentBubble>
  )
}
