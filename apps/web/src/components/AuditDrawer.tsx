import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X, Shield, Activity, Cpu, Globe } from 'lucide-react'
import { api } from '@/lib/api/client'

interface AuditLog {
  id: string
  ts: string
  actor: string
  action: string
  targetKind: string
  targetId: string
  before: any
  after: any
  simulated: boolean
}

export function AuditDrawer() {
  const [open, setOpen] = useState(false)
  const { data: logs } = useQuery({
    queryKey: ['audit-log'],
    queryFn: () => api.get<AuditLog[]>('/audit-log'),
    enabled: open,
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        setOpen(o => !o)
      }
      if (e.key === 'Escape' && open) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/20 backdrop-blur-sm transition-opacity"
        onClick={() => setOpen(false)}
      />

      {/* Drawer */}
      <div className="relative w-[500px] h-full bg-[var(--color-surface)] border-l border-[var(--color-hairline)] shadow-2xl flex flex-col">
        <div className="px-5 py-4 hairline-b flex items-center justify-between bg-[var(--color-canvas)]">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[var(--color-brand)]" />
            <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">System Audit Log</h2>
          </div>
          <button onClick={() => setOpen(false)} className="p-1 hover:bg-[var(--color-hairline)] rounded-md transition-colors">
            <X className="w-4 h-4 text-[var(--color-ink-tertiary)]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="p-3 bg-[var(--color-brand-wash)] rounded-lg border border-[color:rgb(45_91_255_/_0.1)] mb-6">
            <p className="text-[12px] text-[var(--color-brand)] font-medium leading-relaxed">
              This log tracks all autonomous agent actions, tool executions, and simulated PMS writes.
              Grounding is enforced via the Hono API and node:sqlite.
            </p>
          </div>

          {logs?.map((log) => (
            <div key={log.id} className="relative pl-6 pb-6 border-l border-[var(--color-hairline)] last:pb-0">
              <div className="absolute left-[-5px] top-1 w-2.5 h-2.5 rounded-full bg-[var(--color-hairline)] border-2 border-[var(--color-surface)]" />

              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  {log.actor === 'agent' ? <Cpu className="w-3 h-3 text-purple-500" /> : <Globe className="w-3 h-3 text-blue-500" />}
                  <span className="text-[11px] font-bold text-[var(--color-ink)] uppercase tracking-wider">{log.action}</span>
                </div>
                <span className="text-[10px] text-[var(--color-ink-tertiary)] font-mono">
                  {new Date(log.ts).toLocaleTimeString()}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-[var(--color-canvas)] border border-[var(--color-hairline)] text-[11.5px] font-mono text-[var(--color-ink-muted)] break-all whitespace-pre-wrap">
                <div className="mb-2 text-[10px] text-[var(--color-ink-tertiary)] font-sans uppercase font-bold tracking-tight">
                  {log.targetKind} : {log.targetId}
                </div>
                {JSON.stringify(log.after, null, 2)}
              </div>

              {log.simulated && (
                <div className="mt-2 flex items-center gap-1.5">
                  <Activity className="w-3 h-3 text-[var(--color-warning)]" />
                  <span className="text-[10px] text-[var(--color-warning)] font-semibold uppercase tracking-tight">Simulated Write</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
