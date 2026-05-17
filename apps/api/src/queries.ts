/**
 * queries.ts — read accessors that turn database rows into the JSON
 * shapes the existing web UI already understands.
 *
 * Field naming intentionally mirrors the original src/data/*.ts files so
 * the chat rich cards and dashboard widgets don't need a renaming pass.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { db } from './db.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixturesDir = path.join(here, 'seed', 'fixtures')

interface KpiRow {
  id: string; label: string; value: string; raw: number; unit: string; source: string;
  moneyball: number; goal: string | null;
  delta_value: string | null; delta_direction: string | null; delta_vs: string | null;
  status: string;
}

export interface KpiOut {
  id: string; label: string; value: string; raw: number; unit: string; source: string;
  moneyball?: boolean; goal?: string;
  delta?: { value: string; direction: string; vs: string };
  status: string;
}

function shapeKpi(r: KpiRow): KpiOut {
  return {
    id: r.id, label: r.label, value: r.value, raw: r.raw, unit: r.unit, source: r.source,
    moneyball: r.moneyball === 1 ? true : undefined,
    goal: r.goal ?? undefined,
    delta: r.delta_value
      ? { value: r.delta_value, direction: r.delta_direction!, vs: r.delta_vs! }
      : undefined,
    status: r.status,
  }
}

export function getKpis(opts?: { moneyball?: boolean }): KpiOut[] {
  const sql = opts?.moneyball
    ? 'SELECT * FROM kpis WHERE moneyball = 1 ORDER BY sort_order'
    : 'SELECT * FROM kpis ORDER BY sort_order'
  return db.prepare<KpiRow>(sql).all().map(shapeKpi)
}

interface PracticeRow {
  name: string; location_label: string; ops: number;
  reporting_month: string; reporting_date: string;
}

export function getPractice() {
  const r = db.prepare<PracticeRow>('SELECT * FROM practice WHERE id = 1').get()!
  return {
    name: r.name,
    locationLabel: r.location_label,
    ops: r.ops,
    reportingMonth: r.reporting_month,
    reportingDate: r.reporting_date,
  }
}

interface SourceRow { source: string; label: string; status: string; last_sync_at: string }

export function getSources() {
  const rows = db.prepare<SourceRow>('SELECT * FROM sources').all()
  const now = Date.now()
  return rows.map(r => ({
    source: r.source,
    label: r.label,
    status: r.status,
    lastSyncMinutesAgo: Math.max(0, Math.floor((now - new Date(r.last_sync_at).getTime()) / 60_000)),
  }))
}

interface ProviderRow {
  id: string; name: string; role: string;
  weekly_hours: number; hourly_rate_gusto: number;
  net_production_mtd: number; exams_mtd: number;
  production_per_exam: number; production_per_visit: number;
  payroll_mtd: number; payroll_pct_of_production: number; payroll_pct_target: number;
  note: string | null;
}

export function getProviders() {
  const rows = db.prepare<ProviderRow>('SELECT * FROM providers ORDER BY net_production_mtd DESC').all()
  return rows.map(r => ({
    id: r.id, name: r.name, role: r.role,
    weeklyHours: r.weekly_hours, hourlyRateGusto: r.hourly_rate_gusto,
    netProductionMTD: r.net_production_mtd, examsMTD: r.exams_mtd,
    productionPerExam: r.production_per_exam, productionPerVisit: r.production_per_visit,
    payrollMTD: r.payroll_mtd,
    payrollPctOfProduction: r.payroll_pct_of_production,
    payrollPctTarget: r.payroll_pct_target,
    note: r.note ?? undefined,
  }))
}

export function getArAging() {
  const buckets = db.prepare<{ bucket: string; amount: number }>(
    'SELECT bucket,amount FROM ar_buckets ORDER BY sort_order'
  ).all()
  const total = buckets.reduce((s, b) => s + b.amount, 0)
  const carriers = db.prepare<{
    carrier: string; current: number; d31_60: number; d61_90: number; d90plus: number; total: number; flag: string | null
  }>('SELECT * FROM carrier_ar').all()
  return {
    buckets: buckets.map(b => ({ bucket: b.bucket, amount: b.amount })),
    arTotal: total,
    carrierAR: carriers.map(c => ({
      carrier: c.carrier, current: c.current,
      d31_60: c.d31_60, d61_90: c.d61_90, d90plus: c.d90plus,
      total: c.total, flag: c.flag ?? undefined,
    })),
  }
}

interface StalledClaimRow {
  id: string; patient_display: string; patient_first_name: string;
  cdt_code: string; cdt_description: string;
  carrier: string; amount: number; days_outstanding: number;
  submitted_on: string; missing: string; draft_appeal_letter: string;
}

export function getStalledClaims() {
  const rows = db.prepare<StalledClaimRow>(
    'SELECT * FROM stalled_claims ORDER BY days_outstanding DESC'
  ).all()
  return rows.map(r => ({
    id: r.id,
    patientDisplay: r.patient_display,
    patientFirstName: r.patient_first_name,
    cdtCode: r.cdt_code,
    cdtDescription: r.cdt_description,
    carrier: r.carrier,
    amount: r.amount,
    daysOutstanding: r.days_outstanding,
    submittedOn: r.submitted_on,
    missing: JSON.parse(r.missing) as string[],
    draftAppealLetter: r.draft_appeal_letter,
  }))
}

interface TreatmentPlanRow {
  id: string; patient_display: string; patient_first_name: string;
  cdt_code: string; cdt_description: string; chair_minutes: number;
  fee_estimate: number; accepted_on: string; carrier: string;
}

export function getTreatmentPlans(filter?: { carrier?: string; minChair?: number; maxChair?: number }) {
  let sql = 'SELECT * FROM treatment_plans WHERE 1=1'
  const args: (string | number)[] = []
  if (filter?.carrier) { sql += ' AND carrier = ?'; args.push(filter.carrier) }
  if (filter?.minChair !== undefined) { sql += ' AND chair_minutes >= ?'; args.push(filter.minChair) }
  if (filter?.maxChair !== undefined) { sql += ' AND chair_minutes <= ?'; args.push(filter.maxChair) }
  sql += ' ORDER BY accepted_on DESC'
  const rows = db.prepare<TreatmentPlanRow>(sql).all(...args)
  return rows.map(r => ({
    id: r.id,
    patientDisplay: r.patient_display,
    patientFirstName: r.patient_first_name,
    cdtCode: r.cdt_code,
    cdtDescription: r.cdt_description,
    chairMinutes: r.chair_minutes,
    feeEstimate: r.fee_estimate,
    acceptedOn: r.accepted_on,
    carrier: r.carrier,
  }))
}

interface ScheduleGapRow {
  id: number;
  provider_id: string; date: string; start_time: string; end_time: string;
  chair_minutes: number; reason: string; source: string;
}

export function getScheduleGaps(opts?: { date?: string }) {
  let sql = 'SELECT * FROM schedule_gaps'
  const args: string[] = []
  if (opts?.date) { sql += ' WHERE date LIKE ?'; args.push('%' + opts.date + '%') }
  sql += ' ORDER BY id'
  const rows = db.prepare<ScheduleGapRow>(sql).all(...args)
  return rows.map((r, i) => ({
    id: `gap-${i + 1}`,
    providerId: r.provider_id,
    date: r.date,
    startTime: r.start_time,
    endTime: r.end_time,
    chairMinutes: r.chair_minutes,
    reason: r.reason,
    source: r.source,
  }))
}

interface BenchmarkRow {
  metric: string; our_value: number; peer_median: number; top_quartile: number;
  unit: string; sample_size: number; direction: string;
}

export function getBenchmarks() {
  const rows = db.prepare<BenchmarkRow>('SELECT * FROM benchmarks').all()
  return rows.map(r => ({
    metric: r.metric,
    ourValue: r.our_value,
    peerMedian: r.peer_median,
    topQuartile: r.top_quartile,
    unit: r.unit,
    sampleSize: r.sample_size,
    direction: r.direction,
  }))
}

interface ClaimsPipelineRow {
  submitted_mtd: number; auto_posted: number; needs_review: number; flagged: number;
  paid_mtd: number; avg_days_to_payment: number; auto_post_rate: number;
}

export function getClaimsPipeline() {
  const r = db.prepare<ClaimsPipelineRow>('SELECT * FROM claims_pipeline WHERE id = 1').get()!
  return {
    submittedMTD: r.submitted_mtd,
    autoPosted: r.auto_posted,
    needsReview: r.needs_review,
    flagged: r.flagged,
    paidMTD: r.paid_mtd,
    avgDaysToPayment: r.avg_days_to_payment,
    autoPostRate: r.auto_post_rate,
  }
}

interface ClaimsDailyRow { date: string; submitted: number; auto_posted: number; flagged: number }

export function getClaimsDaily() {
  const rows = db.prepare<ClaimsDailyRow>('SELECT * FROM claims_daily ORDER BY sort_order').all()
  return rows.map(r => ({ date: r.date, submitted: r.submitted, autoPosted: r.auto_posted, flagged: r.flagged }))
}

interface CarrierClaimHealthRow {
  carrier: string; submitted_mtd: number; auto_post_rate: number; avg_days_to_payment: number; denial_rate: number;
}

export function getCarrierClaimHealth() {
  const rows = db.prepare<CarrierClaimHealthRow>(
    'SELECT * FROM carrier_claim_health ORDER BY submitted_mtd DESC'
  ).all()
  return rows.map(r => ({
    carrier: r.carrier,
    submittedMTD: r.submitted_mtd,
    autoPostRate: r.auto_post_rate,
    avgDaysToPayment: r.avg_days_to_payment,
    denialRate: r.denial_rate,
  }))
}

interface NeedsReviewRow {
  id: string; patient_display: string; patient_first_name: string;
  cdt_code: string; cdt_description: string; carrier: string;
  submitted_amount: number; paid_amount: number; adjustment_amount: number;
  adjustment_reason: string; days_outstanding: number; submitted_on: string;
  requires_action: string; note: string;
}

export function getNeedsReviewClaims(filter?: { reason?: string; action?: string }) {
  let sql = 'SELECT * FROM needs_review_claims WHERE 1=1'
  const args: string[] = []
  if (filter?.reason) { sql += ' AND adjustment_reason = ?'; args.push(filter.reason) }
  if (filter?.action) { sql += ' AND requires_action = ?'; args.push(filter.action) }
  sql += ' ORDER BY days_outstanding DESC'
  const rows = db.prepare<NeedsReviewRow>(sql).all(...args)
  return rows.map(r => ({
    id: r.id,
    patientDisplay: r.patient_display,
    patientFirstName: r.patient_first_name,
    cdtCode: r.cdt_code,
    cdtDescription: r.cdt_description,
    carrier: r.carrier,
    submittedAmount: r.submitted_amount,
    paidAmount: r.paid_amount,
    adjustmentAmount: r.adjustment_amount,
    adjustmentReason: r.adjustment_reason,
    daysOutstanding: r.days_outstanding,
    submittedOn: r.submitted_on,
    requiresAction: r.requires_action,
    note: r.note,
  }))
}

interface AutoPostedRow {
  id: string; patient_display: string; cdt_code: string; cdt_description: string;
  carrier: string; amount: number; submitted_on: string; paid_on: string; days_to_payment: number;
}

export function getAutoPostedClaims(opts?: { carrier?: string; limit?: number; offset?: number }) {
  let sql = 'SELECT * FROM auto_posted_claims WHERE 1=1'
  const args: (string | number)[] = []
  if (opts?.carrier) { sql += ' AND carrier = ?'; args.push(opts.carrier) }
  sql += ' ORDER BY paid_on DESC'
  if (opts?.limit !== undefined) { sql += ' LIMIT ?'; args.push(opts.limit) }
  if (opts?.offset !== undefined) { sql += ' OFFSET ?'; args.push(opts.offset) }
  const rows = db.prepare<AutoPostedRow>(sql).all(...args)
  return rows.map(r => ({
    id: r.id, patientDisplay: r.patient_display,
    cdtCode: r.cdt_code, cdtDescription: r.cdt_description,
    carrier: r.carrier, amount: r.amount,
    submittedOn: r.submitted_on, paidOn: r.paid_on,
    daysToPayment: r.days_to_payment,
  }))
}

interface ProdProviderRow {
  provider_id: string; provider_name: string; role: string;
  production: number; procedure_count: number; top_procedures: string;
}

export function getProductionByProvider() {
  const rows = db.prepare<ProdProviderRow>(
    'SELECT * FROM production_by_provider ORDER BY production DESC'
  ).all()
  return rows.map(r => ({
    providerId: r.provider_id,
    providerName: r.provider_name,
    role: r.role,
    production: r.production,
    procedureCount: r.procedure_count,
    topProcedures: JSON.parse(r.top_procedures) as Array<{ cdtCode: string; description: string; count: number; total: number }>,
  }))
}

interface ProdCategoryRow {
  category: string; amount: number; pct_of_total: number; procedure_count: number;
}

export function getProductionByCategory() {
  const rows = db.prepare<ProdCategoryRow>(
    'SELECT * FROM production_by_category ORDER BY sort_order'
  ).all()
  return rows.map(r => ({
    category: r.category, amount: r.amount,
    pctOfTotal: r.pct_of_total, procedureCount: r.procedure_count,
  }))
}

interface CollectionsSourceRow {
  source: string; amount: number; pct_of_total: number; transaction_count: number;
}

export function getCollectionsBySource() {
  const rows = db.prepare<CollectionsSourceRow>(
    'SELECT * FROM collections_by_source ORDER BY sort_order'
  ).all()
  return rows.map(r => ({
    source: r.source,
    amount: r.amount,
    pctOfTotal: r.pct_of_total,
    transactionCount: r.transaction_count,
  }))
}

interface CollectionsCarrierRow {
  carrier: string; collected: number; outstanding: number;
  avg_days_to_payment: number; claim_count: number;
}

export function getCollectionsByCarrier() {
  const rows = db.prepare<CollectionsCarrierRow>(
    'SELECT * FROM collections_by_carrier ORDER BY collected DESC'
  ).all()
  return rows.map(r => ({
    carrier: r.carrier, collected: r.collected, outstanding: r.outstanding,
    avgDaysToPayment: r.avg_days_to_payment, claimCount: r.claim_count,
  }))
}

interface NewPatientRow {
  id: string; patient_display: string; date: string;
  source: string; referred_by: string | null; insurance_carrier: string;
  treatment_accepted: number; first_visit_production: number; scheduled_next_visit: number;
}

export function getNewPatientRecords() {
  const rows = db.prepare<NewPatientRow>('SELECT * FROM new_patient_records').all()
  return rows.map(r => ({
    id: r.id, patientDisplay: r.patient_display, date: r.date,
    source: r.source, referredBy: r.referred_by ?? undefined,
    insuranceCarrier: r.insurance_carrier,
    treatmentAccepted: r.treatment_accepted === 1,
    firstVisitProduction: r.first_visit_production,
    scheduledNextVisit: r.scheduled_next_visit === 1,
  }))
}

interface HygieneRow {
  id: string; patient_display: string; last_visit: string; months_overdue: number;
  carrier: string; remaining_benefits: number; recall_status: string; assigned_hygienist: string;
}

export function getHygieneRecallPatients(status?: string) {
  let sql = 'SELECT * FROM hygiene_recall_patients'
  const args: string[] = []
  if (status) { sql += ' WHERE recall_status = ?'; args.push(status) }
  sql += ' ORDER BY months_overdue DESC'
  const rows = db.prepare<HygieneRow>(sql).all(...args)
  return rows.map(r => ({
    id: r.id, patientDisplay: r.patient_display,
    lastVisit: r.last_visit, monthsOverdue: r.months_overdue,
    carrier: r.carrier, remainingBenefits: r.remaining_benefits,
    recallStatus: r.recall_status, assignedHygienist: r.assigned_hygienist,
  }))
}

interface InventoryRow {
  id: string; sku: string; category: string; name: string; unit: string;
  on_hand: number; par: number; reorder_point: number; vendor: string;
  unit_cost: number; expected_consumption_7d: number;
  days_to_expire: number | null; lot_number: string | null;
}

export function getInventoryItems() {
  const rows = db.prepare<InventoryRow>('SELECT * FROM inventory_items').all()
  return rows.map(r => ({
    id: r.id, sku: r.sku, category: r.category, name: r.name, unit: r.unit,
    onHand: r.on_hand, par: r.par, reorderPoint: r.reorder_point,
    vendor: r.vendor, unitCost: r.unit_cost,
    expectedConsumption7d: r.expected_consumption_7d,
    daysToExpire: r.days_to_expire ?? undefined,
    lotNumber: r.lot_number ?? undefined,
  }))
}

export interface ReorderSuggestion {
  itemId: string
  reason: 'below-par' | 'expiring' | 'over-par'
  suggestedQty: number
  suggestedCost: number
  details: string
}

export function computeReorderSuggestions(): ReorderSuggestion[] {
  const items = getInventoryItems()
  const out: ReorderSuggestion[] = []
  for (const item of items) {
    const projected = item.onHand - item.expectedConsumption7d
    if (projected < item.reorderPoint) {
      const qty = Math.max(item.par - item.onHand, 0)
      out.push({
        itemId: item.id,
        reason: 'below-par',
        suggestedQty: qty,
        suggestedCost: qty * item.unitCost,
        details: `On hand ${item.onHand}; expected ${item.expectedConsumption7d} this week; PAR ${item.par}.`,
      })
    } else if (item.daysToExpire !== undefined && item.daysToExpire <= 30 && item.onHand > item.expectedConsumption7d * 4) {
      out.push({
        itemId: item.id,
        reason: 'expiring',
        suggestedQty: 0,
        suggestedCost: 0,
        details: `Expires in ${item.daysToExpire}d (lot ${item.lotNumber}). Projected use ${item.expectedConsumption7d * Math.floor(item.daysToExpire / 7)} of ${item.onHand}.`,
      })
    }
  }
  return out
}

export interface ProcedureConsumptionOut {
  cdtCode: string
  count: number
  consumes: Array<{ itemSku: string; perCase: number }>
}

export function getTomorrowProcedureConsumption(): ProcedureConsumptionOut[] {
  const raw = fs.readFileSync(path.join(fixturesDir, 'tomorrow_procedure_consumption.json'), 'utf8')
  return JSON.parse(raw) as ProcedureConsumptionOut[]
}

interface PayrollPeriodRow {
  id: string; label: string; start_date: string; end_date: string; due_date: string;
  status: string; total_gross: number; total_net: number; total_pay: number;
  payroll_pct_of_production: number;
  industry_benchmark_low: number; industry_benchmark_high: number;
}

interface PayrollLineRow {
  provider_id: string; provider_name: string; role: string;
  hours_worked: number; gross_production: number; net_collections: number;
  lab_fees: number; contract_terms_label: string; calc_explanation: string;
  computed_pay: number; benchmark_pct_of_production: number; flags: string;
}

export function getPayrollPeriod(periodId?: string) {
  const p = periodId
    ? db.prepare<PayrollPeriodRow>('SELECT * FROM payroll_periods WHERE id = ?').get(periodId)
    : db.prepare<PayrollPeriodRow>('SELECT * FROM payroll_periods ORDER BY end_date DESC LIMIT 1').get()
  if (!p) return null
  const lines = db.prepare<PayrollLineRow>(
    'SELECT * FROM payroll_lines WHERE period_id = ? ORDER BY id'
  ).all(p.id)
  return {
    id: p.id, label: p.label, startDate: p.start_date, endDate: p.end_date, dueDate: p.due_date,
    status: p.status,
    totalGross: p.total_gross, totalNet: p.total_net, totalPay: p.total_pay,
    payrollPctOfProduction: p.payroll_pct_of_production,
    industryBenchmarkRangeLow: p.industry_benchmark_low,
    industryBenchmarkRangeHigh: p.industry_benchmark_high,
    lines: lines.map(l => ({
      providerId: l.provider_id, providerName: l.provider_name, role: l.role,
      hoursWorked: l.hours_worked, grossProduction: l.gross_production,
      netCollections: l.net_collections, labFees: l.lab_fees,
      contractTermsLabel: l.contract_terms_label, calcExplanation: l.calc_explanation,
      computedPay: l.computed_pay, benchmarkPctOfProduction: l.benchmark_pct_of_production,
      flags: JSON.parse(l.flags) as string[],
    })),
  }
}

interface PhoneCallRow {
  id: string; direction: string; patient_display: string; patient_first_name: string;
  reason: string; duration_sec: number; outcome: string; occurred_at: string;
  transcript: string; post_call_actions: string; recovered_value: number | null;
}

export function getPhoneCalls() {
  const rows = db.prepare<PhoneCallRow>('SELECT * FROM phone_calls').all()
  return rows.map(r => ({
    id: r.id, direction: r.direction,
    patientDisplay: r.patient_display, patientFirstName: r.patient_first_name,
    reason: r.reason, durationSec: r.duration_sec, outcome: r.outcome,
    occurredAt: r.occurred_at,
    transcript: JSON.parse(r.transcript) as Array<{ speaker: string; text: string; delaySec?: number }>,
    postCallActions: JSON.parse(r.post_call_actions) as string[],
    recoveredValue: r.recovered_value ?? undefined,
  }))
}

interface MonthlyCloseRow {
  month: string; status: string; net_income: number; net_income_pct_of_revenue: number;
  benchmark_range_low: number; benchmark_range_high: number;
  reconciliation_steps: string; pnl: string; ar_snapshot: string; write_offs: string;
}

export function getMonthlyClose(month: string) {
  const r = db.prepare<MonthlyCloseRow>('SELECT * FROM monthly_close WHERE month = ?').get(month)
  if (!r) return null
  return {
    month: r.month, status: r.status,
    netIncome: r.net_income, netIncomePctOfRevenue: r.net_income_pct_of_revenue,
    benchmarkRangeLow: r.benchmark_range_low, benchmarkRangeHigh: r.benchmark_range_high,
    reconciliationSteps: JSON.parse(r.reconciliation_steps) as Array<{ label: string; amount: number; cumulative: number }>,
    pnl: JSON.parse(r.pnl) as Array<{ category: string; label: string; amount: number; pctOfRevenue: number; source: string }>,
    arSnapshot: JSON.parse(r.ar_snapshot) as Array<{ bucket: string; insurance: number; patient: number }>,
    writeOffs: JSON.parse(r.write_offs) as Array<{ label: string; amount: number; isNormal: boolean }>,
  }
}

interface TrendRow {
  iso: string; date: string; production: number; collections: number; new_patients: number;
}

export function getProductionTrend() {
  const rows = db.prepare<TrendRow>('SELECT * FROM production_trend ORDER BY sort_order').all()
  return rows.map(r => ({
    iso: r.iso, date: r.date,
    production: r.production, collections: r.collections,
    newPatients: r.new_patients,
  }))
}

export function getTodaySchedule() {
  return {
    date: 'Today · May 15, 2026',
    totalAppointments: 34, completed: 21, inChair: 3, upcoming: 10,
    cancellations: 2, openSlots: 1, fillRate: 94,
  }
}

export function getTomorrowSchedule() {
  return {
    date: 'Tomorrow · May 16, 2026',
    totalAppointments: 28, completed: 0, inChair: 0, upcoming: 28,
    cancellations: 0, openSlots: 4, fillRate: 82,
  }
}

export function matchPlansToGap(gapId: string) {
  const allGaps = getScheduleGaps()
  const gap = allGaps.find(g => g.id === gapId) ?? allGaps[0]
  if (!gap) return { gap: null, plans: [], estimatedRecoveredProduction: 0 }
  // For each gap, find plans whose chair-time evenly divides into the gap.
  // Prefer the highest-fee plans first (greedy by feeEstimate desc), and
  // stop when we run out of chair time.
  const candidates = getTreatmentPlans({ maxChair: gap.chairMinutes })
    .slice()
    .sort((a, b) => b.feeEstimate - a.feeEstimate)
  const picked: typeof candidates = []
  let remaining = gap.chairMinutes
  for (const c of candidates) {
    if (c.chairMinutes <= remaining) {
      picked.push(c)
      remaining -= c.chairMinutes
    }
    if (picked.length === 3) break
  }
  return {
    gap,
    plans: picked,
    estimatedRecoveredProduction: picked.reduce((s, p) => s + p.feeEstimate, 0),
  }
}
