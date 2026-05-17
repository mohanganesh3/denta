/**
 * ReportsPage.tsx — accounting-ready monthly close package.
 *
 * This is the answer to "automatically generating accounting-ready
 * reports" from Jack's pipeline. The agent reconciles all three systems
 * into a dental-specific P&L, AR aging split (insurance vs patient),
 * write-off analysis, and a one-click CPA delivery.
 *
 * Critical insight: a general bookkeeper uses gross production as
 * revenue → overpays taxes. The dental-specific reconciliation
 * (gross → contractual write-offs → AR shift → net collections) is
 * the correct revenue number. Denta does this automatically.
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Send, Lock, CheckCircle2, FileText } from 'lucide-react'
import { Card, SourceBadge, Button, Skeleton, SkeletonCard, SkeletonTable } from '../primitives'
import { cx } from '@/lib/util'
import { formatCurrency } from '@/lib/format'
import { useStore } from '@/lib/store'
import { DentaMark } from '../DentaMark'
import { useAskDenta } from '@/lib/useAskDenta'
import { api } from '@/lib/api/client'

interface PnlLine {
  label: string
  amount: number
  pctOfRevenue: number
  category: 'revenue' | 'expense'
  source: string
}

interface ArRow {
  bucket: string
  insurance: number
  patient: number
}

interface WriteOff {
  label: string
  amount: number
  isNormal: boolean
}

interface ReconciliationStep {
  label: string
  amount: number
  cumulative: number
}

interface MonthlyClose {
  month: string
  status: 'draft' | 'final'
  pnl: PnlLine[]
  arSnapshot: ArRow[]
  writeOffs: WriteOff[]
  reconciliationSteps: ReconciliationStep[]
  netIncome: number
  netIncomePctOfRevenue: number
  benchmarkRangeLow: number
  benchmarkRangeHigh: number
}

export function ReportsPage() {
  const { addApproval, sessionId } = useStore()
  const { ask } = useAskDenta()
  const [sentToCpa, setSentToCpa] = useState(false)
  const [pdfPrepared, setPdfPrepared] = useState(false)

  const { data: close, isLoading } = useQuery({
    queryKey: ['monthly-close', 'May 2026'],
    queryFn: () => api.get<MonthlyClose>('/reports/monthly-close/May%202026'),
  })

  if (isLoading || !close) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
        <div className="flex items-baseline justify-between mb-2">
          <div className="space-y-1.5">
            <Skeleton width={90} height={22} />
            <Skeleton width={300} height={12} />
          </div>
          <div className="flex gap-2">
            <Skeleton width={80} height={28} rounded="md" />
            <Skeleton width={60} height={20} rounded="md" />
          </div>
        </div>
        <SkeletonCard lines={3} />
        <SkeletonTable rows={6} />
        <div className="grid grid-cols-2 gap-3">
          <SkeletonTable rows={4} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    )
  }

  const revenue = close.pnl.filter(l => l.category === 'revenue')
  const expenses = close.pnl.filter(l => l.category === 'expense')
  const totalExpenses = expenses.reduce((s, l) => s + l.amount, 0)

  const onSendToCpa = async () => {
    setSentToCpa(true)
    try {
      const approval = await api.post<any>(`/reports/${encodeURIComponent(close.month)}/send-to-cpa`, {
        sessionId: sessionId ?? undefined,
      })
      addApproval(approval)
    } catch {
      setSentToCpa(false)
    }
  }

  const onPreparePdf = () => {
    setPdfPrepared(true)
    window.setTimeout(() => window.print(), 120)
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
      {/* Header */}
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
              Monthly Close Review
            </h1>
            <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-brand-wash)] text-[var(--color-brand)] font-medium">
              Monthly close · {close.status === 'draft' ? 'Draft' : 'Final'}
            </span>
          </div>
          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-0.5">
            {close.month} · reconciled from Dentrix, QuickBooks, Gusto · CPA-ready
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="default"
            onClick={() =>
              ask('Review this monthly close package before I send it to the CPA.', {
                workflow: 'reports',
              })
            }
          >
            <DentaMark variant="agent" size={11} />
            Ask Denta
          </Button>
          <SourceBadge source="Dentrix" />
          <SourceBadge source="QuickBooks" />
          <SourceBadge source="Gusto" />
        </div>
      </div>

      {/* Monthly close summary */}
      <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
        <div className="px-4 py-3 hairline-b flex items-center gap-2.5 bg-[var(--color-canvas)]">
          <div className="w-7 h-7 rounded-[7px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
            <DentaMark variant="agent" size={13} className="text-white" />
          </div>
          <div className="flex-1">
            <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">Close run · Monthly</span>
            <p className="text-[13px] font-semibold text-[var(--color-ink)]">Dental monthly close ready for review</p>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[var(--color-hairline)]">
          {[
            {
              color: 'text-[var(--color-negative)]',
              step: 'Revenue check',
              title: 'General CPAs use the wrong revenue number',
              desc: 'Most bookkeepers report gross production ($142,380) as revenue. But dental practices have PPO contractual write-offs ($18,440) that reduce what you actually collect. Using the wrong number overstates taxable income by ~$22,540 and costs ~$4,500/year in excess taxes.',
            },
            {
              color: 'text-[var(--color-brand)]',
              step: '① Reconciled',
              title: 'Computes the correct revenue: net collections',
              desc: 'Gross production → minus contractual write-offs (Delta PPO adjustments) → minus AR shift → equals net collections ($119,840). This is the number your CPA should use. The reconciliation is generated across Dentrix, QuickBooks, and Gusto every month.',
            },
            {
              color: 'text-[var(--color-positive)]',
              step: '② Package',
              title: 'CPA-ready package in one click',
              desc: 'P&L in dental format, AR aging split by insurance vs patient, write-off analysis (contractual vs bad debt), provider productivity, and payroll summary — all reconciled. Review it, approve, and it goes to your CPA with all three sources cited.',
            },
          ].map(({ color, step, title, desc }, i) => (
            <div key={i} className="p-4">
              <span className={`text-[10px] uppercase tracking-[0.08em] font-semibold ${color}`}>{step}</span>
              <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1 mt-1">{title}</p>
              <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Revenue reconciliation — the critical dental-specific step */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Revenue reconciliation</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Gross production → net collections · the correct revenue number for tax purposes
            </p>
          </div>
          <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--color-positive)] font-medium px-1.5 py-0.5 rounded-[4px] bg-[var(--color-positive-wash)]">
            Dental-specific
          </span>
        </div>
        <div className="px-4 py-3">
          <div className="space-y-2">
            {close.reconciliationSteps.map((step, i) => {
              const isLast = i === close.reconciliationSteps.length - 1
              return (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {i > 0 && !isLast && (
                      <span className="text-[12px] text-[var(--color-ink-tertiary)]">−</span>
                    )}
                    {isLast && (
                      <span className="text-[12px] text-[var(--color-ink-tertiary)]">=</span>
                    )}
                    {i === 0 && <span className="w-3" />}
                    <span
                      className={cx(
                        'text-[13px]',
                        isLast ? 'font-medium text-[var(--color-ink)]' : 'text-[var(--color-ink-muted)]'
                      )}
                    >
                      {step.label}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-3">
                    {step.amount !== 0 && (
                      <span
                        className={cx(
                          'text-[12.5px] tabular',
                          step.amount < 0 ? 'text-[var(--color-negative)]' : 'text-[var(--color-ink-muted)]'
                        )}
                      >
                        {step.amount < 0 ? '−' : ''}
                        {formatCurrency(Math.abs(step.amount))}
                      </span>
                    )}
                    <span
                      className={cx(
                        'text-[13px] tabular font-medium',
                        isLast ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink-muted)]'
                      )}
                    >
                      {formatCurrency(step.cumulative)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="mt-3 p-2.5 rounded-[6px] bg-[var(--color-brand-wash)] border border-[color:rgb(45_91_255_/_0.15)]">
            <p className="text-[11.5px] text-[var(--color-ink)] leading-snug">
              A general bookkeeper often uses gross production ($142,380) as revenue — that overstates taxable income by ~$22,540 and overpays taxes by ~$4,500/year. The correct revenue is net collections: {formatCurrency(close.reconciliationSteps[close.reconciliationSteps.length - 1].cumulative)}.
            </p>
          </div>
        </div>
      </Card>

      {/* P&L */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">Profit & Loss · dental format</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Line items mapped to dental-specific categories · % of revenue shown
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={cx(
                'text-[10.5px] font-medium tabular px-1.5 py-0.5 rounded-[4px]',
                close.netIncomePctOfRevenue >= close.benchmarkRangeLow
                  ? 'bg-[var(--color-positive-wash)] text-[var(--color-positive)]'
                  : 'bg-[var(--color-warning-wash)] text-[var(--color-warning)]'
              )}
            >
              Net income {close.netIncomePctOfRevenue}% · target {close.benchmarkRangeLow}–{close.benchmarkRangeHigh}%
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] min-w-[560px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                <th className="px-4 py-2 font-medium">Line item</th>
                <th className="px-2 py-2 font-medium text-right">Amount</th>
                <th className="px-2 py-2 font-medium text-right">% of revenue</th>
                <th className="px-4 py-2 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {/* Revenue */}
              {revenue.map(l => (
                <tr key={l.label} className="hairline-t bg-[var(--color-positive-wash)]">
                  <td className="px-4 py-2 font-medium text-[var(--color-ink)]">{l.label}</td>
                  <td className="px-2 py-2 text-right tabular font-medium text-[var(--color-ink)]">
                    {formatCurrency(l.amount)}
                  </td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                    {l.pctOfRevenue.toFixed(0)}%
                  </td>
                  <td className="px-4 py-2">
                    <SourceBadge source={l.source} />
                  </td>
                </tr>
              ))}
              {/* Expenses */}
              {expenses.map(l => (
                <tr key={l.label} className="hairline-t">
                  <td className="px-4 py-2 text-[var(--color-ink)]">{l.label}</td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                    {formatCurrency(l.amount)}
                  </td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                    {l.pctOfRevenue.toFixed(1)}%
                  </td>
                  <td className="px-4 py-2">
                    <SourceBadge source={l.source} />
                  </td>
                </tr>
              ))}
              {/* Totals */}
              <tr className="hairline-t bg-[var(--color-canvas)]">
                <td className="px-4 py-2 font-medium text-[var(--color-ink)]">Total expenses</td>
                <td className="px-2 py-2 text-right tabular font-medium text-[var(--color-ink)]">
                  {formatCurrency(totalExpenses)}
                </td>
                <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                  {((totalExpenses / revenue[0].amount) * 100).toFixed(1)}%
                </td>
                <td className="px-4 py-2" />
              </tr>
              <tr className="hairline-t bg-[var(--color-positive-wash)]">
                <td className="px-4 py-2.5 font-semibold text-[var(--color-ink)]">Net income</td>
                <td className="px-2 py-2.5 text-right tabular font-semibold text-[var(--color-positive)]">
                  {formatCurrency(close.netIncome)}
                </td>
                <td className="px-2 py-2.5 text-right tabular font-semibold text-[var(--color-positive)]">
                  {close.netIncomePctOfRevenue.toFixed(1)}%
                </td>
                <td className="px-4 py-2.5" />
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      {/* AR snapshot + write-offs side by side */}
      <div className="grid grid-cols-2 gap-3">
        {/* AR snapshot */}
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-2.5 hairline-b">
            <h3 className="text-[13px] font-medium">AR aging · insurance vs patient</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Split view for CPA — insurance AR is collectible, patient AR may need bad-debt review
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                  <th className="px-4 py-2 font-medium">Bucket</th>
                  <th className="px-2 py-2 font-medium text-right">Insurance</th>
                  <th className="px-2 py-2 font-medium text-right">Patient</th>
                  <th className="px-4 py-2 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {close.arSnapshot.map(row => (
                  <tr key={row.bucket} className="hairline-t">
                    <td className="px-4 py-2 text-[var(--color-ink)]">{row.bucket} days</td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                      {formatCurrency(row.insurance)}
                    </td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                      {formatCurrency(row.patient)}
                    </td>
                    <td className="px-4 py-2 text-right tabular font-medium text-[var(--color-ink)]">
                      {formatCurrency(row.insurance + row.patient)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Write-offs */}
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-2.5 hairline-b">
            <h3 className="text-[13px] font-medium">Write-off analysis</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              PPO contractual ≠ bad debt ≠ courtesy — CPA needs these separated
            </p>
          </div>
          <div className="divide-y divide-[var(--color-hairline)]">
            {close.writeOffs.map(w => (
              <div key={w.label} className="px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={cx(
                      'w-1.5 h-1.5 rounded-full',
                      w.isNormal ? 'bg-[var(--color-positive)]' : 'bg-[var(--color-negative)]'
                    )}
                  />
                  <span className="text-[13px] text-[var(--color-ink)]">{w.label}</span>
                </div>
                <span className="tabular text-[13px] font-medium text-[var(--color-ink)]">
                  {w.amount === 0 ? '$0' : formatCurrency(w.amount)}
                </span>
              </div>
            ))}
          </div>
          <div className="px-4 py-2.5 hairline-t bg-[var(--color-canvas)]">
            <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-snug">
              All write-offs are contractual (PPO adjustments) or courtesy (employee discounts). No bad debt this period.
            </p>
          </div>
        </Card>
      </div>

      {/* Report package + CPA delivery */}
      <Card padding="md">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-[13px] font-medium text-[var(--color-ink)] mb-2">
              Report package
            </h3>
            <ul className="space-y-1.5">
              {[
                'P&L Statement (dental format)',
                'AR Aging (insurance + patient split)',
                'Provider Productivity Report',
                'Write-off & Adjustment Analysis',
                'Payroll Summary (Gusto-reconciled)',
              ].map(r => (
                <li key={r} className="flex items-center gap-2 text-[12.5px] text-[var(--color-ink)]">
                  <FileText className="w-3 h-3 text-[var(--color-ink-muted)]" strokeWidth={2} />
                  {r}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Button variant="default" size="sm" onClick={onPreparePdf}>
              <Download className="w-3 h-3" strokeWidth={2} />
              {pdfPrepared ? 'PDF package prepared' : 'Prepare PDF package'}
            </Button>
            {pdfPrepared && (
              <p className="max-w-[180px] text-right text-[10.5px] leading-snug text-[var(--color-ink-tertiary)]">
                Reconciliation package is ready for CPA review.
              </p>
            )}
            {!sentToCpa ? (
              <Button variant="primary" size="sm" onClick={onSendToCpa}>
                <Send className="w-3 h-3" strokeWidth={2} />
                Send to CPA
              </Button>
            ) : (
              <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--color-positive)] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                In approval queue
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* Guardrail */}
      <div className="p-3 rounded-[8px] bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-start gap-2.5">
        <Lock className="w-3.5 h-3.5 text-[var(--color-ink-muted)] flex-shrink-0 mt-0.5" strokeWidth={2} />
        <p className="text-[12px] text-[var(--color-ink-muted)] leading-snug">
          Sending to your CPA requires approval. QuickBooks ledger entries and Gusto payroll records are never modified from this screen; this workflow reads, reconciles, and packages the close.
        </p>
      </div>
    </div>
  )
}
