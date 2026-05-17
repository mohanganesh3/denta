/**
 * ScheduleSnapshot.tsx — today + tomorrow schedule snapshot.
 */

import { useQuery } from '@tanstack/react-query'
import { useAskDenta } from '@/lib/useAskDenta'
import { useStore } from '@/lib/store'
import { DentaMark } from '../DentaMark'
import { api } from '@/lib/api/client'
import { ArrowRight, Loader2 } from 'lucide-react'

function ProgressBar({ completed, total }: { completed: number; total: number }) {
  const pct = total > 0 ? (completed / total) * 100 : 0
  return (
    <div className="h-[5px] rounded-full bg-[var(--color-hairline)] overflow-hidden">
      <div
        className="h-full bg-[var(--color-ink)] rounded-full"
        style={{ width: pct + '%' }}
      />
    </div>
  )
}

export function ScheduleSnapshot() {
  const { ask } = useAskDenta()
  const { setPage } = useStore()

  const { data: today, isLoading: loadingToday } = useQuery({
    queryKey: ['schedule-today'],
    queryFn: () => api.get<any>('/schedule/today'),
  })

  const { data: tomorrow, isLoading: loadingTomorrow } = useQuery({
    queryKey: ['schedule-tomorrow'],
    queryFn: () => api.get<any>('/schedule/tomorrow'),
  })

  const { data: gaps, isLoading: loadingGaps } = useQuery({
    queryKey: ['schedule-gaps'],
    queryFn: () => api.get<any[]>('/schedule/gaps'),
  })

  const { data: unscheduled, isLoading: loadingUnscheduled } = useQuery({
    queryKey: ['unscheduled-plans'],
    queryFn: () => api.get<any[]>('/schedule/unscheduled-plans'),
  })

  const isLoading = loadingToday || loadingTomorrow || loadingGaps || loadingUnscheduled

  if (isLoading || !today || !tomorrow || !gaps || !unscheduled) {
    return (
      <div className="h-[300px] rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)] flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 text-[var(--color-ink-tertiary)] animate-spin" />
        <span className="text-[11px] text-[var(--color-ink-tertiary)]">Reading today's schedule...</span>
      </div>
    )
  }

  const gap = gaps[0]

  const onAsk = () => {
    ask('Any schedule gaps I should fill tomorrow, and which unscheduled treatment plans match?', {
      workflow: 'schedule',
    })
  }

  return (
    <div
      className="p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className="flex items-baseline justify-between mb-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">
            Schedule
          </h2>
          <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
            Today and tomorrow · from Dentrix
          </p>
        </div>
        <button
          onClick={onAsk}
          className="flex items-center gap-1 text-[11.5px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] px-2 py-1 rounded-[5px] hover:bg-[var(--color-canvas)]"
        >
          <DentaMark variant="agent" size={11} />
          Ask
        </button>
      </div>

      {/* Today */}
      <div className="mb-3">
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-[11px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)]">
            Today
          </span>
          <span className="text-[11.5px] text-[var(--color-ink-muted)] tabular">
            {today.completed} of {today.totalAppointments} completed
          </span>
        </div>
        <ProgressBar completed={today.completed} total={today.totalAppointments} />
        <div className="flex items-center gap-4 mt-2 text-[11.5px] text-[var(--color-ink-muted)] tabular">
          <span>
            <span className="text-[var(--color-positive)] font-medium">{today.fillRate}%</span>{' '}
            fill rate
          </span>
          <span>·</span>
          <span>{today.upcoming} upcoming</span>
          <span>·</span>
          <span>{today.cancellations} cancellations</span>
        </div>
      </div>

      {/* Tomorrow */}
      <div className="mt-3 pt-3 hairline-t">
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-[11px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)]">
            Tomorrow
          </span>
          <span className="text-[11.5px] text-[var(--color-ink-muted)] tabular">
            {tomorrow.totalAppointments} booked · {tomorrow.openSlots} open
          </span>
        </div>
        <ProgressBar completed={tomorrow.totalAppointments} total={tomorrow.totalAppointments + tomorrow.openSlots} />
        <div className="mt-2 text-[11.5px] text-[var(--color-ink-muted)]">
          <span className="text-[var(--color-ink)] font-medium">{tomorrow.fillRate}%</span>{' '}
          fill rate · target 85%+
        </div>
      </div>

      {/* Gap callout */}
      {gap && (
        <div className="mt-3 p-2.5 rounded-[6px] bg-[var(--color-warning-wash)] border border-[color:rgb(182_118_29_/_0.18)]">
          <p className="text-[11px] uppercase tracking-[0.06em] font-medium text-[var(--color-warning)]">
            Largest gap
          </p>
          <p className="text-[12.5px] text-[var(--color-ink)] mt-0.5 leading-snug">
            Tomorrow {gap.startTime}–{gap.endTime} · {gap.chairMinutes} min · restorative chair
          </p>
          <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 leading-snug">
            {unscheduled.length} unscheduled treatment plans on the waitlist. Matching...
          </p>
        </div>
      )}

      {/* Navigate link */}
      <button
        onClick={() => setPage('schedule')}
        className="mt-3 w-full flex items-center justify-center gap-1.5 h-7 rounded-[6px] border border-[var(--color-hairline)] text-[11.5px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-ink)] transition-colors"
      >
        View schedule
        <ArrowRight className="w-3 h-3" strokeWidth={2} />
      </button>
    </div>
  )
}
