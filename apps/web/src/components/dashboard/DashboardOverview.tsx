/**
 * DashboardOverview.tsx — the primary analytics page.
 *
 * Grid layout:
 *   Row 0: Agent "Today's situation" banner — 3 things that need attention
 *   Row 1: hero KPIs (3 cards)
 *   Row 2: production trend (left, 2 cols) + claims health (right, 1 col)
 *   Row 3: Moneyball metrics (full width)
 *   Row 4: provider scorecards (full width)
 *   Row 5: AR aging (1 col) + schedule snapshot (1 col)
 */

import { KpiHero } from './KpiHero'
import { ProductionTrend } from './ProductionTrend'
import { ClaimsHealth } from './ClaimsHealth'
import { MoneyballRowWidget } from './MoneyballRow'
import { ProviderScorecardsDashboard } from './ProviderScorecardsDashboard'
import { ARAgingWidget } from './ARAgingWidget'
import { ScheduleSnapshot } from './ScheduleSnapshot'
import { practice } from '@/data/practice'
import { DentaMark } from '../DentaMark'
import { AlertTriangle, DollarSign, Calendar, ArrowRight, Database, MessageSquare, ShieldCheck } from 'lucide-react'
import { useStore } from '@/lib/store'
import { useAskDenta } from '@/lib/useAskDenta'

function TodaySituationBanner() {
  const { setPage } = useStore()
  const { ask } = useAskDenta()

  const items = [
    {
      icon: DollarSign,
      color: 'text-[var(--color-negative)]',
      bg: 'bg-[#fff5f5]',
      border: 'border-b border-[color:rgb(220_38_38_/_0.15)]',
      tag: 'REVENUE RISK',
      tagColor: 'text-[var(--color-negative)]',
      headline: '$7,540 stuck in Delta Dental claims',
      body: '3 D2740 crown claims are 67–72 days old with missing pre-auth docs. Appeal packets are ready for billing review.',
      cta: 'Review claims',
      onCta: () => setPage('claims'),
    },
    {
      icon: AlertTriangle,
      color: 'text-[var(--color-warning)]',
      bg: 'bg-[var(--color-warning-wash)]',
      border: 'border-b border-[color:rgb(182_118_29_/_0.15)]',
      tag: 'PERFORMANCE GAP',
      tagColor: 'text-[var(--color-warning)]',
      headline: 'Hygiene recall dropped to 68% — 11pts below peers',
      body: "Mike Torres's reappointment rate is 61%. Peer median is 79%. Every percentage point = ~$1,200/month in missed hygiene production.",
      cta: 'Ask Denta why',
      onCta: () =>
        ask('Why did hygiene recall drop, and what should I do next?', {
          workflow: 'hygiene-recall',
        }),
    },
    {
      icon: Calendar,
      color: 'text-[var(--color-brand)]',
      bg: 'bg-[var(--color-brand-wash)]',
      border: 'border-b border-[color:rgb(45_91_255_/_0.12)]',
      tag: 'OPPORTUNITY',
      tagColor: 'text-[var(--color-brand)]',
      headline: '$4,440 recoverable tomorrow 2–4 PM',
      body: 'Dr. Patel has a 2-hour gap. 3 accepted treatment plans match the slot. Personalized SMS drafts are ready to queue.',
      cta: 'Review outreach drafts',
      onCta: () => setPage('schedule'),
    },
  ]

  return (
    <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
      {/* Header */}
      <div className="px-4 py-3 hairline-b flex items-center gap-2.5 bg-[var(--color-canvas)]">
        <div className="w-7 h-7 rounded-[7px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
          <DentaMark variant="agent" size={13} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">Today's work queue</span>
          <p className="text-[13px] font-semibold text-[var(--color-ink)]">3 open items</p>
        </div>
        <span className="text-[10.5px] text-[var(--color-ink-tertiary)] flex-shrink-0">May 15, 2026 · Dentrix + QuickBooks + Gusto</span>
      </div>

      {/* Three situation cards */}
      <div className="grid grid-cols-3 divide-x divide-[var(--color-hairline)]">
        {items.map((item, i) => {
          const Icon = item.icon
          return (
            <div key={i} className={`p-4 ${item.bg} ${item.border}`}>
              <div className="flex items-center gap-1.5 mb-2">
                <Icon className={`w-3.5 h-3.5 ${item.color}`} strokeWidth={2.5} />
                <span className={`text-[10px] uppercase tracking-[0.09em] font-semibold ${item.tagColor}`}>{item.tag}</span>
              </div>
              <p className="text-[13.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1.5">{item.headline}</p>
              <p className="text-[12px] text-[var(--color-ink-muted)] leading-[1.55] mb-3">{item.body}</p>
              <button
                onClick={item.onCta}
                className="flex items-center gap-1 text-[12px] font-medium text-[var(--color-ink)] hover:opacity-60 transition-opacity"
              >
                {item.cta}
                <ArrowRight className="w-3 h-3" strokeWidth={2.5} />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PlainEnglishGuide() {
  const steps = [
    {
      icon: Database,
      label: '1. Denta watches the practice',
      body: 'The dashboard is the morning view: money, claims, providers, schedule, payroll, supplies, and reports from the connected systems.',
    },
    {
      icon: MessageSquare,
      label: '2. Ask Denta investigates',
      body: 'When you ask a question, the agent reads the relevant data and runs the matching dental workflow instead of giving a generic chat answer.',
    },
    {
      icon: ShieldCheck,
      label: '3. A person releases risky actions',
      body: 'Patient messages, flagged claims, payroll, orders, and CPA reports go to human review first. Nothing leaves the app until approved.',
    },
  ]

  return (
    <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
      <div className="px-4 py-3 hairline-b bg-[var(--color-canvas)] flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">
            How to read this demo
          </span>
          <p className="text-[13px] font-semibold text-[var(--color-ink)] mt-0.5">
            It is a working workflow console, not just charts plus a chatbot.
          </p>
        </div>
        <span className="text-[10.5px] text-[var(--color-ink-tertiary)] flex-shrink-0">
          Try: Ask Denta → draft claim fixes → approve one
        </span>
      </div>
      <div className="grid grid-cols-3 divide-x divide-[var(--color-hairline)]">
        {steps.map(step => {
          const Icon = step.icon
          return (
            <div key={step.label} className="p-4 flex items-start gap-3">
              <div className="w-7 h-7 rounded-[7px] bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-center justify-center flex-shrink-0">
                <Icon className="w-3.5 h-3.5 text-[var(--color-ink)]" strokeWidth={2.2} />
              </div>
              <div>
                <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug">
                  {step.label}
                </p>
                <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5] mt-1">
                  {step.body}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function DashboardOverview() {
  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
      {/* Page header */}
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
            Overview
          </h1>
          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-0.5">
            {practice.reportingDate} · data synced from Dentrix, QuickBooks, Gusto
          </p>
        </div>
      </div>

      <PlainEnglishGuide />

      {/* Row 0: Agent situation banner */}
      <TodaySituationBanner />

      {/* Row 1: Hero */}
      <KpiHero />

      {/* Row 2: Trend (wide) + Claims health */}
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <ProductionTrend />
        </div>
        <div className="col-span-1">
          <ClaimsHealth />
        </div>
      </div>

      {/* Row 3: Moneyball — full width */}
      <MoneyballRowWidget />

      {/* Row 4: Provider scorecards — full width */}
      <ProviderScorecardsDashboard />

      {/* Row 5: AR aging + Schedule */}
      <div className="grid grid-cols-2 gap-3">
        <ARAgingWidget />
        <ScheduleSnapshot />
      </div>
    </div>
  )
}
