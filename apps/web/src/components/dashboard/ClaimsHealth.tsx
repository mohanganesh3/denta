/**
 * ClaimsHealth.tsx — the insurance claim automation feature.
 *
 * This is the centerpiece of Jack's active build — "automatically posting
 * insurance claims". We show: straight-through posting rate, three queues
 * (posted / needs review / flagged), and a "Go to Claims" link.
 */

import { useQuery } from '@tanstack/react-query'
import { useStore } from '@/lib/store'
import { useAskDenta } from '@/lib/useAskDenta'
import { ArrowRight, CheckCircle2, Eye, AlertOctagon, Zap, Loader2 } from 'lucide-react'
import { api } from '@/lib/api/client'

export function ClaimsHealth() {
  const { setPage } = useStore()
  const { ask } = useAskDenta()

  const { data: pipeline, isLoading } = useQuery({
    queryKey: ['claims-pipeline'],
    queryFn: () => api.get<any>('/claims/pipeline'),
  })

  if (isLoading || !pipeline) {
    return (
      <div className="h-[240px] rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)] flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 text-[var(--color-brand)] animate-spin" />
        <span className="text-[11px] text-[var(--color-ink-tertiary)]">Syncing claims pipeline...</span>
      </div>
    )
  }

  const autoRate = pipeline.autoPostRate
  const strokeDasharray = 2 * Math.PI * 26 // circumference
  const strokeOffset = strokeDasharray * (1 - autoRate / 100)

  return (
    <div
      className="p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-[5px] bg-[var(--color-brand-wash)] flex items-center justify-center">
            <Zap className="w-3.5 h-3.5 text-[var(--color-brand)]" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">
              Claims automation
            </h2>
            <p className="text-[11px] text-[var(--color-ink-tertiary)]">
              Auto-posting to Dentrix · MTD
            </p>
          </div>
        </div>
        <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-brand-wash)] text-[var(--color-brand)] font-medium">
          Live
        </span>
      </div>

      {/* Auto-post ring + main stat */}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative flex-shrink-0" style={{ width: 68, height: 68 }}>
          <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
            <circle cx="34" cy="34" r="26" fill="none" stroke="var(--color-hairline)" strokeWidth="5" />
            <circle
              cx="34"
              cy="34"
              r="26"
              fill="none"
              stroke="var(--color-ink)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={strokeDasharray}
              strokeDashoffset={strokeOffset}
              transform="rotate(-90 34 34)"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display font-semibold text-[15px] tabular text-[var(--color-ink)] leading-none">
              {autoRate.toFixed(0)}%
            </span>
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-display font-semibold text-[22px] text-[var(--color-ink)] tabular leading-tight">
            {pipeline.autoPosted}
            <span className="text-[var(--color-ink-tertiary)]"> / {pipeline.submittedMTD}</span>
          </div>
          <p className="text-[11.5px] text-[var(--color-ink-muted)] mt-0.5 leading-snug">
            clean claims straight-through posted
          </p>
        </div>
      </div>

      {/* Queues */}
      <div className="grid grid-cols-3 gap-2">
        <QueueCell
          icon={<CheckCircle2 className="w-3 h-3" strokeWidth={2} />}
          label="Auto-posted"
          count={pipeline.autoPosted}
          color="var(--color-positive)"
          target="auto-posted claims"
          onActivate={() =>
            ask('Show me the auto-posted claims breakdown by carrier.', { workflow: 'claims-posted' })
          }
        />
        <QueueCell
          icon={<Eye className="w-3 h-3" strokeWidth={2} />}
          label="Needs review"
          count={pipeline.needsReview}
          color="var(--color-warning)"
          target="needs-review claims"
          onActivate={() =>
            ask('Walk me through the claims that need review and what action each one needs.', { workflow: 'claims-review' })
          }
        />
        <QueueCell
          icon={<AlertOctagon className="w-3 h-3" strokeWidth={2} />}
          label="Flagged"
          count={pipeline.flagged}
          color="var(--color-negative)"
          target="flagged claims"
          onActivate={() =>
            ask('What\u2019s in the flagged claims queue and how do I unblock it?', { workflow: 'claims' })
          }
        />
      </div>

      <button
        onClick={() => setPage('claims')}
        className="mt-3 w-full flex items-center justify-center gap-1 py-1.5 text-[12px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-[5px] hover:bg-[var(--color-canvas)] transition-colors"
      >
        Open claims workspace
        <ArrowRight className="w-3 h-3" strokeWidth={2} />
      </button>
    </div>
  )
}

function QueueCell({ icon, label, count, color, onActivate, target }: {
  icon: React.ReactNode
  label: string
  count: number
  color: string
  onActivate: () => void
  target: string
}) {
  return (
    <button
      type="button"
      onClick={onActivate}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onActivate()
        }
      }}
      aria-label={`Open ${target} — ${count} ${label.toLowerCase()}`}
      className="text-left p-2 rounded-[6px] bg-[var(--color-canvas)] border border-[var(--color-hairline)] hover:border-[var(--color-ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ink)] focus-visible:ring-offset-1 transition-colors w-full"
    >
      <span className="flex items-center gap-1" style={{ color }}>
        {icon}
        <span className="text-[10px] uppercase tracking-[0.05em] font-medium">
          {label}
        </span>
      </span>
      <span className="block font-display font-semibold text-[18px] text-[var(--color-ink)] tabular mt-1 leading-none">
        {count}
      </span>
    </button>
  )
}
