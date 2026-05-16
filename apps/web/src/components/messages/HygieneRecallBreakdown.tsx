/**
 * HygieneRecallBreakdown.tsx — Rich card for hygiene recall patient list.
 */
import { hygieneRecallList, hygieneRecallStats } from '@/data/kpiBreakdowns'
import { formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { cx } from '@/lib/util'

const STATUS_STYLE: Record<string, string> = {
  'Overdue': 'text-[var(--color-negative)]',
  'Due this month': 'text-[var(--color-warning)]',
  'Scheduled': 'text-[var(--color-positive)]',
  'Attempted — no answer': 'text-[var(--color-ink-muted)]',
}

export function HygieneRecallBreakdown() {
  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Hygiene recall recovery</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {hygieneRecallStats.totalOverdue} overdue · {formatCurrency(hygieneRecallStats.lostBenefitsAtRisk)} benefits at risk
            </p>
          </div>
          <SourceBadge source="Dentrix" />
        </div>
        {/* Provider rates */}
        <div className="grid grid-cols-2 gap-px bg-[var(--color-hairline)]">
          {Object.entries(hygieneRecallStats.byHygienist).map(([name, data]) => (
            <div key={name} className="bg-[var(--color-surface)] p-3">
              <div className="text-[11px] font-medium text-[var(--color-ink)]">{name}</div>
              <div className="font-display font-semibold text-[16px] tabular text-[var(--color-ink)]">{data.rate}%</div>
              <div className="text-[10.5px] text-[var(--color-ink-tertiary)]">{data.overdue} overdue of {data.total}</div>
            </div>
          ))}
        </div>
        {/* Patient list */}
        <div className="divide-y divide-[var(--color-hairline)]">
          {hygieneRecallList.slice(0, 8).map(p => (
            <div key={p.id} className="px-4 py-2 text-[12px] flex items-center justify-between">
              <div>
                <span className="font-medium text-[var(--color-ink)]">{p.patientDisplay}</span>
                <span className="text-[11px] text-[var(--color-ink-tertiary)] ml-2">{p.lastVisit} · {p.monthsOverdue}mo</span>
              </div>
              <span className={cx('text-[10.5px] font-medium', STATUS_STYLE[p.recallStatus] || '')}>{p.recallStatus}</span>
            </div>
          ))}
        </div>
      </Card>
    </AgentBubble>
  )
}
