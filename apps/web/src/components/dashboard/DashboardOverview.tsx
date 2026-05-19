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

import { useQuery } from '@tanstack/react-query'
import { KpiHero } from './KpiHero'
import { ProductionTrend } from './ProductionTrend'
import { ClaimsHealth } from './ClaimsHealth'
import { MoneyballRowWidget } from './MoneyballRow'
import { ProviderScorecardsDashboard } from './ProviderScorecardsDashboard'
import { ARAgingWidget } from './ARAgingWidget'
import { ScheduleSnapshot } from './ScheduleSnapshot'
import { DentaMark } from '../DentaMark'
import { AlertTriangle, DollarSign, Calendar, ArrowRight, Database, MessageSquare, ShieldCheck, Loader2 } from 'lucide-react'
import { useStore } from '@/lib/store'
import { useAskDenta } from '@/lib/useAskDenta'
import { api } from '@/lib/api/client'

function TodaySituationBanner() {
  const { setPage } = useStore()
  const { ask } = useAskDenta()

  const { data: briefing, isLoading } = useQuery({
    queryKey: ['briefing'],
    queryFn: () => api.get<{ items: Array<{ kind: string; headline: string; body: string; cta: string; workflow: string }> }>('/briefing'),
    refetchOnMount: false,
  })

  if (isLoading) {
    return (
      <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] h-[180px] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 text-[var(--color-brand)] animate-spin" />
        <p className="text-[12px] text-[var(--color-ink-muted)] font-medium">Ask Denta is auditing the practice for today's briefing...</p>
      </div>
    )
  }

  const items = briefing?.items || []

  const kindToStyle = (kind: string) => {
    switch (kind) {
      case 'REVENUE RISK':
        return { icon: DollarSign, color: 'text-[var(--color-negative)]', bg: 'bg-[#fff5f5]', border: 'border-[color:rgb(220_38_38_/_0.15)]', tagColor: 'text-[var(--color-negative)]' }
      case 'PERFORMANCE GAP':
        return { icon: AlertTriangle, color: 'text-[var(--color-warning)]', bg: 'bg-[var(--color-warning-wash)]', border: 'border-[color:rgb(182_118_29_/_0.15)]', tagColor: 'text-[var(--color-warning)]' }
      case 'OPPORTUNITY':
        return { icon: Calendar, color: 'text-[var(--color-brand)]', bg: 'bg-[var(--color-brand-wash)]', border: 'border-[color:rgb(45_91_255_/_0.12)]', tagColor: 'text-[var(--color-brand)]' }
      default:
        return { icon: ShieldCheck, color: 'text-[var(--color-ink)]', bg: 'bg-[var(--color-canvas)]', border: 'border-[var(--color-hairline)]', tagColor: 'text-[var(--color-ink-tertiary)]' }
    }
  }

  return (
    <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
      {/* Header */}
      <div className="px-4 py-3 hairline-b flex items-center gap-2.5 bg-[var(--color-canvas)]">
        <div className="w-7 h-7 rounded-[7px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
          <DentaMark variant="agent" size={13} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">Today's work queue</span>
          <p className="text-[13px] font-semibold text-[var(--color-ink)]">{items.length} open items found by agent</p>
        </div>
        <span className="hidden sm:inline text-[10.5px] text-[var(--color-ink-tertiary)] flex-shrink-0">Live Audit · Dentrix + QuickBooks + Gusto</span>
      </div>

      {/* Three situation cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--color-hairline)]">
        {items.map((item, i) => {
          const style = kindToStyle(item.kind)
          const Icon = style.icon
          return (
            <div key={i} className={`p-4 ${style.bg} border-b ${style.border}`}>
              <div className="flex items-center gap-1.5 mb-2">
                <Icon className={`w-3.5 h-3.5 ${style.color}`} strokeWidth={2.5} />
                <span className={`text-[10px] uppercase tracking-[0.09em] font-semibold ${style.tagColor}`}>{item.kind}</span>
              </div>
              <p className="text-[13.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1.5">{item.headline}</p>
              <p className="text-[12px] text-[var(--color-ink-muted)] leading-[1.55] mb-3">{item.body}</p>
              <button
                onClick={() => {
                  if (item.workflow === 'claims') setPage('claims')
                  else if (item.workflow === 'schedule') setPage('schedule')
                  else ask(item.headline, { workflow: item.workflow as any })
                }}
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
      label: '1. All your data, one place',
      body: 'Production, collections, claims, schedule, payroll, and supplies — pulled automatically from your connected systems every hour.',
    },
    {
      icon: MessageSquare,
      label: '2. Ask anything',
      body: 'Type a question in the copilot panel. Denta pulls the real numbers and gives you a specific answer — not a generic chatbot response.',
    },
    {
      icon: ShieldCheck,
      label: '3. You approve every action',
      body: 'Claim appeals, patient outreach, payroll, and reports are staged for your review. Nothing is sent until you approve it.',
    },
  ]

  return (
    <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
      <div className="px-4 py-3 hairline-b bg-[var(--color-canvas)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
        <div>
          <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">
            How it works
          </span>
          <p className="text-[13px] font-semibold text-[var(--color-ink)] mt-0.5">
            Your practice command center — powered by real data, not guesswork.
          </p>
        </div>
        <span className="text-[10.5px] text-[var(--color-ink-tertiary)] sm:flex-shrink-0">
          Try: "What should I focus on today?"
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-hairline)]">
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
                <p className="text-[11.5px] text-[var(--color-ink-muted)] mt-1">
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

function timeGreeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function DashboardOverview() {
  const { data: practice } = useQuery({
    queryKey: ['practice'],
    queryFn: () => api.get<{ name: string; reportingDate: string; ops?: string }>('/practice'),
  })

  const userName = practice?.ops || 'Dr. Chen'
  const todayStr = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

  return (
    <div className="max-w-[1200px] mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-3">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-2">
        <div>
          <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
            {timeGreeting()}, {userName}
          </h1>
          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-0.5">
            {todayStr} · data synced from Open Dental, QuickBooks, Gusto
          </p>
        </div>
      </div>

      <PlainEnglishGuide />

      {/* Row 0: Agent situation banner */}
      <TodaySituationBanner />

      {/* Row 1: Hero */}
      <KpiHero />

      {/* Row 2: Trend (wide) + Claims health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2">
          <ProductionTrend />
        </div>
        <div className="lg:col-span-1">
          <ClaimsHealth />
        </div>
      </div>

      {/* Row 3: Moneyball — full width */}
      <MoneyballRowWidget />

      {/* Row 4: Provider scorecards — full width */}
      <ProviderScorecardsDashboard />

      {/* Row 5: AR aging + Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <ARAgingWidget />
        <ScheduleSnapshot />
      </div>
    </div>
  )
}
