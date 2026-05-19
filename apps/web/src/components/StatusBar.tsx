/**
 * StatusBar.tsx — bottom status bar showing real integration connection health.
 */

import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { cx } from '@/lib/util'

interface IntegrationHealth {
  clinical: { status: string; label: string; patients?: number }
  accounting: { status: string; label: string }
  payroll: { status: string; label: string }
  agent: { status: string; model: string; mode: string }
}

function Dot({ ok }: { ok: boolean }) {
  return (
    <span
      className={cx('inline-block w-1.5 h-1.5 rounded-full flex-shrink-0', ok ? 'bg-emerald-500' : 'bg-gray-400')}
      aria-hidden="true"
    />
  )
}

export function StatusBar() {
  const { data } = useQuery({
    queryKey: ['integrations-health'],
    queryFn: () => api.get<IntegrationHealth>('/health/integrations'),
    refetchInterval: 60_000,
  })

  if (!data) return null

  const clinicalOk = data.clinical.status === 'connected'
  const accountingOk = data.accounting.status === 'connected'
  const payrollOk = data.payroll.status === 'connected'
  const agentLabel = data.agent.mode === 'live' ? `Agent: ${data.agent.model}` : 'Agent: Local mode'

  return (
    <footer className="flex items-center gap-4 px-4 h-7 bg-[var(--color-surface)] hairline-t text-[10.5px] text-[var(--color-ink-tertiary)] flex-shrink-0 select-none">
      <span className="flex items-center gap-1.5">
        <Dot ok={clinicalOk} />
        Clinical: {clinicalOk ? 'Connected' : 'Disconnected'}
        {clinicalOk && data.clinical.patients ? ` (${data.clinical.patients.toLocaleString()} patients)` : ''}
      </span>
      <span className="flex items-center gap-1.5">
        <Dot ok={accountingOk} />
        Accounting: {accountingOk ? 'Connected' : 'Disconnected'}
      </span>
      <span className="flex items-center gap-1.5">
        <Dot ok={payrollOk} />
        Payroll: {payrollOk ? 'Connected' : 'Disconnected'}
      </span>
      <span className="hidden sm:flex items-center gap-1.5">
        <Dot ok />
        {agentLabel}
      </span>
    </footer>
  )
}
