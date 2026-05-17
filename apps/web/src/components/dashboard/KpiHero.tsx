/**
 * KpiHero.tsx — three big KPI cards that echo trydenta.com's own homepage.
 * Production $142k · Collections $138k · New Patients 45.
 * Clickable: opens Ask Denta with a relevant question.
 */

import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ArrowDownRight, Loader2 } from 'lucide-react'
import { useAskDenta } from '@/lib/useAskDenta'
import { cx } from '@/lib/util'
import { DentaMark } from '../DentaMark'
import { Tooltip } from '../primitives'
import { api } from '@/lib/api/client'

const KPI_TOOLTIPS: Record<string, string> = {
  'Gross Production': 'Total value of dental services provided this month, before insurance adjustments or write-offs. This is your top-line revenue.',
  'Collections': 'Cash actually received from patients and insurance companies. Collections trails production by 30-60 days due to insurance processing.',
  'New Patients': 'First-time patients seen this month. Each new patient is worth ~$2,000/year in lifetime value.',
}

interface HeroCardData {
  id: string
  label: string
  value: string
  delta: { value: string; direction: 'up' | 'down' | 'flat' }
  vs: string
  askText: string
  workflow: 'production' | 'collections' | 'new-patients'
  source: string
}

function HeroCard({ data, loading }: { data?: HeroCardData; loading?: boolean }) {
  const { ask } = useAskDenta()

  if (loading || !data) {
    return (
      <div className="h-[135px] rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)] flex items-center justify-center">
        <Loader2 className="w-5 h-5 text-[var(--color-ink-tertiary)] animate-spin" />
      </div>
    )
  }

  const dirColor =
    data.delta.direction === 'up'
      ? 'text-[var(--color-positive)]'
      : data.delta.direction === 'down'
        ? 'text-[var(--color-negative)]'
        : 'text-[var(--color-ink-muted)]'

  const onAsk = () => {
    ask(data.askText, { workflow: data.workflow })
  }

  return (
    <div
      className="group relative p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)] transition-colors"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <span className="text-[11.5px] uppercase tracking-[0.08em] text-[var(--color-ink-tertiary)] font-medium leading-[1.2] max-w-[112px]">
          {KPI_TOOLTIPS[data.label] ? (
            <Tooltip content={KPI_TOOLTIPS[data.label]} side="bottom">{data.label}</Tooltip>
          ) : data.label}
        </span>
        <span className="text-[10.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em] whitespace-nowrap flex-shrink-0">
          {data.source}
        </span>
      </div>

      <div className="font-display font-semibold text-[34px] text-[var(--color-ink)] tabular leading-[1.05] tracking-[-0.02em]">
        {data.value}
      </div>

      <div className="flex items-center justify-between mt-2">
        <div className={cx('flex items-center gap-1 text-[12px] tabular', dirColor)}>
          {data.delta.direction === 'up' && <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />}
          {data.delta.direction === 'down' && <ArrowDownRight className="w-3.5 h-3.5" strokeWidth={2} />}
          <span className="font-medium">{data.delta.value}</span>
          <span className="text-[var(--color-ink-tertiary)] ml-1">{data.vs}</span>
        </div>
        <button
          onClick={onAsk}
          className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] px-1.5 py-1 rounded-[4px] hover:bg-[var(--color-canvas)]"
          aria-label={`Ask Denta about ${data.label}`}
        >
          <DentaMark variant="agent" size={11} />
          Ask
        </button>
      </div>
    </div>
  )
}

export function KpiHero() {
  const { data: kpis, isLoading } = useQuery({
    queryKey: ['kpis-hero'],
    queryFn: () => api.get<any[]>('/kpis'),
  })

  const findKpi = (id: string) => kpis?.find(k => k.id === id)

  const production = findKpi('gross-production')
  const collections = findKpi('collections')
  const newPatients = findKpi('new-patients')

  const cards: HeroCardData[] = [
    {
      id: 'production',
      label: 'Gross Production',
      value: production?.value || '—',
      delta: { value: production?.delta?.value || '—', direction: production?.delta?.direction || 'flat' },
      vs: 'toward ' + (production?.goal || 'goal'),
      askText: 'How are we tracking against our production goal this month?',
      workflow: 'production',
      source: production?.source || 'Dentrix',
    },
    {
      id: 'collections',
      label: 'Collections',
      value: collections?.value || '—',
      delta: { value: collections?.delta?.value || '—', direction: collections?.delta?.direction || 'flat' },
      vs: 'vs Apr MTD',
      askText: 'How is our collections performance trending?',
      workflow: 'collections',
      source: collections?.source || 'QuickBooks',
    },
    {
      id: 'new-patients',
      label: 'New Patients',
      value: newPatients?.value || '—',
      delta: { value: newPatients?.delta?.value || '—', direction: newPatients?.delta?.direction || 'flat' },
      vs: 'vs Apr MTD',
      askText: 'What is driving our new patient growth this month?',
      workflow: 'new-patients',
      source: newPatients?.source || 'Dentrix',
    },
  ]

  return (
    <div className="grid grid-cols-3 gap-3">
      {cards.map(c => (
        <HeroCard key={c.id} data={c} loading={isLoading} />
      ))}
    </div>
  )
}
