/**
 * agent/tools.ts — every read tool the agent can call. Write tools live
 * in policy.ts (each one creates an approvals row).
 */

import { z } from 'zod'
import * as Q from '../queries.ts'

export interface ToolMeta {
  name: string
  description: string
  inputSchema: z.ZodTypeAny
}

const empty = z.object({})

export const READ_TOOLS = {
  get_practice: {
    name: 'get_practice',
    description: 'Read the practice profile (name, ops, reporting period).',
    inputSchema: empty,
    run: () => Q.getPractice(),
  },
  get_sources: {
    name: 'get_sources',
    description: 'Read sync status of connected source systems.',
    inputSchema: empty,
    run: () => Q.getSources(),
  },
  get_kpis: {
    name: 'get_kpis',
    description: 'Read headline KPIs. Set moneyball=true to filter to the four moneyball metrics.',
    inputSchema: z.object({ moneyball: z.boolean().optional() }),
    run: (args: { moneyball?: boolean }) => Q.getKpis({ moneyball: args.moneyball }),
  },
  get_ar_aging: {
    name: 'get_ar_aging',
    description: 'Read AR aging buckets and per-carrier AR.',
    inputSchema: empty,
    run: () => Q.getArAging(),
  },
  get_stalled_claims: {
    name: 'get_stalled_claims',
    description: 'Read flagged stalled claims with missing documentation.',
    inputSchema: empty,
    run: () => Q.getStalledClaims(),
  },
  get_claims_pipeline: {
    name: 'get_claims_pipeline',
    description: 'Read claims pipeline summary.',
    inputSchema: empty,
    run: () => Q.getClaimsPipeline(),
  },
  get_carrier_claim_health: {
    name: 'get_carrier_claim_health',
    description: 'Read auto-post and denial rates per carrier.',
    inputSchema: empty,
    run: () => Q.getCarrierClaimHealth(),
  },
  get_claims_needs_review: {
    name: 'get_claims_needs_review',
    description: 'Read claims needing manual review, optionally filtered.',
    inputSchema: z.object({ reason: z.string().optional(), action: z.string().optional() }),
    run: (args: { reason?: string; action?: string }) =>
      Q.getNeedsReviewClaims({ reason: args.reason, action: args.action }),
  },
  get_claims_auto_posted: {
    name: 'get_claims_auto_posted',
    description: 'Read auto-posted claims, optionally filtered by carrier.',
    inputSchema: z.object({
      carrier: z.string().optional(),
      limit: z.number().int().min(1).max(200).optional(),
      offset: z.number().int().min(0).optional(),
    }),
    run: (args: { carrier?: string; limit?: number; offset?: number }) =>
      Q.getAutoPostedClaims({
        carrier: args.carrier,
        limit: args.limit ?? 50,
        offset: args.offset ?? 0,
      }),
  },
  get_providers: {
    name: 'get_providers',
    description: 'Read provider scorecards.',
    inputSchema: empty,
    run: () => Q.getProviders(),
  },
  get_provider_payroll_ratio: {
    name: 'get_provider_payroll_ratio',
    description: 'Read each provider\u2019s payroll % of production with target.',
    inputSchema: empty,
    run: () => Q.getProviders().map(p => ({
      providerId: p.id, providerName: p.name,
      payrollPctOfProduction: p.payrollPctOfProduction,
      payrollPctTarget: p.payrollPctTarget,
      delta: Math.round((p.payrollPctOfProduction - p.payrollPctTarget) * 10) / 10,
    })),
  },
  get_schedule_today: {
    name: 'get_schedule_today',
    description: 'Read today\u2019s schedule snapshot.',
    inputSchema: empty,
    run: () => Q.getTodaySchedule(),
  },
  get_schedule_tomorrow: {
    name: 'get_schedule_tomorrow',
    description: 'Read tomorrow\u2019s schedule snapshot.',
    inputSchema: empty,
    run: () => Q.getTomorrowSchedule(),
  },
  get_schedule_gaps: {
    name: 'get_schedule_gaps',
    description: 'Read open chair-time gaps.',
    inputSchema: z.object({ date: z.string().optional() }),
    run: (args: { date?: string }) => Q.getScheduleGaps({ date: args.date }),
  },
  get_unscheduled_treatment_plans: {
    name: 'get_unscheduled_treatment_plans',
    description: 'Read accepted treatment plans not yet scheduled.',
    inputSchema: z.object({
      carrier: z.string().optional(),
      minChair: z.number().int().optional(),
      maxChair: z.number().int().optional(),
    }),
    run: (args: { carrier?: string; minChair?: number; maxChair?: number }) =>
      Q.getTreatmentPlans({ carrier: args.carrier, minChair: args.minChair, maxChair: args.maxChair }),
  },
  match_plans_to_gap: {
    name: 'match_plans_to_gap',
    description: 'Match unscheduled accepted treatment plans to a specific schedule gap.',
    inputSchema: z.object({ gapId: z.string() }),
    run: (args: { gapId: string }) => Q.matchPlansToGap(args.gapId),
  },
  get_payroll: {
    name: 'get_payroll',
    description: 'Read a payroll period.',
    inputSchema: z.object({ periodId: z.string().optional() }),
    run: (args: { periodId?: string }) => Q.getPayrollPeriod(args.periodId),
  },
  get_inventory: {
    name: 'get_inventory',
    description: 'Read inventory items and computed reorder suggestions.',
    inputSchema: z.object({ onlyBelowPar: z.boolean().optional() }),
    run: (args: { onlyBelowPar?: boolean }) => {
      const items = Q.getInventoryItems()
      const suggestions = Q.computeReorderSuggestions()
      const filtered = args.onlyBelowPar
        ? items.filter(i => suggestions.some(s => s.itemId === i.id && s.reason === 'below-par'))
        : items
      return { items: filtered, suggestions }
    },
  },
  forecast_inventory_consumption: {
    name: 'forecast_inventory_consumption',
    description: 'Estimate inventory consumption over the next 7 days.',
    inputSchema: z.object({ daysAhead: z.number().int().min(1).max(30).optional() }),
    run: () => {
      const items = Q.getInventoryItems()
      return items.map(i => ({
        itemId: i.id, name: i.name,
        onHand: i.onHand, expected7d: i.expectedConsumption7d,
        projected: i.onHand - i.expectedConsumption7d,
        belowPar: (i.onHand - i.expectedConsumption7d) < i.par,
      }))
    },
  },
  get_monthly_close: {
    name: 'get_monthly_close',
    description: 'Read a monthly close package with reconciliation and P&L.',
    inputSchema: z.object({ month: z.string() }),
    run: (args: { month: string }) => Q.getMonthlyClose(args.month),
  },
  get_hygiene_recall_patients: {
    name: 'get_hygiene_recall_patients',
    description: 'Read hygiene recall patients, optionally filtered by status.',
    inputSchema: z.object({ status: z.string().optional() }),
    run: (args: { status?: string }) => Q.getHygieneRecallPatients(args.status),
  },
  get_phone_calls: {
    name: 'get_phone_calls',
    description: 'Read recent phone calls.',
    inputSchema: empty,
    run: () => Q.getPhoneCalls(),
  },
  get_benchmarks: {
    name: 'get_benchmarks',
    description: 'Read peer benchmarks.',
    inputSchema: empty,
    run: () => Q.getBenchmarks(),
  },
  get_production_breakdown: {
    name: 'get_production_breakdown',
    description: 'Read production decomposed by provider and category.',
    inputSchema: empty,
    run: () => ({
      byProvider: Q.getProductionByProvider(),
      byCategory: Q.getProductionByCategory(),
    }),
  },
  get_collections_breakdown: {
    name: 'get_collections_breakdown',
    description: 'Read collections decomposed by source and carrier.',
    inputSchema: empty,
    run: () => ({
      bySource: Q.getCollectionsBySource(),
      byCarrier: Q.getCollectionsByCarrier(),
    }),
  },
  get_new_patients: {
    name: 'get_new_patients',
    description: 'Read new-patient records grouped by referral source.',
    inputSchema: empty,
    run: () => {
      const records = Q.getNewPatientRecords()
      const acceptanceCount = records.filter(r => r.treatmentAccepted).length
      const grouped: Record<string, { count: number; accepted: number; totalFirstVisit: number }> = {}
      for (const r of records) {
        if (!grouped[r.source]) grouped[r.source] = { count: 0, accepted: 0, totalFirstVisit: 0 }
        grouped[r.source].count++
        if (r.treatmentAccepted) grouped[r.source].accepted++
        grouped[r.source].totalFirstVisit += r.firstVisitProduction
      }
      const bySource = Object.entries(grouped).map(([source, d]) => ({
        source, count: d.count, accepted: d.accepted,
        avgFirstVisit: Math.round(d.totalFirstVisit / d.count),
      })).sort((a, b) => b.count - a.count)
      return { count: records.length, acceptedCount: acceptanceCount, bySource }
    },
  },
} as const

export type ReadToolName = keyof typeof READ_TOOLS

export function listToolCatalog(): ToolMeta[] {
  return Object.values(READ_TOOLS).map(t => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
  }))
}
