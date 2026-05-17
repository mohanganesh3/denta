import type { DentalPracticeState } from '../state.ts'
import type { AgentDomain, AgentIntent } from '../intent/types.ts'

export interface EvidenceFact {
  id: string
  label: string
  value: number | string | boolean
  display: string
  unit: 'currency' | 'percent' | 'count' | 'text' | 'boolean'
  sourceTool: string
  sourceSystem: 'Dentrix' | 'QuickBooks' | 'Gusto' | 'Denta'
  significance: 'primary' | 'supporting' | 'risk' | 'action'
}

export interface EvidenceBundle {
  domain: AgentDomain
  facts: EvidenceFact[]
  records: Record<string, unknown>
  missingData: string[]
  confidence: 'high' | 'medium' | 'low'
}

export function buildEvidenceBundle(
  intent: AgentIntent,
  state: DentalPracticeState,
): EvidenceBundle {
  const facts: EvidenceFact[] = []
  const records: Record<string, unknown> = {}
  const missingData: string[] = []

  const kpis = getCachedArray(state.readCache, 'get_kpis')
  records.kpis = kpis
  for (const row of kpis) {
    addKpiFact(facts, row)
  }

  const benchmarks = getCachedArray(state.readCache, 'get_benchmarks')
  records.benchmarks = benchmarks
  for (const row of benchmarks) {
    const metric = stringField(row, 'metric')
    const peerMedian = numberField(row, 'peerMedian')
    if (metric && peerMedian !== null) {
      facts.push({
        id: `benchmark:${metric}`,
        label: `${metric} peer median`,
        value: peerMedian,
        display: formatValue(peerMedian, stringField(row, 'unit') === 'percent' ? 'percent' : 'currency'),
        unit: stringField(row, 'unit') === 'percent' ? 'percent' : 'currency',
        sourceTool: 'get_benchmarks',
        sourceSystem: 'Denta',
        significance: 'supporting',
      })
    }
  }

  const ar = getCachedRecord(state.readCache, 'get_ar_aging')
  if (ar) {
    records.arAging = ar
    const total = numberField(ar, 'arTotal') ?? numberField(ar, 'total') ?? 0
    const over90 = numberField(ar, 'over90') ?? inferOver90(ar)
    facts.push(currencyFact('ar_total', 'Total AR', total, 'get_ar_aging', 'QuickBooks', 'primary'))
    facts.push(currencyFact('ar_90_plus', '90+ AR', over90, 'get_ar_aging', 'QuickBooks', 'risk'))
    facts.push(percentFact('ar_90_plus_pct', '90+ AR share', total > 0 ? round1((over90 / total) * 100) : null, 'get_ar_aging', 'QuickBooks', 'risk'))
  }

  const stalledClaims = getCachedArray(state.readCache, 'get_stalled_claims')
  records.stalledClaims = stalledClaims
  if (stalledClaims.length > 0) {
    const total = stalledClaims.reduce((sum, claim) => sum + (numberField(claim, 'amount') ?? 0), 0)
    facts.push(currencyFact('stalled_claims_total', 'Stalled claims at risk', total, 'get_stalled_claims', 'Dentrix', 'risk'))
    for (const claim of stalledClaims) {
      const label = `${stringField(claim, 'patientDisplay') || 'Claim'} ${stringField(claim, 'cdtCode') || ''}`.trim()
      facts.push(currencyFact(`claim:${stringField(claim, 'id')}`, label, numberField(claim, 'amount') ?? 0, 'get_stalled_claims', 'Dentrix', 'action'))
    }
  }

  const gaps = getCachedArray(state.readCache, 'get_schedule_gaps')
  const plans = getCachedArray(state.readCache, 'get_unscheduled_treatment_plans')
  records.scheduleGaps = gaps
  records.treatmentPlans = plans
  if (gaps.length > 0) {
    const bestGap = chooseBestGap(gaps)
    const candidates = plans
      .filter(plan => (numberField(plan, 'chairMinutes') ?? 0) <= (numberField(bestGap, 'chairMinutes') ?? 0))
      .slice(0, 3)
    const pipeline = candidates.reduce((sum, plan) => sum + (numberField(plan, 'feeEstimate') ?? 0), 0)
    records.bestScheduleGap = bestGap
    records.scheduleCandidates = candidates
    facts.push({
      id: 'schedule_opening_minutes',
      label: 'Best schedule opening',
      value: numberField(bestGap, 'chairMinutes') ?? 0,
      display: `${numberField(bestGap, 'chairMinutes') ?? 0} minutes`,
      unit: 'count',
      sourceTool: 'get_schedule_gaps',
      sourceSystem: 'Dentrix',
      significance: 'primary',
    })
    facts.push({
      id: 'accepted_unscheduled_plans',
      label: 'Accepted unscheduled plans',
      value: plans.length,
      display: String(plans.length),
      unit: 'count',
      sourceTool: 'get_unscheduled_treatment_plans',
      sourceSystem: 'Dentrix',
      significance: 'supporting',
    })
    facts.push({
      id: 'schedule_candidate_count',
      label: 'Candidates that individually fit',
      value: candidates.length,
      display: String(candidates.length),
      unit: 'count',
      sourceTool: 'get_unscheduled_treatment_plans',
      sourceSystem: 'Dentrix',
      significance: 'action',
    })
    facts.push(currencyFact('schedule_pipeline', 'Schedule recovery pipeline', pipeline, 'get_unscheduled_treatment_plans', 'Dentrix', 'action'))
  }

  const providers = getCachedArray(state.readCache, 'get_providers')
  records.providers = providers
  if (providers.length > 0) {
    const topProvider = [...providers].sort((a, b) =>
      (numberField(b, 'netProductionMTD') ?? numberField(b, 'production') ?? 0)
      - (numberField(a, 'netProductionMTD') ?? numberField(a, 'production') ?? 0)
    )[0]
    const lowProvider = [...providers].sort((a, b) => (numberField(a, 'netProductionPerExam') ?? 0) - (numberField(b, 'netProductionPerExam') ?? 0))[0]
    if (topProvider) facts.push(currencyFact('top_provider_production', `${stringField(topProvider, 'name')} production`, numberField(topProvider, 'netProductionMTD') ?? numberField(topProvider, 'production') ?? 0, 'get_providers', 'Dentrix', 'primary'))
    if (lowProvider) facts.push(currencyFact('lowest_provider_exam_value', `${stringField(lowProvider, 'name')} net production per exam`, numberField(lowProvider, 'netProductionPerExam') ?? 0, 'get_providers', 'Dentrix', 'risk'))
  }

  const payroll = getCachedRecord(state.readCache, 'get_payroll')
  if (payroll) {
    records.payroll = payroll
    facts.push(currencyFact('payroll_total', 'Payroll total', numberField(payroll, 'totalPay') ?? 0, 'get_payroll', 'Gusto', 'primary'))
    facts.push(percentFact('payroll_pct', 'Payroll percent of production', numberField(payroll, 'payrollPctOfProduction'), 'get_payroll', 'Gusto', 'risk'))
  }

  const inventory = getCachedRecord(state.readCache, 'get_inventory')
  if (inventory) {
    records.inventory = inventory
    const suggestions = arrayField(inventory, 'suggestions')
    const belowPar = suggestions.filter(s => stringField(s, 'reason') === 'below-par')
    const totalCost = belowPar.reduce((sum, item) => sum + (numberField(item, 'suggestedCost') ?? 0), 0)
    facts.push({ id: 'below_par_items', label: 'Below-par supply items', value: belowPar.length, display: String(belowPar.length), unit: 'count', sourceTool: 'get_inventory', sourceSystem: 'Dentrix', significance: 'risk' })
    facts.push(currencyFact('inventory_order_cost', 'Estimated PO cost', totalCost, 'get_inventory', 'Dentrix', 'action'))
  }

  const close = getCachedRecord(state.readCache, 'get_monthly_close')
  if (close) {
    records.monthlyClose = close
    facts.push(currencyFact('monthly_net_collections', 'Monthly close net collections', findCloseStepAmount(close, 'Net Collections') ?? 0, 'get_monthly_close', 'QuickBooks', 'primary'))
    facts.push(currencyFact('monthly_net_income', 'Monthly close net income', numberField(close, 'netIncome') ?? 0, 'get_monthly_close', 'QuickBooks', 'supporting'))
  }

  const phoneCalls = getCachedArray(state.readCache, 'get_phone_calls')
  records.phoneCalls = phoneCalls
  if (phoneCalls.length > 0) {
    facts.push({ id: 'phone_calls_reviewed', label: 'Phone calls reviewed', value: phoneCalls.length, display: String(phoneCalls.length), unit: 'count', sourceTool: 'get_phone_calls', sourceSystem: 'Dentrix', significance: 'primary' })
  }

  const newPatients = getCachedRecord(state.readCache, 'get_new_patients')
  if (newPatients) {
    records.newPatients = newPatients
    facts.push({ id: 'new_patients_count', label: 'New patients', value: numberField(newPatients, 'count') ?? 0, display: String(numberField(newPatients, 'count') ?? 0), unit: 'count', sourceTool: 'get_new_patients', sourceSystem: 'Dentrix', significance: 'primary' })
    facts.push({ id: 'new_patients_accepted', label: 'New patients accepting treatment', value: numberField(newPatients, 'acceptedCount') ?? 0, display: String(numberField(newPatients, 'acceptedCount') ?? 0), unit: 'count', sourceTool: 'get_new_patients', sourceSystem: 'Dentrix', significance: 'supporting' })
  }

  const recall = getCachedArray(state.readCache, 'get_hygiene_recall_patients')
  records.recallPatients = recall
  if (recall.length > 0) {
    facts.push({ id: 'hygiene_recall_patients', label: 'Hygiene recall patients', value: recall.length, display: String(recall.length), unit: 'count', sourceTool: 'get_hygiene_recall_patients', sourceSystem: 'Dentrix', significance: 'action' })
  }

  const productionBreakdown = getCachedRecord(state.readCache, 'get_production_breakdown')
  if (productionBreakdown) records.productionBreakdown = productionBreakdown

  const collectionsBreakdown = getCachedRecord(state.readCache, 'get_collections_breakdown')
  if (collectionsBreakdown) records.collectionsBreakdown = collectionsBreakdown

  const claimsNeedsReview = getCachedArray(state.readCache, 'get_claims_needs_review')
  if (claimsNeedsReview.length > 0) {
    records.claimsNeedsReview = claimsNeedsReview
    facts.push({ id: 'claims_needs_review_count', label: 'Claims needing review', value: claimsNeedsReview.length, display: String(claimsNeedsReview.length), unit: 'count', sourceTool: 'get_claims_needs_review', sourceSystem: 'Dentrix', significance: 'risk' })
  }

  const autoPostedClaims = getCachedArray(state.readCache, 'get_claims_auto_posted')
  if (autoPostedClaims.length > 0) {
    records.autoPostedClaims = autoPostedClaims
    facts.push({ id: 'auto_posted_claims_count', label: 'Auto-posted claims reviewed', value: autoPostedClaims.length, display: String(autoPostedClaims.length), unit: 'count', sourceTool: 'get_claims_auto_posted', sourceSystem: 'Dentrix', significance: 'primary' })
  }

  for (const need of intent.dataNeeds) {
    if (!hasDataForNeed(need, state)) missingData.push(`No ${need} data was available in the local demo database.`)
  }

  return {
    domain: intent.domain,
    facts,
    records,
    missingData,
    confidence: missingData.length === 0 ? 'high' : facts.length > 0 ? 'medium' : 'low',
  }
}

export function getCached(cache: Record<string, unknown>, toolName: string): unknown {
  for (const [key, entry] of Object.entries(cache)) {
    if (key.startsWith(`${toolName}:`)) {
      return (entry as { data: unknown }).data
    }
  }
  return null
}

export function getCachedArray(cache: Record<string, unknown>, toolName: string): Array<Record<string, unknown>> {
  const data = getCached(cache, toolName)
  return Array.isArray(data) ? data as Array<Record<string, unknown>> : []
}

export function getCachedRecord(cache: Record<string, unknown>, toolName: string): Record<string, unknown> | null {
  const data = getCached(cache, toolName)
  return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null
}

export function numberField(record: Record<string, unknown> | null, field: string): number | null {
  const value = record?.[field]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function stringField(record: Record<string, unknown> | null, field: string): string | null {
  const value = record?.[field]
  return typeof value === 'string' && value.length > 0 ? value : null
}

export function arrayField(record: Record<string, unknown> | null, field: string): Array<Record<string, unknown>> {
  const value = record?.[field]
  return Array.isArray(value) ? value as Array<Record<string, unknown>> : []
}

export function formatCurrency(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`
}

export function formatPercent(value: number | null): string {
  return value === null ? '--' : `${round1(value)}%`
}

function addKpiFact(facts: EvidenceFact[], row: Record<string, unknown>): void {
  const id = stringField(row, 'id')
  const label = stringField(row, 'label')
  const display = stringField(row, 'value')
  const raw = numberField(row, 'raw')
  const unit = stringField(row, 'unit') === 'percent' ? 'percent' : stringField(row, 'unit') === 'currency' ? 'currency' : 'text'
  if (!id || !label || !display) return

  facts.push({
    id: `kpi:${id}`,
    label,
    value: raw ?? display,
    display,
    unit,
    sourceTool: 'get_kpis',
    sourceSystem: stringField(row, 'source') === 'QuickBooks' ? 'QuickBooks' : 'Dentrix',
    significance: stringField(row, 'status') === 'flagged' || stringField(row, 'status') === 'watch' ? 'risk' : 'primary',
  })
}

function currencyFact(
  id: string,
  label: string,
  value: number,
  sourceTool: string,
  sourceSystem: EvidenceFact['sourceSystem'],
  significance: EvidenceFact['significance'],
): EvidenceFact {
  return {
    id,
    label,
    value,
    display: formatCurrency(value),
    unit: 'currency',
    sourceTool,
    sourceSystem,
    significance,
  }
}

function percentFact(
  id: string,
  label: string,
  value: number | null,
  sourceTool: string,
  sourceSystem: EvidenceFact['sourceSystem'],
  significance: EvidenceFact['significance'],
): EvidenceFact {
  return {
    id,
    label,
    value: value ?? '--',
    display: formatPercent(value),
    unit: 'percent',
    sourceTool,
    sourceSystem,
    significance,
  }
}

function formatValue(value: number, unit: 'currency' | 'percent'): string {
  return unit === 'currency' ? formatCurrency(value) : formatPercent(value)
}

function inferOver90(ar: Record<string, unknown>): number {
  const buckets = arrayField(ar, 'buckets')
  const bucket = buckets.find(row => stringField(row, 'bucket') === '90+ days')
  return numberField(bucket ?? null, 'amount') ?? 0
}

function chooseBestGap(gaps: Array<Record<string, unknown>>): Record<string, unknown> {
  return [...gaps].sort((a, b) => (numberField(b, 'chairMinutes') ?? 0) - (numberField(a, 'chairMinutes') ?? 0))[0]
}

function findCloseStepAmount(close: Record<string, unknown>, label: string): number | null {
  const steps = arrayField(close, 'reconciliationSteps')
  const step = steps.find(row => stringField(row, 'label') === label)
  return numberField(step ?? null, 'cumulative') ?? numberField(step ?? null, 'amount')
}

function hasDataForNeed(need: string, state: DentalPracticeState): boolean {
  const toolByNeed: Record<string, string> = {
    kpis: 'get_kpis',
    benchmarks: 'get_benchmarks',
    production_breakdown: 'get_production_breakdown',
    collections_breakdown: 'get_collections_breakdown',
    ar_aging: 'get_ar_aging',
    stalled_claims: 'get_stalled_claims',
    claims_review: 'get_claims_needs_review',
    claims_posted: 'get_claims_auto_posted',
    providers: 'get_providers',
    hygiene_recall: 'get_hygiene_recall_patients',
    schedule_gaps: 'get_schedule_gaps',
    treatment_plans: 'get_unscheduled_treatment_plans',
    phone_calls: 'get_phone_calls',
    payroll: 'get_payroll',
    inventory: 'get_inventory',
    monthly_close: 'get_monthly_close',
    new_patients: 'get_new_patients',
  }
  const tool = toolByNeed[need]
  if (!tool) return true
  return getCached(state.readCache, tool) !== null
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}
