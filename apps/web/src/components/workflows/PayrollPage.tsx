/**
 * PayrollPage.tsx — automated payroll workflow.
 *
 * Why this matters: dental payroll is the hardest cross-source workflow.
 * Associate pay = pct of *net collections after lab fees* (not gross
 * production), hygienists are flat daily rate plus reappointment bonus,
 * admin is hourly. Calculating it correctly requires Dentrix, QuickBooks
 * AP for labs, QuickBooks for collections, and Gusto for hours/rates.
 *
 * The agent does the cross-source math. The human reviews and submits.
 * No payroll runs without explicit approval.
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CheckCircle2,
  Lock,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Send,
} from 'lucide-react'
import { Card, SourceBadge, Button, Skeleton, SkeletonCard, SkeletonTable } from '../primitives'
import { cx } from '@/lib/util'
import { useStore } from '@/lib/store'
import { formatCurrency } from '@/lib/format'
import { DentaMark } from '../DentaMark'
import { useAskDenta } from '@/lib/useAskDenta'
import { api } from '@/lib/api/client'

interface PayrollLine {
  providerId: string
  providerName: string
  role: string
  contractTermsLabel: string
  hoursWorked: number
  netCollections: number
  labFees: number
  computedPay: number
  calcExplanation: string
  flags: string[]
}

interface PayrollPeriod {
  id: string
  label: string
  dueDate: string
  totalGross: number
  totalNet: number
  totalPay: number
  payrollPctOfProduction: number
  industryBenchmarkRangeLow: number
  industryBenchmarkRangeHigh: number
  lines: PayrollLine[]
}

export function PayrollPage() {
  const { addApproval, sessionId } = useStore()
  const { ask } = useAskDenta()
  const [expanded, setExpanded] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  const { data: period, isLoading } = useQuery({
    queryKey: ['payroll-current'],
    queryFn: () => api.get<PayrollPeriod>('/payroll/current'),
  })

  if (isLoading || !period) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
        <div className="flex items-baseline justify-between mb-2">
          <div className="space-y-1.5">
            <Skeleton width={100} height={22} />
            <Skeleton width={240} height={12} />
          </div>
          <div className="flex gap-2">
            <Skeleton width={80} height={28} rounded="md" />
            <Skeleton width={60} height={20} rounded="md" />
          </div>
        </div>
        <SkeletonCard lines={2} />
        <div className="grid grid-cols-3 gap-3">
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
        </div>
        <SkeletonTable rows={4} />
      </div>
    )
  }

  const benchmarkOk =
    period.payrollPctOfProduction >= period.industryBenchmarkRangeLow &&
    period.payrollPctOfProduction <= period.industryBenchmarkRangeHigh

  const onSubmitForApproval = async () => {
    setSubmitted(true)
    try {
      const approval = await api.post<any>(`/payroll/${encodeURIComponent(period.id)}/submit-for-approval`, {
        sessionId: sessionId ?? undefined,
      })
      addApproval(approval)
    } catch {
      setSubmitted(false)
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
      {/* Header */}
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
              Payroll Run Review
            </h1>
            <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-warning-wash)] text-[var(--color-warning)] font-medium">
              {submitted ? 'Awaiting approval' : 'Draft'}
            </span>
          </div>
          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-0.5">
            {period.label} · cross-sourced from Dentrix production, QuickBooks collections + AP, Gusto hours · due {period.dueDate}
          </p>
        </div>
        <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="default"
              onClick={() =>
                ask('Review this payroll run and highlight what needs attention before approval.', {
                  workflow: 'payroll',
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

      {/* Payroll run summary */}
      <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
        <div className="px-4 py-3 hairline-b flex items-center gap-2.5 bg-[var(--color-canvas)]">
          <div className="w-7 h-7 rounded-[7px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
            <DentaMark variant="agent" size={13} className="text-white" />
          </div>
          <div className="flex-1">
            <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">Payroll run · Review</span>
            <p className="text-[13px] font-semibold text-[var(--color-ink)]">Provider pay calculated from Dentrix, QuickBooks, and Gusto</p>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[var(--color-hairline)]">
          {[
            {
              color: 'text-[var(--color-negative)]',
              step: 'Source mismatch',
              title: 'Three systems, three different numbers',
              desc: 'Dentrix has gross production. QuickBooks has net collections and lab invoices. Gusto has hours. Dental associate pay = % of net collections AFTER lab fees — which means you need all three systems to compute one number. Most practices do this manually in a spreadsheet every two weeks.',
            },
            {
              color: 'text-[var(--color-brand)]',
              step: '① Matched',
              title: 'Joins all three sources automatically',
              desc: 'For each provider: reads their cases from Dentrix, matches collections from QuickBooks, deducts lab fees from AP invoices, applies their contract rate (% for doctors, flat + bonus for hygienists, hourly for admin), and shows the step-by-step math.',
            },
            {
              color: 'text-[var(--color-positive)]',
              step: '② Review',
              title: 'Review the math, then one click to Gusto',
              desc: 'Click any provider row to see the full calculation. Anomalies are flagged before approval, including Dr. Patel\'s production gap and Torres\'s recall miss. Nothing runs until you say go.',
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

      <div className="grid grid-cols-4 gap-3">
        <SummaryCard
          label="Gross production"
          value={formatCurrency(period.totalGross)}
          caption="Dentrix · attributable to providers"
        />
        <SummaryCard
          label="Net collections"
          value={formatCurrency(period.totalNet)}
          caption="QuickBooks · cash received this period"
        />
        <SummaryCard
          label="Computed pay"
          value={formatCurrency(period.totalPay)}
          caption={`${period.payrollPctOfProduction.toFixed(1)}% of production`}
          tone="primary"
        />
        <SummaryCard
          label="Benchmark"
          value={`${period.industryBenchmarkRangeLow}–${period.industryBenchmarkRangeHigh}%`}
          caption={
            benchmarkOk
              ? 'Within industry range'
              : 'Outside industry range — review'
          }
          tone={benchmarkOk ? 'positive' : 'warning'}
        />
      </div>

      {/* Pay lines */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b">
          <h3 className="text-[13px] font-medium">Pay lines · {period.lines.length} entries</h3>
          <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
            Click any row to see the line-by-line cross-source calculation
          </p>
        </div>
        <div className="divide-y divide-[var(--color-hairline)]">
          {period.lines.map(line => (
            <PayrollLineRow
              key={line.providerId}
              line={line}
              expanded={expanded === line.providerId}
              onToggle={() => setExpanded(expanded === line.providerId ? null : line.providerId)}
            />
          ))}
        </div>
        {/* Totals footer */}
        <div className="px-4 py-3 hairline-t bg-[var(--color-canvas)] grid grid-cols-4 items-baseline gap-4">
          <div>
            <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium">Total pay</div>
            <div className="font-display font-semibold text-[18px] text-[var(--color-ink)] tabular leading-tight mt-0.5">
              {formatCurrency(period.totalPay)}
            </div>
          </div>
          <div>
            <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium">Payroll % of production</div>
            <div
              className={cx(
                'font-display font-semibold text-[18px] tabular leading-tight mt-0.5',
                benchmarkOk ? 'text-[var(--color-positive)]' : 'text-[var(--color-warning)]'
              )}
            >
              {period.payrollPctOfProduction.toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium">Due date</div>
            <div className="text-[14px] text-[var(--color-ink)] tabular mt-0.5">{period.dueDate}</div>
          </div>
          <div className="text-right">
            {!submitted ? (
              <Button onClick={onSubmitForApproval} variant="primary">
                <Send className="w-3 h-3" strokeWidth={2} />
                Send to approval
              </Button>
            ) : (
              <span className="flex items-center justify-end gap-1.5 text-[12px] text-[var(--color-positive)] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                In approval queue
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* Submission flow visualization */}
      <Card padding="md">
        <h3 className="text-[13px] font-medium text-[var(--color-ink)] mb-3">Submission path</h3>
        <ol className="space-y-2.5">
          {[
            { label: 'Pay calculated across Dentrix × QuickBooks × Gusto', state: 'done' as const },
            { label: 'Human reviews and approves', state: submitted ? 'active' as const : 'pending' as const },
            { label: 'Push to Gusto via API · run direct deposits and tax filings', state: 'pending' as const },
            { label: 'Gusto journal entry → QuickBooks · payroll expense by department', state: 'pending' as const },
            { label: 'P&L updated · payroll % of production reconciled', state: 'pending' as const },
          ].map((step, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span
                className={cx(
                  'w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5 text-[10px] font-medium tabular',
                  step.state === 'done' &&
                    'bg-[var(--color-positive)] border-[var(--color-positive)] text-white',
                  step.state === 'active' &&
                    'bg-[var(--color-warning)] border-[var(--color-warning)] text-white animate-pulse',
                  step.state === 'pending' &&
                    'bg-[var(--color-canvas)] border-[var(--color-hairline-strong)] text-[var(--color-ink-tertiary)]'
                )}
              >
                {step.state === 'done' ? '✓' : i + 1}
              </span>
              <span
                className={cx(
                  'text-[12.5px] leading-snug',
                  step.state === 'pending' ? 'text-[var(--color-ink-muted)]' : 'text-[var(--color-ink)]'
                )}
              >
                {step.label}
              </span>
            </li>
          ))}
        </ol>
      </Card>

      {/* Guardrail */}
      <div className="p-3 rounded-[8px] bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-start gap-2.5">
        <Lock className="w-3.5 h-3.5 text-[var(--color-ink-muted)] flex-shrink-0 mt-0.5" strokeWidth={2} />
        <p className="text-[12px] text-[var(--color-ink-muted)] leading-snug">
          Pay is calculated and staged for review. Nothing is paid until approval.
        </p>
      </div>
    </div>
  )
}

function PayrollLineRow({
  line,
  expanded,
  onToggle,
}: {
  line: PayrollLine
  expanded: boolean
  onToggle: () => void
}) {
  const hasFlags = line.flags.length > 0
  return (
    <div>
      <button
        onClick={onToggle}
        className="w-full px-4 py-3 grid grid-cols-[1.4fr_0.7fr_0.9fr_0.9fr_0.6fr] items-center gap-4 text-left hover:bg-[var(--color-canvas)] transition-colors"
      >
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-[var(--color-ink)]">
              {line.providerName}
            </span>
            <span className="text-[10px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)]">
              {line.role}
            </span>
            {hasFlags && (
              <AlertTriangle
                className="w-3 h-3 text-[var(--color-warning)] flex-shrink-0"
                strokeWidth={2}
              />
            )}
          </div>
          <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5 leading-snug truncate">
            {line.contractTermsLabel}
          </div>
        </div>
        <div className="text-right tabular text-[12.5px] text-[var(--color-ink-muted)]">
          {line.hoursWorked}h
        </div>
        <div className="text-right tabular text-[12.5px] text-[var(--color-ink-muted)]">
          {line.role === 'Admin' ? '—' : formatCurrency(line.netCollections)}
        </div>
        <div className="text-right tabular text-[12.5px] text-[var(--color-ink-muted)]">
          {line.labFees > 0 ? '−' + formatCurrency(line.labFees) : '—'}
        </div>
        <div className="flex items-center justify-end gap-2">
          <span className="font-display font-semibold text-[14px] text-[var(--color-ink)] tabular">
            {formatCurrency(line.computedPay)}
          </span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-[var(--color-ink-tertiary)]" strokeWidth={2} />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[var(--color-ink-tertiary)]" strokeWidth={2} />
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 bg-[var(--color-canvas)] border-t border-[var(--color-hairline)]">
          <div className="pt-3 grid grid-cols-2 gap-4">
            <div>
              <h4 className="text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--color-ink-tertiary)] mb-1.5">
                Calculation
              </h4>
              <pre className="font-sans text-[11.5px] text-[var(--color-ink)] leading-[1.6] whitespace-pre-wrap bg-[var(--color-surface)] p-3 rounded-[6px] border border-[var(--color-hairline)]">
                {line.calcExplanation}
              </pre>
            </div>
            <div>
              <h4 className="text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--color-ink-tertiary)] mb-1.5">
                Cross-source attribution
              </h4>
              <ul className="space-y-1.5 text-[11.5px] text-[var(--color-ink)]">
                <li className="flex items-start gap-2">
                  <SourceBadge source="Dentrix" />
                  <span className="text-[var(--color-ink-muted)]">
                    Production attributed to provider via procedures performed
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <SourceBadge source="QuickBooks" />
                  <span className="text-[var(--color-ink-muted)]">
                    Collections matched to provider via patient-payment ledger
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <SourceBadge source="Gusto" />
                  <span className="text-[var(--color-ink-muted)]">
                    Hours and base rates fed into final payout calc
                  </span>
                </li>
              </ul>
              {hasFlags && (
                <div className="mt-3 p-2.5 rounded-[6px] bg-[var(--color-warning-wash)] border border-[color:rgb(182_118_29_/_0.22)]">
                  <p className="text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--color-warning)] mb-1">
                    Flag for human review
                  </p>
                  {line.flags.map((f, i) => (
                    <p key={i} className="text-[12px] text-[var(--color-ink)] leading-snug">
                      {f}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SummaryCard({
  label,
  value,
  caption,
  tone = 'neutral',
}: {
  label: string
  value: string
  caption: string
  tone?: 'neutral' | 'primary' | 'positive' | 'warning'
}) {
  const valueColor = {
    neutral: 'text-[var(--color-ink)]',
    primary: 'text-[var(--color-ink)]',
    positive: 'text-[var(--color-positive)]',
    warning: 'text-[var(--color-warning)]',
  }[tone]
  return (
    <div
      className="p-4 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium">
        {label}
      </div>
      <div className={cx('font-display font-semibold text-[22px] tabular mt-1 leading-tight', valueColor)}>
        {value}
      </div>
      <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5 leading-snug">
        {caption}
      </div>
    </div>
  )
}
