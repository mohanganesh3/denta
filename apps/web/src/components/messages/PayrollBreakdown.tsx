/**
 * PayrollBreakdown.tsx — Rich card for payroll data.
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'
import { cx } from '@/lib/util'

interface PayrollLine {
  id: string
  providerId?: string
  providerName: string
  role: string
  hours?: number
  hoursWorked?: number
  rate?: number
  basePay?: number
  bonus?: number
  totalPay?: number
  computedPay?: number
  productionPay?: number
  grossProduction?: number
  payrollPctOfProduction?: number
  benchmarkPctOfProduction?: number
  payrollPctTarget: number
}

interface PayrollPeriod {
  id: string
  label: string
  dueDate: string
  totalPay: number
  lines: PayrollLine[]
}

export function PayrollBreakdown({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['payroll'],
    queryFn: () => api.get<PayrollPeriod>('/payroll'),
    enabled: !data?.payroll,
  })

  const period: PayrollPeriod | undefined = data?.payroll ?? fallback

  if (!period) return null

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">
              Payroll · {period.label}
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — what each team member costs vs. earns
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Due {period.dueDate} · total {formatCurrency(period.totalPay)}
            </p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Gusto" /><SourceBadge source="QuickBooks" /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[560px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                <th className="px-4 py-2 font-medium">Provider</th>
                <th className="px-2 py-2 font-medium text-right">Hours</th>
                <th className="px-2 py-2 font-medium text-right">Base pay</th>
                <th className="px-2 py-2 font-medium text-right">Total pay</th>
                <th className="px-4 py-2 font-medium text-right">Pay ratio</th>
              </tr>
            </thead>
            <tbody>
              {period.lines.map((l: PayrollLine) => {
                const totalPay = l.totalPay ?? l.computedPay ?? 0
                const hours = l.hours ?? l.hoursWorked ?? 0
                const basePay = l.basePay ?? totalPay
                const gross = l.grossProduction ?? l.productionPay ?? 0
                const ratio = l.payrollPctOfProduction ?? (gross > 0 ? (totalPay / gross) * 100 : l.benchmarkPctOfProduction ?? 0)
                const target = l.payrollPctTarget ?? l.benchmarkPctOfProduction ?? 0
                const overTarget = ratio > target + 3
                return (
                  <tr key={l.id ?? l.providerId} className="hairline-t">
                    <td className="px-4 py-2">
                      <div className="text-[var(--color-ink)] font-medium">{l.providerName}</div>
                      <div className="text-[10px] text-[var(--color-ink-tertiary)]">{l.role}</div>
                    </td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">{hours}h</td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">{formatCurrency(basePay)}</td>
                    <td className="px-2 py-2 text-right tabular font-medium text-[var(--color-ink)]">{formatCurrency(totalPay)}</td>
                    <td className={cx(
                      'px-4 py-2 text-right tabular font-medium',
                      overTarget ? 'text-[var(--color-warning)]' : 'text-[var(--color-positive)]'
                    )}>
                      {ratio.toFixed(1)}% / {target}%
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </AgentBubble>
  )
}
