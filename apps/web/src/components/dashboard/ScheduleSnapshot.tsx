/**
 * ScheduleSnapshot.tsx — today + tomorrow schedule snapshot.
 */

import { todaySchedule, tomorrowSchedule, scheduleGaps, treatmentPlans } from '@/data/practice'
import { useAskDenta } from '@/lib/useAskDenta'
import { DentaMark } from '../DentaMark'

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
  const gap = scheduleGaps[0]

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
            {todaySchedule.completed} of {todaySchedule.totalAppointments} completed
          </span>
        </div>
        <ProgressBar completed={todaySchedule.completed} total={todaySchedule.totalAppointments} />
        <div className="flex items-center gap-4 mt-2 text-[11.5px] text-[var(--color-ink-muted)] tabular">
          <span>
            <span className="text-[var(--color-positive)] font-medium">{todaySchedule.fillRate}%</span>{' '}
            fill rate
          </span>
          <span>·</span>
          <span>{todaySchedule.upcoming} upcoming</span>
          <span>·</span>
          <span>{todaySchedule.cancellations} cancellations</span>
        </div>
      </div>

      {/* Tomorrow */}
      <div className="mt-3 pt-3 hairline-t">
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-[11px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)]">
            Tomorrow
          </span>
          <span className="text-[11.5px] text-[var(--color-ink-muted)] tabular">
            {tomorrowSchedule.totalAppointments} booked · {tomorrowSchedule.openSlots} open
          </span>
        </div>
        <ProgressBar completed={tomorrowSchedule.totalAppointments} total={tomorrowSchedule.totalAppointments + tomorrowSchedule.openSlots} />
        <div className="mt-2 text-[11.5px] text-[var(--color-ink-muted)]">
          <span className="text-[var(--color-ink)] font-medium">{tomorrowSchedule.fillRate}%</span>{' '}
          fill rate · target 85%+
        </div>
      </div>

      {/* Gap callout */}
      <div className="mt-3 p-2.5 rounded-[6px] bg-[var(--color-warning-wash)] border border-[color:rgb(182_118_29_/_0.18)]">
        <p className="text-[11px] uppercase tracking-[0.06em] font-medium text-[var(--color-warning)]">
          Largest gap
        </p>
        <p className="text-[12.5px] text-[var(--color-ink)] mt-0.5 leading-snug">
          Tomorrow {gap.startTime}–{gap.endTime} · Dr. Patel · {gap.chairMinutes} min · restorative
        </p>
        <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 leading-snug">
          {treatmentPlans.length} unscheduled treatment plans on the waitlist. Three fit this slot.
        </p>
      </div>
    </div>
  )
}
