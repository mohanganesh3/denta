/**
 * PayrollBreakdown.tsx — Rich card for payroll line items.
 *
 * Reads from the `currentPayrollPeriod` data shape: each line carries
 * `computedPay` and `benchmarkPctOfProduction`, plus a per-line `flags`
 * array (so practice-level flags are aggregated from line.flags here).
 */
import { currentPayrollPeriod } from '@/data/workflows'
import { formatCurrency } from '@/data/practice'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { cx } from '@/lib/util'

export function PayrollBreakdown() {
  const period = currentPayrollPeriod
  const allFlags = period.lines.flatMap(line =>
    line.flags.map(text => ({ provider: line.providerName, text }))
  )

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Payroll · {period.label}</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {formatCurrency(period.totalPay)} · {period.payrollPctOfProduction.toFixed(1)}% of production · due {period.dueDate}
            </p>
          </div>
          <div className="flex gap-1"><SourceBadge source="QuickBooks" /><SourceBadge source="Gusto" /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px] min-w-[380px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                <th className="px-4 py-2 font-medium">Provider</th>
                <th className="px-2 py-2 font-medium text-right">Hours</th>
                <th className="px-2 py-2 font-medium text-right">Pay</th>
                <th className="px-4 py-2 font-medium text-right">% Prod</th>
              </tr>
            </thead>
            <tbody>
              {period.lines.map(line => {
                const pct = line.benchmarkPctOfProduction
                const target = period.industryBenchmarkRangeHigh
                const overTarget = line.role !== 'Admin' && pct > target
                return (
                  <tr key={line.providerId} className="hairline-t">
                    <td className="px-4 py-2">
                      <span className="font-medium text-[var(--color-ink)]">{line.providerName}</span>
                      <span className="text-[10.5px] text-[var(--color-ink-tertiary)] ml-1">{line.role}</span>
                    </td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">{line.hoursWorked}h</td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink)]">{formatCurrency(line.computedPay)}</td>
                    <td className={cx('px-4 py-2 text-right tabular font-medium',
                      line.role === 'Admin' ? 'text-[var(--color-ink-tertiary)]' :
                      overTarget ? 'text-[var(--color-negative)]' : 'text-[var(--color-positive)]'
                    )}>
                      {line.role === 'Admin' ? '—' : `${pct.toFixed(1)}%`}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {allFlags.length > 0 && (
          <div className="px-4 py-2 hairline-t bg-[var(--color-warning-wash)] space-y-0.5">
            {allFlags.map((f, i) => (
              <p key={i} className="text-[11px] text-[var(--color-warning)]">
                <span className="font-medium">{f.provider}</span> · {f.text}
              </p>
            ))}
          </div>
        )}
      </Card>
    </AgentBubble>
  )
}
