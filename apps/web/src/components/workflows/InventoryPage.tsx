/**
 * InventoryPage.tsx — par-level inventory management.
 *
 * The agent reads tomorrow's schedule, calculates expected procedure
 * consumption (e.g. 3 D2750 crowns = 9 anesthetic carpules + 3 VPS
 * impression cartridges), and compares against on-hand stock. Anything
 * projected below par triggers a reorder draft — staged, not sent.
 *
 * Expiry management is the second half: when a SKU is overstocked
 * relative to projected consumption before its expiration date, the
 * agent suggests rotating it (procedures, return, donate).
 *
 * Critical detail: nothing orders without a click. Vendors are real
 * dental supply companies (Henry Schein, Patterson) and prices are in
 * realistic ranges so the demo is recognizable to a practice owner.
 */

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Boxes,
  AlertTriangle,
  CalendarClock,
  ShoppingCart,
  Check,
  Lock,
} from 'lucide-react'
import { Card, SourceBadge, Button, Skeleton, SkeletonCard, SkeletonTable } from '../primitives'
import { cx } from '@/lib/util'
import { useStore } from '@/lib/store'
import { formatCurrency } from '@/lib/format'
import { DentaMark } from '../DentaMark'
import { useAskDenta } from '@/lib/useAskDenta'
import { api } from '@/lib/api/client'

interface InventoryItem {
  id: string
  sku: string
  name: string
  category: string
  vendor: string
  unit: string
  onHand: number
  par: number
  reorderPoint: number
  unitCost: number
  expectedConsumption7d: number
  daysToExpire?: number
  lotNumber?: string
}

interface ReorderSuggestion {
  itemId: string
  reason: 'below-par' | 'expiring'
  suggestedQty: number
  suggestedCost: number
  details: string
}

interface ProcedureConsumption {
  cdtCode: string
  count: number
  consumes: Array<{ itemSku: string; perCase: number }>
}

export function InventoryPage() {
  const { addApproval, sessionId } = useStore()
  const { ask } = useAskDenta()

  const { data: invData, isLoading } = useQuery({
    queryKey: ['inventory'],
    queryFn: () => api.get<{ items: InventoryItem[]; suggestions: ReorderSuggestion[] }>('/inventory'),
  })

  const { data: tomorrowProcedureConsumption = [], isLoading: consumptionLoading } = useQuery({
    queryKey: ['inventory-tomorrow-consumption'],
    queryFn: () => api.get<ProcedureConsumption[]>('/inventory/tomorrow-consumption'),
  })

  const inventoryItems: InventoryItem[] = invData?.items ?? []
  const suggestions: ReorderSuggestion[] = invData?.suggestions ?? []

  const reorderTotal = suggestions
    .filter(s => s.reason === 'below-par')
    .reduce((sum, s) => sum + s.suggestedCost, 0)

  const [orderState, setOrderState] = useState<Record<string, 'pending' | 'queued'>>({})
  const [rotationState, setRotationState] = useState<Record<string, 'scheduled' | 'return'>>({})

  // Derive consumption forecast lookup: SKU -> total tomorrow units
  const consumption = useMemo(() => {
    const map: Record<string, number> = {}
    for (const p of tomorrowProcedureConsumption) {
      for (const c of p.consumes) {
        map[c.itemSku] = (map[c.itemSku] || 0) + c.perCase * p.count
      }
    }
    return map
  }, [tomorrowProcedureConsumption])

  if (isLoading || consumptionLoading) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
        <div className="flex items-baseline justify-between mb-2">
          <div className="space-y-1.5">
            <Skeleton width={110} height={22} />
            <Skeleton width={260} height={12} />
          </div>
          <div className="flex gap-2">
            <Skeleton width={80} height={28} rounded="md" />
            <Skeleton width={60} height={20} rounded="md" />
          </div>
        </div>
        <SkeletonCard lines={2} />
        <div className="grid grid-cols-4 gap-3">
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
        </div>
        <SkeletonTable rows={5} />
      </div>
    )
  }

  const onApproveOrder = async (itemId: string) => {
    const item = inventoryItems.find(i => i.id === itemId)
    const sug = suggestions.find(s => s.itemId === itemId)
    if (!item || !sug) return
    setOrderState(s => ({ ...s, [itemId]: 'queued' }))
    try {
      const approval = await api.post<any>(`/inventory/${encodeURIComponent(itemId)}/draft-po`, {
        sessionId: sessionId ?? undefined,
      })
      addApproval(approval)
    } catch {
      setOrderState(s => ({ ...s, [itemId]: 'pending' }))
    }
  }

  const onApproveAll = async () => {
    const pending = suggestions.filter(s => s.reason === 'below-par' && orderState[s.itemId] !== 'queued')
    if (pending.length === 0) return
    setOrderState(s => {
      const next = { ...s }
      for (const sug of pending) next[sug.itemId] = 'queued'
      return next
    })
    await Promise.all(pending.map(async sug => {
      try {
        const approval = await api.post<any>(`/inventory/${encodeURIComponent(sug.itemId)}/draft-po`, {
          sessionId: sessionId ?? undefined,
        })
        addApproval(approval)
      } catch {
        setOrderState(s => ({ ...s, [sug.itemId]: 'pending' }))
      }
    }))
  }



  const reorderItems = inventoryItems.filter(i =>
    suggestions.find(s => s.itemId === i.id && s.reason === 'below-par')
  )
  const expiringItems = inventoryItems.filter(i =>
    suggestions.find(s => s.itemId === i.id && s.reason === 'expiring')
  )

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
      {/* Header */}
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
              Inventory
            </h1>
            <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-brand-wash)] text-[var(--color-brand)] font-medium">
              Inventory control · Active
            </span>
          </div>
          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-0.5">
            Schedule-driven consumption forecast · par-level monitoring · rotation alerts
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="default"
            onClick={() =>
              ask('Review inventory risk and purchase-order actions for tomorrow.', {
                workflow: 'inventory',
              })
            }
          >
            <DentaMark variant="agent" size={11} />
            Ask Denta
          </Button>
          <SourceBadge source="Dentrix" />
        </div>
      </div>

      {/* Inventory run summary */}
      <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
        <div className="px-4 py-3 hairline-b flex items-center gap-2.5 bg-[var(--color-canvas)]">
          <div className="w-7 h-7 rounded-[7px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
            <DentaMark variant="agent" size={13} className="text-white" />
          </div>
          <div className="flex-1">
            <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">Reorder run · Inventory</span>
            <p className="text-[13px] font-semibold text-[var(--color-ink)]">Projected supply needs from tomorrow's schedule</p>
          </div>
          <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-positive-wash)] text-[var(--color-positive)] font-medium">Ready for review</span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[var(--color-hairline)]">
          {[
            {
              color: 'text-[var(--color-brand)]',
              step: '① Reads tomorrow',
              title: 'Checks Dentrix for tomorrow\'s procedure mix',
              desc: 'Tomorrow: 3 D2750 crowns, 2 D2391 composites, 2 extractions, 1 molar endo, 8 cleanings. Each procedure type consumes specific supplies at known rates.',
            },
            {
              color: 'text-[var(--color-warning)]',
              step: '② Forecasts & flags',
              title: 'Calculates what you\'ll burn through this week',
              desc: 'The 3 crowns alone need 9 Septocaine carpules + 3 VPS cartridges. Current stock: 24 carpules, 8 cartridges. After 7 days at this rate: below PAR on carpules and cartridges.',
            },
            {
              color: 'text-[var(--color-positive)]',
              step: '③ Stages orders',
              title: 'Drafts purchase orders — staged, not sent',
              desc: 'Reorder drafts go to Henry Schein and Patterson. Nothing is ordered until you click Approve. Once approved, the PO goes out and the invoice auto-reconciles back to QuickBooks.',
            },
          ].map(({ color, step, title, desc }, i) => (
            <div key={i} className="p-4">
              <span className={`text-[10px] uppercase tracking-[0.08em] font-semibold ${color}`}>{step}</span>
              <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1 mt-1">{title}</p>
              <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-4 gap-3">
        <StatCard
          label="Tracked SKUs"
          value={inventoryItems.length}
          caption="across 3 vendors"
          tone="neutral"
        />
        <StatCard
          label="Below par"
          value={reorderItems.length}
          caption={formatCurrency(reorderTotal) + ' to bring to par'}
          tone="warning"
        />
        <StatCard
          label="Expiry alerts"
          value={expiringItems.length}
          caption="overstocked vs. shelf life"
          tone="negative"
        />
        <StatCard
          label="Tomorrow demand"
          value={
            tomorrowProcedureConsumption.reduce((s, p) => s + p.count, 0)
          }
          caption="procedures driving usage"
          tone="positive"
        />
      </div>

      {/* Tomorrow's consumption forecast */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-[var(--color-ink-muted)]" strokeWidth={2} />
              Tomorrow's expected consumption
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Calculated from Dentrix schedule · per-procedure usage rates
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] min-w-[640px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                <th className="px-4 py-2 font-medium">Procedure</th>
                <th className="px-2 py-2 font-medium text-right">Count</th>
                <th className="px-4 py-2 font-medium">Drives consumption of</th>
              </tr>
            </thead>
            <tbody>
              {tomorrowProcedureConsumption.map(p => {
                const items = p.consumes.map(c => {
                  const it = inventoryItems.find(i => i.sku === c.itemSku)
                  return it ? `${(c.perCase * p.count).toFixed(it.id === 'inv-005' ? 2 : 0)} ${it.unit}${(c.perCase * p.count) > 1 ? 's' : ''} of ${it.name}` : ''
                }).filter(Boolean)
                return (
                  <tr key={p.cdtCode} className="hairline-t">
                    <td className="px-4 py-2.5 text-[var(--color-ink)] tabular font-medium">{p.cdtCode}</td>
                    <td className="px-2 py-2.5 text-right tabular text-[var(--color-ink-muted)]">{p.count}</td>
                    <td className="px-4 py-2.5 text-[var(--color-ink-muted)] leading-snug">{items.join(' · ')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Reorder suggestions */}
      {reorderItems.length > 0 && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
            <div>
              <h3 className="text-[13px] font-medium flex items-center gap-1.5">
                <ShoppingCart className="w-3.5 h-3.5 text-[var(--color-warning)]" strokeWidth={2} />
                Reorder draft
              </h3>
              <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
                Items projected below par after 7 days of expected use · purchase orders staged for approval
              </p>
            </div>
            {Object.values(orderState).filter(s => s === 'queued').length < reorderItems.length && (
              <Button variant="primary" size="sm" onClick={onApproveAll}>
                Approve all ({formatCurrency(reorderTotal)})
              </Button>
            )}
          </div>
          <div className="divide-y divide-[var(--color-hairline)]">
            {reorderItems.map(item => {
              const sug = suggestions.find(s => s.itemId === item.id)!
              const projected = item.onHand - item.expectedConsumption7d
              const state = orderState[item.id]
              return (
                <div key={item.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-[13px] font-medium text-[var(--color-ink)]">
                          {item.name}
                        </span>
                        <span className="text-[10.5px] tabular text-[var(--color-ink-tertiary)] uppercase tracking-[0.06em]">
                          · {item.sku} · cat {item.category}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[var(--color-ink-muted)] mt-0.5 leading-snug">
                        {sug.details}
                      </p>
                      <ParBar onHand={item.onHand} par={item.par} reorderPoint={item.reorderPoint} projected={projected} />
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium">
                        {item.vendor}
                      </div>
                      <div className="font-display font-semibold text-[14px] text-[var(--color-ink)] tabular mt-0.5">
                        {sug.suggestedQty} {item.unit}{sug.suggestedQty > 1 ? 's' : ''}
                      </div>
                      <div className="text-[11.5px] text-[var(--color-ink-muted)] tabular">
                        {formatCurrency(sug.suggestedCost)}
                      </div>
                      <div className="mt-2">
                        {state === 'queued' ? (
                          <span className="flex items-center justify-end gap-1 text-[11px] text-[var(--color-positive)] font-medium">
                            <Check className="w-3 h-3" strokeWidth={2.5} />
                            In approval queue
                          </span>
                        ) : (
                          <Button size="sm" variant="default" onClick={() => onApproveOrder(item.id)}>
                            Approve order
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* Expiring items */}
      {expiringItems.length > 0 && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-2.5 hairline-b">
            <h3 className="text-[13px] font-medium flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-negative)]" strokeWidth={2} />
              Expiry rotation
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Overstocked SKUs at risk of expiring before they're consumed
            </p>
          </div>
          <div className="divide-y divide-[var(--color-hairline)]">
            {expiringItems.map(item => {
              const sug = suggestions.find(s => s.itemId === item.id)!
              return (
                <div key={item.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-[13px] font-medium text-[var(--color-ink)]">
                          {item.name}
                        </span>
                        <span className="text-[10.5px] tabular text-[var(--color-ink-tertiary)]">
                          · lot {item.lotNumber} · expires in {item.daysToExpire}d
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[var(--color-ink-muted)] mt-0.5 leading-snug">
                        {sug.details}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 flex-shrink-0 text-[11.5px] text-[var(--color-ink-muted)]">
                      <span>Options:</span>
                      <div className="flex gap-1.5">
                        {rotationState[item.id] ? (
                          <span className="h-6 px-2 inline-flex items-center rounded-[5px] bg-[var(--color-positive-wash)] text-[11px] font-medium text-[var(--color-positive)]">
                            {rotationState[item.id] === 'scheduled' ? 'Schedule review queued' : 'Return review queued'}
                          </span>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setRotationState(s => ({ ...s, [item.id]: 'scheduled' }))
                                ask(`Find schedule opportunities to use ${item.name} before it expires.`, { workflow: 'schedule' })
                              }}
                              className="h-6 px-2 rounded-[5px] border border-[var(--color-hairline)] hover:border-[var(--color-ink)] text-[11px] text-[var(--color-ink)]"
                            >
                              Schedule procedures
                            </button>
                            <button
                              onClick={() => setRotationState(s => ({ ...s, [item.id]: 'return' }))}
                              className="h-6 px-2 rounded-[5px] border border-[var(--color-hairline)] hover:border-[var(--color-ink)] text-[11px] text-[var(--color-ink)]"
                            >
                              Return
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* Full SKU table */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b">
          <h3 className="text-[13px] font-medium flex items-center gap-1.5">
            <Boxes className="w-3.5 h-3.5 text-[var(--color-ink-muted)]" strokeWidth={2} />
            Full inventory
          </h3>
          <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
            10 SKUs across critical (A), moderate (B), and low-risk (C) categories
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] min-w-[760px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
                <th className="px-4 py-2 font-medium">Item</th>
                <th className="px-2 py-2 font-medium">Cat</th>
                <th className="px-2 py-2 font-medium text-right">On hand</th>
                <th className="px-2 py-2 font-medium text-right">PAR</th>
                <th className="px-2 py-2 font-medium text-right">7d use</th>
                <th className="px-2 py-2 font-medium text-right">Tomorrow</th>
                <th className="px-4 py-2 font-medium">Vendor</th>
              </tr>
            </thead>
            <tbody>
              {inventoryItems.map(item => {
                const tomorrow = consumption[item.sku] ?? 0
                const lowStock = item.onHand <= item.reorderPoint
                return (
                  <tr key={item.id} className="hairline-t">
                    <td className="px-4 py-2 text-[var(--color-ink)]">
                      <div className="font-medium">{item.name}</div>
                      <div className="text-[10.5px] text-[var(--color-ink-tertiary)] tabular">{item.sku}</div>
                    </td>
                    <td className="px-2 py-2 tabular text-[var(--color-ink-muted)]">{item.category}</td>
                    <td className={cx('px-2 py-2 text-right tabular font-medium', lowStock ? 'text-[var(--color-warning)]' : 'text-[var(--color-ink)]')}>
                      {item.onHand}
                    </td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">{item.par}</td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">{item.expectedConsumption7d}</td>
                    <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                      {tomorrow > 0 ? tomorrow.toFixed(tomorrow < 1 ? 2 : 0) : '—'}
                    </td>
                    <td className="px-4 py-2 text-[var(--color-ink-muted)]">{item.vendor}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Guardrail */}
      <div className="p-3 rounded-[8px] bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-start gap-2.5">
        <Lock className="w-3.5 h-3.5 text-[var(--color-ink-muted)] flex-shrink-0 mt-0.5" strokeWidth={2} />
        <p className="text-[12px] text-[var(--color-ink-muted)] leading-snug">
          Reorders are drafted, not placed. Approval moves the order to QuickBooks AP and sends the PO to the vendor portal. Cost-per-procedure analytics auto-update once invoices arrive.
        </p>
      </div>
    </div>
  )
}

function ParBar({
  onHand,
  par,
  reorderPoint,
  projected,
}: {
  onHand: number
  par: number
  reorderPoint: number
  projected: number
}) {
  const max = Math.max(par, onHand) * 1.1
  const pct = (v: number) => Math.min(100, (Math.max(0, v) / max) * 100)

  return (
    <div className="mt-2.5">
      <div className="relative h-1.5 rounded-full bg-[var(--color-hairline)] overflow-hidden">
        <div
          className="absolute top-0 left-0 h-full"
          style={{ width: pct(onHand) + '%', background: 'var(--color-ink)' }}
        />
        {/* reorder point tick */}
        <div
          className="absolute top-[-3px] bottom-[-3px] w-[1px] bg-[var(--color-warning)]"
          style={{ left: pct(reorderPoint) + '%' }}
          title={`Reorder point: ${reorderPoint}`}
        />
        {/* par tick */}
        <div
          className="absolute top-[-3px] bottom-[-3px] w-[1px] bg-[var(--color-positive)]"
          style={{ left: pct(par) + '%' }}
          title={`PAR: ${par}`}
        />
      </div>
      <div className="flex items-center gap-3 mt-1 text-[10.5px] text-[var(--color-ink-tertiary)] tabular">
        <span>On hand: <span className="text-[var(--color-ink)]">{onHand}</span></span>
        <span>·</span>
        <span>Projected after 7d: <span className={cx(projected < reorderPoint ? 'text-[var(--color-warning)]' : 'text-[var(--color-ink-muted)]')}>{projected}</span></span>
        <span>·</span>
        <span>Reorder pt: {reorderPoint}</span>
        <span>·</span>
        <span>PAR: {par}</span>
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  caption,
  tone,
}: {
  label: string
  value: number
  caption: string
  tone: 'neutral' | 'positive' | 'warning' | 'negative'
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
      <div className={cx('text-[10.5px] uppercase tracking-[0.06em] font-medium', toneColor)}>
        {label}
      </div>
      <div className="font-display font-semibold text-[24px] text-[var(--color-ink)] tabular mt-1 leading-tight">
        {value}
      </div>
      <div className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5 leading-snug">
        {caption}
      </div>
    </div>
  )
}
