/**
 * ClaimsPage.tsx — dedicated view for the insurance claim automation feature.
 *
 * This is the answer to "automatically posting insurance claims" from Jack's
 * email. Shows three queues (straight-through, needs review, flagged), carrier
 * breakdown, and a daily trend chart.
 */

import { useQuery } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAskDenta } from '@/lib/useAskDenta'
import { AlertOctagon, Zap, Brain, FileSearch, FilePen } from 'lucide-react'
import { cx } from '@/lib/util'
import { DentaMark } from '../DentaMark'
import { formatCurrency, formatPercent } from '@/lib/format'
import { Skeleton, SkeletonCard, SkeletonTable } from '../primitives'
import { api } from '@/lib/api/client'

interface ClaimsPipeline {
  submittedMTD: number
  autoPosted: number
  autoPostRate: number
  needsReview: number
  flagged: number
}

interface ClaimsDaily {
  date: string
  autoPosted: number
  flagged: number
}

interface CarrierClaimHealth {
  carrier: string
  autoPostRate: number
}

interface StalledClaim {
  id: string
  patientDisplay: string
  cdtCode: string
  carrier: string
  amount: number
  daysOutstanding: number
  missing: string[]
}


export function ClaimsPage() {
  const { ask } = useAskDenta()

  const { data: claimsPipeline, isLoading: loadingPipeline } = useQuery({
    queryKey: ['claims-pipeline'],
    queryFn: () => api.get<ClaimsPipeline>('/claims/pipeline'),
  })

  const { data: claimsDaily = [] } = useQuery({
    queryKey: ['claims-daily'],
    queryFn: () => api.get<ClaimsDaily[]>('/claims/daily'),
  })

  const { data: carrierClaimHealth = [] } = useQuery({
    queryKey: ['carrier-claim-health'],
    queryFn: () => api.get<CarrierClaimHealth[]>('/claims/by-carrier'),
  })

  const { data: stalledClaims = [] } = useQuery({
    queryKey: ['stalled-claims'],
    queryFn: () => api.get<StalledClaim[]>('/claims/flagged'),
  })

  const onAskStalled = () => {
    ask('Draft fixes for the stalled Delta Dental D2740 claims. What documentation is missing for each, and what should the appeal narrative emphasize?', {
      workflow: 'claims',
    })
  }

  if (loadingPipeline || !claimsPipeline) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
        <div className="flex items-baseline justify-between mb-2">
          <div className="space-y-1.5">
            <Skeleton width={80} height={22} />
            <Skeleton width={240} height={12} />
          </div>
        </div>
        <SkeletonCard lines={3} />
        <div className="grid grid-cols-4 gap-3">
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2"><SkeletonCard lines={4} /></div>
          <SkeletonCard lines={4} />
        </div>
        <SkeletonTable rows={3} />
      </div>
    )
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
      {/* Page header */}
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
              Claims Exception Workflow
            </h1>
            <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-brand-wash)] text-[var(--color-brand)] font-medium">
              Automation · Live
            </span>
          </div>
          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-0.5">
            Claim posting · ERA reconciliation · exception review
          </p>
        </div>
      </div>

      {/* Claim run summary */}
      <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
        <div className="px-4 py-3 hairline-b flex items-center gap-2.5 bg-[var(--color-canvas)]">
          <div className="w-7 h-7 rounded-[7px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
            <DentaMark variant="agent" size={13} className="text-white" />
          </div>
          <div className="flex-1">
            <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">Claim run · May MTD</span>
            <p className="text-[13px] font-semibold text-[var(--color-ink)]">147 claims processed this month</p>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[var(--color-hairline)]">
          {[
            {
              Icon: FileSearch,
              color: 'text-[var(--color-brand)]',
              step: '① Scanned',
              title: 'Read every new claim from Dentrix',
              desc: 'CDT code, tooth number, carrier, and procedure date are checked against each payer\'s pre-authorization requirements. Delta Dental D2740 crowns require pre-auth + periapical X-ray.',
              source: 'Dentrix',
            },
            {
              Icon: Brain,
              color: 'text-[var(--color-ink)]',
              step: '② Decided',
              title: '112 clean claims straight-through posted (76%)',
              desc: 'Claims with complete documentation, fee-schedule match, and no prior denial pattern follow the configured billing policy. The other 35 were held for review or flagged as exceptions.',
              source: 'Rules + Dentrix',
            },
            {
              Icon: FilePen,
              color: 'text-[var(--color-warning)]',
              step: '③ Drafted fixes',
              title: '3 Delta claims need your eyes',
              desc: 'All three D2740 claims share the same problem: pre-auth docs weren\'t attached. A specific appeal packet is ready for each claim once documentation is confirmed.',
              source: 'Review queue',
              highlight: true,
            },
          ].map(({ Icon, color, step, title, desc, source, highlight }, i) => (
            <div key={i} className={`p-4 ${highlight ? 'bg-[var(--color-warning-wash)]' : ''}`}>
              <div className="flex items-center gap-1.5 mb-1.5">
                <Icon className={`w-3.5 h-3.5 ${color}`} strokeWidth={2} />
                <span className={`text-[10px] uppercase tracking-[0.08em] font-semibold ${color}`}>{step}</span>
                <span className="ml-auto text-[9.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em]">{source}</span>
              </div>
              <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1">{title}</p>
              <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Hero stats row */}
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="Submitted MTD" value={claimsPipeline.submittedMTD} caption="claims" tone="neutral" />
        <StatCard
          label="Straight-through posted"
          value={claimsPipeline.autoPosted}
          caption={formatPercent(claimsPipeline.autoPostRate, 0) + ' clean-claim rate'}
          tone="positive"
          icon={<Zap className="w-3 h-3" strokeWidth={2} />}
        />
        <StatCard
          label="Needs review"
          value={claimsPipeline.needsReview}
          caption="in approval queue"
          tone="warning"
        />
        <StatCard
          label="Flagged"
          value={claimsPipeline.flagged}
          caption="require attention"
          tone="negative"
        />
      </div>

      {/* Daily trend + carrier breakdown */}
      <div className="grid grid-cols-3 gap-3">
        <div
          className="col-span-2 p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
          style={{ boxShadow: 'var(--shadow-xs)' }}
        >
          <div className="mb-3">
            <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">
              Daily claim activity
            </h2>
            <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
              Last 30 days · stacked by disposition
            </p>
          </div>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={claimsDaily} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" axisLine={false} tickLine={false} interval={2} tick={{ fontSize: 10 }} />
                <YAxis axisLine={false} tickLine={false} width={30} tick={{ fontSize: 10 }} />
                <Tooltip
                  cursor={{ fill: 'rgba(14,17,22,0.04)' }}
                  formatter={(value, name) => [
                    value,
                    name === 'autoPosted'
                      ? 'Auto-posted'
                      : name === 'flagged'
                        ? 'Flagged'
                        : String(name),
                  ]}
                  labelFormatter={label => `Date: ${label}`}
                />
                <Bar dataKey="autoPosted" stackId="a" fill="var(--color-ink)" isAnimationActive={false} />
                <Bar dataKey="flagged" stackId="a" fill="var(--color-negative)" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-4 mt-2 text-[11.5px] text-[var(--color-ink-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[var(--color-ink)]" />
              Auto-posted
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[var(--color-negative)]" />
              Flagged
            </span>
          </div>
        </div>

        <div
          className="col-span-1 p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
          style={{ boxShadow: 'var(--shadow-xs)' }}
        >
          <div className="mb-3">
            <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">
              By carrier
            </h2>
            <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
              Auto-post rate by payer
            </p>
          </div>
          <div className="space-y-2.5">
            {carrierClaimHealth.map(c => (
              <div key={c.carrier}>
                <div className="flex items-baseline justify-between mb-1">
                  <span className="text-[12px] text-[var(--color-ink)] truncate">{c.carrier}</span>
                  <span className="text-[11.5px] tabular text-[var(--color-ink-muted)]">
                    {c.autoPostRate}%
                  </span>
                </div>
                <div className="h-1 rounded-full bg-[var(--color-hairline)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: c.autoPostRate + '%',
                      background: c.autoPostRate >= 80 ? 'var(--color-positive)' : c.autoPostRate >= 70 ? 'var(--color-ink)' : 'var(--color-warning)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Flagged queue */}
      <div
        className="p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
        style={{ boxShadow: 'var(--shadow-xs)' }}
      >
        <div className="flex items-baseline justify-between mb-3">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--color-ink)] flex items-center gap-2">
              <AlertOctagon className="w-3.5 h-3.5 text-[var(--color-negative)]" strokeWidth={2} />
              Flagged · requires attention
            </h2>
            <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
              Held because pre-authorization documentation is missing on all three.
            </p>
          </div>
          <button
            onClick={onAskStalled}
            className="flex items-center gap-1 h-7 px-2.5 rounded-[6px] border border-[var(--color-ink)] text-[12px] text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
          >
            <DentaMark variant="agent" size={11} />
            Draft fixes in Ask Denta
          </button>
        </div>

        <div className="overflow-x-auto">
        <table className="w-full text-[12.5px] min-w-[640px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
              <th className="py-2 font-medium">Patient</th>
              <th className="py-2 font-medium">CDT</th>
              <th className="py-2 font-medium">Carrier</th>
              <th className="py-2 font-medium text-right">Amount</th>
              <th className="py-2 font-medium text-right">Days out</th>
              <th className="py-2 font-medium">Blocker</th>
            </tr>
          </thead>
          <tbody>
            {stalledClaims.map(c => (
              <tr key={c.id} className="hairline-t">
                <td className="py-2.5 text-[var(--color-ink)] font-medium">{c.patientDisplay}</td>
                <td className="py-2.5 text-[var(--color-ink-muted)] tabular">{c.cdtCode}</td>
                <td className="py-2.5 text-[var(--color-ink-muted)]">{c.carrier}</td>
                <td className="py-2.5 text-right tabular font-medium text-[var(--color-ink)]">{formatCurrency(c.amount)}</td>
                <td className="py-2.5 text-right tabular text-[var(--color-negative)] font-medium">{c.daysOutstanding}</td>
                <td className="py-2.5 text-[11px] text-[var(--color-ink-muted)]">{c.missing[0]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  caption,
  tone,
  icon,
}: {
  label: string
  value: number
  caption: string
  tone: 'neutral' | 'positive' | 'warning' | 'negative'
  icon?: React.ReactNode
}) {
  const toneColor = {
    neutral: 'text-[var(--color-ink-muted)]',
    positive: 'text-[var(--color-positive)]',
    warning: 'text-[var(--color-warning)]',
    negative: 'text-[var(--color-negative)]',
  }[tone]

  return (
    <div
      className="p-4 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className={cx('flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] font-medium', toneColor)}>
        {icon}
        {label}
      </div>
      <div className="font-display font-semibold text-[26px] text-[var(--color-ink)] tabular mt-1 leading-tight">
        {value}
      </div>
      <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">{caption}</div>
    </div>
  )
}
