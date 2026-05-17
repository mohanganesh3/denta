import type { AgentIntent, DataNeed } from '../intent/types.ts'

export interface ReadPlanStep {
  name: string
  args?: Record<string, unknown>
}

const DATA_NEED_TO_READS: Record<DataNeed, ReadPlanStep[]> = {
  practice: [{ name: 'get_practice' }],
  kpis: [{ name: 'get_kpis' }],
  benchmarks: [{ name: 'get_benchmarks' }],
  production_breakdown: [{ name: 'get_production_breakdown' }],
  collections_breakdown: [{ name: 'get_collections_breakdown' }],
  ar_aging: [{ name: 'get_ar_aging' }],
  stalled_claims: [{ name: 'get_stalled_claims' }],
  claims_pipeline: [{ name: 'get_claims_pipeline' }],
  carrier_claim_health: [{ name: 'get_carrier_claim_health' }],
  claims_review: [{ name: 'get_claims_needs_review' }],
  claims_posted: [{ name: 'get_claims_auto_posted', args: { limit: 25 } }],
  providers: [{ name: 'get_providers' }],
  hygiene_recall: [{ name: 'get_hygiene_recall_patients' }],
  schedule_today: [{ name: 'get_schedule_today' }],
  schedule_tomorrow: [{ name: 'get_schedule_tomorrow' }],
  schedule_gaps: [{ name: 'get_schedule_gaps', args: { date: 'tomorrow' } }],
  treatment_plans: [{ name: 'get_unscheduled_treatment_plans' }],
  phone_calls: [{ name: 'get_phone_calls' }],
  payroll: [{ name: 'get_payroll' }],
  inventory: [{ name: 'get_inventory' }],
  monthly_close: [{ name: 'get_monthly_close', args: { month: 'May 2026' } }],
  new_patients: [{ name: 'get_new_patients' }],
}

export function planReadSteps(intent: AgentIntent): ReadPlanStep[] {
  const planned = new Map<string, ReadPlanStep>()

  for (const need of intent.dataNeeds) {
    for (const step of DATA_NEED_TO_READS[need] ?? []) {
      planned.set(cacheKey(step), step)
    }
  }

  return Array.from(planned.values())
}

function cacheKey(step: ReadPlanStep): string {
  return `${step.name}:${stableArgs(step.args ?? {})}`
}

function stableArgs(args: Record<string, unknown>): string {
  const out: string[] = []
  for (const key of Object.keys(args).sort()) {
    out.push(`${key}=${String(args[key])}`)
  }
  return out.join('&')
}
