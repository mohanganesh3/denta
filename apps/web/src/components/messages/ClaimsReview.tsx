/**
 * ClaimsReview.tsx — Rich card for the 23 needs-review claims.
 * Groups by adjustment reason, shows actionable summary.
 */
import { formatCurrency } from '@/lib/format'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'

interface Claim {
  id: string
  patientDisplay: string
  adjustmentAmount: number
  cdtCode: string
  carrier: string
  adjustmentReason: string
  requiresAction: string
}

interface ClaimsReviewData {
  claims: Claim[]
  totalAdjustment: number
}

const REASON_COLOR: Record<string, string> = {
  'PPO adjustment': 'var(--color-positive)',
  'Patient responsibility': 'var(--color-warning)',
  'Downcoded': 'var(--color-negative)',
  'Benefit maximum reached': 'var(--color-ink-muted)',
  'Missing documentation': 'var(--color-negative)',
  'Coding error': 'var(--color-warning)',
}

export function ClaimsReview({ data }: { data?: ClaimsReviewData }) {
  if (!data || !data.claims) return null
  const { claims, totalAdjustment } = data

  const summary = claims.reduce((acc, c) => {
    if (!acc[c.adjustmentReason]) acc[c.adjustmentReason] = { count: 0, total: 0 }
    acc[c.adjustmentReason].count++
    acc[c.adjustmentReason].total += c.adjustmentAmount
    return acc
  }, {} as Record<string, { count: number; total: number }>)

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Claims review queue</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {claims.length} claims · {formatCurrency(totalAdjustment)} in adjustments
            </p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /></div>
        </div>
        {/* Summary by reason */}
        <div className="grid grid-cols-3 gap-px bg-[var(--color-hairline)]">
          {Object.entries(summary).filter(([, v]) => v.count > 0).map(([reason, d]) => (
            <div key={reason} className="bg-[var(--color-surface)] p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: REASON_COLOR[reason] || 'var(--color-hairline-strong)' }} />
                <span className="text-[10px] uppercase tracking-[0.05em] font-medium text-[var(--color-ink-tertiary)] truncate">{reason}</span>
              </div>
              <div className="font-display font-semibold text-[16px] tabular text-[var(--color-ink)]">{d.count}</div>
              <div className="text-[10.5px] text-[var(--color-ink-tertiary)] tabular">{formatCurrency(d.total)}</div>
            </div>
          ))}
        </div>
        {/* Top items */}
        <div className="divide-y divide-[var(--color-hairline)]">
          {claims.slice(0, 6).map(c => (
            <div key={c.id} className="px-4 py-2.5 text-[12px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-[var(--color-ink)]">{c.patientDisplay}</span>
                <span className="tabular text-[var(--color-ink-muted)]">{formatCurrency(c.adjustmentAmount)}</span>
              </div>
              <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
                {c.cdtCode} · {c.carrier} · {c.adjustmentReason} · {c.requiresAction}
              </div>
            </div>
          ))}
        </div>
        {claims.length > 6 && (
          <div className="px-4 py-2 hairline-t text-[11px] text-[var(--color-ink-tertiary)] text-center">
            +{claims.length - 6} more claims in review queue
          </div>
        )}
      </Card>
    </AgentBubble>
  )
}
