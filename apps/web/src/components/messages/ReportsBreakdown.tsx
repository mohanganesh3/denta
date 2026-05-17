/**
 * ReportsBreakdown.tsx — Rich card for monthly close / reports.
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'
import { cx } from '@/lib/util'

interface ReconStep {
  label: string
  status: 'complete' | 'pending' | 'needs-review'
  value?: number
  amount?: number
  cumulative?: number
}

interface MonthlyClose {
  month: string
  totalRevenue?: number
  totalExpenses?: number
  netIncome: number
  reconSteps?: ReconStep[]
  reconciliationSteps?: ReconStep[]
  pnl?: Array<{ category: string; amount: number }>
}

export function ReportsBreakdown({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['monthly-close'],
    queryFn: () => api.get<MonthlyClose>('/reports/close?month=May+2026'),
    enabled: !data?.monthlyClose,
  })

  const close: MonthlyClose | undefined = data?.monthlyClose ?? fallback

  if (!close) return null
  const totalRevenue = close.totalRevenue ?? close.pnl?.filter(p => p.category === 'revenue').reduce((s, p) => s + p.amount, 0) ?? 0
  const totalExpenses = close.totalExpenses ?? close.pnl?.filter(p => p.category === 'expense').reduce((s, p) => s + p.amount, 0) ?? 0
  const reconSteps = close.reconSteps ?? close.reconciliationSteps ?? []

  const stepColor = (s: string) => {
    if (s === 'complete') return 'text-[var(--color-positive)] bg-[var(--color-positive-wash)]'
    if (s === 'needs-review') return 'text-[var(--color-warning)] bg-[var(--color-warning-wash)]'
    return 'text-[var(--color-ink-tertiary)] bg-[var(--color-canvas)]'
  }

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">
              Monthly close · {close.month}
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — P&L and reconciliation
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Net income {formatCurrency(close.netIncome)}
            </p>
          </div>
          <div className="flex gap-1">
            <SourceBadge source="Dentrix" />
            <SourceBadge source="QuickBooks" />
            <SourceBadge source="Gusto" />
          </div>
        </div>

        {/* P&L summary */}
        <div className="grid grid-cols-3 divide-x divide-[var(--color-hairline)] hairline-b">
          {[
            { label: 'Revenue', value: totalRevenue, color: 'text-[var(--color-positive)]' },
            { label: 'Expenses', value: totalExpenses, color: 'text-[var(--color-negative)]' },
            { label: 'Net income', value: close.netIncome, color: 'text-[var(--color-ink)]' },
          ].map(item => (
            <div key={item.label} className="p-3 text-center">
              <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium">{item.label}</div>
              <div className={cx('font-display font-semibold text-[16px] tabular mt-1', item.color)}>
                {formatCurrency(item.value)}
              </div>
            </div>
          ))}
        </div>

        {/* Reconciliation steps */}
        <div className="divide-y divide-[var(--color-hairline)]">
          {reconSteps.map((step: ReconStep, i: number) => (
            <div key={i} className="px-4 py-2.5 flex items-center justify-between">
              <span className="text-[12px] text-[var(--color-ink)]">{step.label}</span>
              <div className="flex items-center gap-2">
                {(step.value !== undefined || step.cumulative !== undefined || step.amount !== undefined) && (
                  <span className="text-[11px] tabular text-[var(--color-ink-muted)]">
                    {formatCurrency(step.cumulative ?? step.value ?? step.amount ?? 0)}
                  </span>
                )}
                <span className={cx('text-[10px] px-1.5 py-0.5 rounded font-medium', stepColor(step.status ?? 'complete'))}>
                  {step.status ?? 'complete'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </AgentBubble>
  )
}
