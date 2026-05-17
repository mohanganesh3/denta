/**
 * ProviderScorecardsDashboard.tsx — per-provider mini cards.
 * Matches the "Net Production / Exam" leaderboard vibe from trydenta.com.
 * Clicking any card opens Ask Denta with a provider-specific question.
 */

import { useQuery } from '@tanstack/react-query'
import { useAskDenta } from '@/lib/useAskDenta'
import { cx } from '@/lib/util'
import { DentaMark } from '../DentaMark'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'
import { Loader2 } from 'lucide-react'

function Initials({ name, color }: { name: string; color: string }) {
  const initials = name
    .replace(/^Dr\.?\s+/, '')
    .split(' ')
    .map(p => p[0])
    .slice(0, 2)
    .join('')
  return (
    <div
      className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold text-white"
      style={{ background: color }}
    >
      {initials}
    </div>
  )
}

export function ProviderScorecardsDashboard() {
  const { ask } = useAskDenta()

  const { data: providers, isLoading } = useQuery({
    queryKey: ['providers'],
    queryFn: () => api.get<any[]>('/providers'),
  })

  // Stable, intentional color per provider
  const colors: Record<string, string> = {
    'dr-chen':    '#1E3A8A',
    'dr-patel':   '#7C3AED',
    'hyg-kim':    '#0E8A5F',
    'hyg-torres': '#B6761D',
  }

  const onAsk = (providerName: string) => {
    ask(`How is ${providerName} performing this month versus peers and what does the data suggest?`, {
      workflow: 'providers',
      title: `${providerName} scorecard`,
    })
  }

  if (isLoading || !providers) {
    return (
      <div className="h-[180px] rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)] flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 text-[var(--color-ink-tertiary)] animate-spin" />
        <span className="text-[11px] text-[var(--color-ink-tertiary)]">Analyzing provider performance...</span>
      </div>
    )
  }

  // Sort: doctors first by NPE desc, then hygienists by NPE desc
  const docs = providers.filter(p => p.role === 'Doctor').sort((a, b) => b.productionPerExam - a.productionPerExam)
  const hyg = providers.filter(p => p.role === 'Hygienist').sort((a, b) => b.productionPerExam - a.productionPerExam)
  const sorted = [...docs, ...hyg]

  return (
    <div
      className="p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className="flex items-baseline justify-between mb-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">
            Provider scorecards
          </h2>
          <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
            Net Production per Exam · Dentrix × QuickBooks
          </p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2.5">
        {sorted.map(p => {
          const isUnder = p.productionPerExam < 450 && p.role === 'Doctor'
          return (
            <button
              key={p.id}
              onClick={() => onAsk(p.name)}
              className={cx(
                'group text-left p-3 rounded-[8px] border bg-[var(--color-canvas)] transition-colors',
                isUnder
                  ? 'border-[color:rgb(180_50_26_/_0.22)] hover:border-[var(--color-negative)]'
                  : 'border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)]'
              )}
            >
              <div className="flex items-center gap-2 mb-2">
                <Initials name={p.name} color={colors[p.id] || '#666'} />
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[var(--color-ink)] truncate">
                    {p.name.replace('Dr. ', '')}
                  </div>
                  <div className="text-[10.5px] text-[var(--color-ink-tertiary)] uppercase tracking-[0.05em]">
                    {p.role}
                  </div>
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <div>
                  <div className={cx(
                    'font-display font-semibold text-[18px] tabular leading-none',
                    isUnder ? 'text-[var(--color-negative)]' : 'text-[var(--color-ink)]'
                  )}>
                    {formatCurrency(p.productionPerExam)}
                  </div>
                  <div className="text-[10px] text-[var(--color-ink-tertiary)] mt-0.5">
                    per exam
                  </div>
                </div>
                <DentaMark
                  variant="agent"
                  size={11}
                  className="text-[var(--color-ink-tertiary)] opacity-0 group-hover:opacity-100 transition-opacity"
                />
              </div>
              <div className="flex items-center justify-between mt-2 text-[10.5px] text-[var(--color-ink-muted)] tabular">
                <span>{p.examsMTD} exams</span>
                <span>·</span>
                <span>{formatCurrency(p.netProductionMTD)}</span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
