/**
 * seed/run.ts — idempotent loader. Reads each JSON fixture under
 * apps/api/src/seed/fixtures and writes it into the SQLite tables
 * defined in db.ts.
 *
 * Set DENTA_RESET=1 to drop and re-create the DB before seeding.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { db } from '../db.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixturesDir = path.join(here, 'fixtures')

function load<T = unknown>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(fixturesDir, name + '.json'), 'utf8')) as T
}

function isoMinutesAgo(min: number): string {
  return new Date(Date.now() - min * 60_000).toISOString()
}

interface FxPractice { name: string; locationLabel: string; ops: number; reportingMonth: string; reportingDate: string }
interface FxKpi { id: string; label: string; value: string; raw: number; unit: string; source: string; moneyball?: boolean; goal?: string; delta?: { value: string; direction: string; vs: string }; status: string }
interface FxProvider { id: string; name: string; role: 'Doctor' | 'Hygienist'; weeklyHours: number; hourlyRateGusto: number; netProductionMTD: number; examsMTD: number; productionPerExam: number; productionPerVisit: number; payrollMTD: number; payrollPctOfProduction: number; payrollPctTarget: number; note?: string }
interface FxArBucket { bucket: string; amount: number }
interface FxCarrierAR { carrier: string; current: number; d31_60: number; d61_90: number; d90plus: number; total: number; flag?: string }
interface FxStalledClaim { id: string; patientDisplay: string; patientFirstName: string; cdtCode: string; cdtDescription: string; carrier: string; amount: number; daysOutstanding: number; submittedOn: string; missing: string[]; draftAppealLetter: string }
interface FxTreatmentPlan { id: string; patientDisplay: string; patientFirstName: string; cdtCode: string; cdtDescription: string; chairMinutes: number; feeEstimate: number; acceptedOn: string; carrier: string }
interface FxScheduleGap { providerId: string; date: string; startTime: string; endTime: string; chairMinutes: number; reason: string }
interface FxBenchmark { metric: string; ourValue: number | string; peerMedian: number | string; topQuartile: number | string; unit: string; sampleSize: number; direction: string }
interface FxSource { source: string; label: string; lastSyncMinutesAgo: number; status: string }
interface FxTrendPoint { date: string; iso: string; production: number; collections: number; newPatients: number }
interface FxClaimsPipeline { submittedMTD: number; autoPosted: number; needsReview: number; flagged: number; paidMTD: number; avgDaysToPayment: number; autoPostRate: number }
interface FxClaimsDaily { date: string; submitted: number; autoPosted: number; flagged: number }
interface FxCarrierClaimHealth { carrier: string; submittedMTD: number; autoPostRate: number; avgDaysToPayment: number; denialRate: number }
interface FxNeedsReviewClaim { id: string; patientDisplay: string; patientFirstName: string; cdtCode: string; cdtDescription: string; carrier: string; submittedAmount: number; paidAmount: number; adjustmentAmount: number; adjustmentReason: string; daysOutstanding: number; submittedOn: string; requiresAction: string; note: string }
interface FxAutoPostedClaim { id: string; patientDisplay: string; cdtCode: string; cdtDescription: string; carrier: string; amount: number; submittedOn: string; paidOn: string; daysToPayment: number }
interface FxProdByProvider { providerId: string; providerName: string; role: string; production: number; procedureCount: number; topProcedures: unknown[] }
interface FxProdByCategory { category: string; amount: number; pctOfTotal: number; procedureCount: number }
interface FxCollectionsBySource { source: string; amount: number; pctOfTotal: number; transactionCount: number }
interface FxCollectionsByCarrier { carrier: string; collected: number; outstanding: number; avgDaysToPayment: number; claimCount: number }
interface FxNewPatient { id: string; patientDisplay: string; date: string; source: string; referredBy?: string; insuranceCarrier: string; treatmentAccepted: boolean; firstVisitProduction: number; scheduledNextVisit: boolean }
interface FxHygiene { id: string; patientDisplay: string; lastVisit: string; monthsOverdue: number; carrier: string; remainingBenefits: number; recallStatus: string; assignedHygienist: string }
interface FxInventoryItem { id: string; sku: string; category: string; name: string; unit: string; onHand: number; par: number; reorderPoint: number; vendor: string; unitCost: number; expectedConsumption7d: number; daysToExpire?: number; lotNumber?: string }
interface FxPayrollLine { providerId: string; providerName: string; role: string; hoursWorked: number; grossProduction: number; netCollections: number; labFees: number; contractTermsLabel: string; calcExplanation: string; computedPay: number; benchmarkPctOfProduction: number; flags: string[] }
interface FxPayrollPeriod { id: string; label: string; startDate: string; endDate: string; dueDate: string; status: string; lines: FxPayrollLine[]; totalGross: number; totalNet: number; totalPay: number; payrollPctOfProduction: number; industryBenchmarkRangeLow: number; industryBenchmarkRangeHigh: number }
interface FxPhoneCall { id: string; direction: string; patientDisplay: string; patientFirstName: string; reason: string; durationSec: number; outcome: string; occurredAt: string; transcript: unknown[]; postCallActions: string[]; recoveredValue?: number }
interface FxMonthlyClose { month: string; status: string; reconciliationSteps: unknown[]; pnl: unknown[]; netIncome: number; netIncomePctOfRevenue: number; benchmarkRangeLow: number; benchmarkRangeHigh: number; arSnapshot: unknown[]; writeOffs: unknown[] }

export function seed(): void {
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM practice').run()
    const p = load<FxPractice>('practice')
    db.prepare(
      `INSERT INTO practice (id,name,location_label,ops,reporting_month,reporting_date)
       VALUES (1,?,?,?,?,?)`
    ).run(p.name, p.locationLabel, p.ops, p.reportingMonth, p.reportingDate)

    db.prepare('DELETE FROM sources').run()
    const sources = load<FxSource[]>('sources')
    const sIns = db.prepare(
      'INSERT INTO sources (source,label,status,last_sync_at) VALUES (?,?,?,?)'
    )
    for (const s of sources) sIns.run(s.source, s.label, s.status, isoMinutesAgo(s.lastSyncMinutesAgo))

    db.prepare('DELETE FROM kpis').run()
    const kIns = db.prepare(
      `INSERT INTO kpis (id,label,value,raw,unit,source,moneyball,goal,delta_value,delta_direction,delta_vs,status,sort_order)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    load<FxKpi[]>('kpis').forEach((k, i) =>
      kIns.run(
        k.id, k.label, k.value, k.raw, k.unit, k.source,
        k.moneyball ? 1 : 0,
        k.goal ?? null,
        k.delta?.value ?? null, k.delta?.direction ?? null, k.delta?.vs ?? null,
        k.status, i
      )
    )

    db.prepare('DELETE FROM providers').run()
    const provIns = db.prepare(
      `INSERT INTO providers (id,name,role,weekly_hours,hourly_rate_gusto,net_production_mtd,exams_mtd,production_per_exam,production_per_visit,payroll_mtd,payroll_pct_of_production,payroll_pct_target,note)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    for (const p of load<FxProvider[]>('providers'))
      provIns.run(p.id, p.name, p.role, p.weeklyHours, p.hourlyRateGusto, p.netProductionMTD, p.examsMTD, p.productionPerExam, p.productionPerVisit, p.payrollMTD, p.payrollPctOfProduction, p.payrollPctTarget, p.note ?? null)

    db.prepare('DELETE FROM ar_buckets').run()
    const arIns = db.prepare('INSERT INTO ar_buckets (bucket,amount,sort_order) VALUES (?,?,?)')
    load<FxArBucket[]>('ar_aging').forEach((b, i) => arIns.run(b.bucket, b.amount, i))

    db.prepare('DELETE FROM carrier_ar').run()
    const carIns = db.prepare(
      'INSERT INTO carrier_ar (carrier,current,d31_60,d61_90,d90plus,total,flag) VALUES (?,?,?,?,?,?,?)'
    )
    for (const c of load<FxCarrierAR[]>('carrier_ar'))
      carIns.run(c.carrier, c.current, c.d31_60, c.d61_90, c.d90plus, c.total, c.flag ?? null)

    db.prepare('DELETE FROM stalled_claims').run()
    const scIns = db.prepare(
      `INSERT INTO stalled_claims (id,patient_display,patient_first_name,cdt_code,cdt_description,carrier,amount,days_outstanding,submitted_on,missing,draft_appeal_letter)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    for (const c of load<FxStalledClaim[]>('stalled_claims'))
      scIns.run(c.id, c.patientDisplay, c.patientFirstName, c.cdtCode, c.cdtDescription, c.carrier, c.amount, c.daysOutstanding, c.submittedOn, JSON.stringify(c.missing), c.draftAppealLetter)

    db.prepare('DELETE FROM treatment_plans').run()
    const tpIns = db.prepare(
      `INSERT INTO treatment_plans (id,patient_display,patient_first_name,cdt_code,cdt_description,chair_minutes,fee_estimate,accepted_on,carrier)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
    for (const t of load<FxTreatmentPlan[]>('treatment_plans'))
      tpIns.run(t.id, t.patientDisplay, t.patientFirstName, t.cdtCode, t.cdtDescription, t.chairMinutes, t.feeEstimate, t.acceptedOn, t.carrier)

    db.prepare('DELETE FROM schedule_gaps').run()
    const gapIns = db.prepare(
      `INSERT INTO schedule_gaps (provider_id,date,start_time,end_time,chair_minutes,reason,source)
       VALUES (?,?,?,?,?,?,?)`
    )
    for (const g of load<FxScheduleGap[]>('schedule_gaps'))
      gapIns.run(g.providerId, g.date, g.startTime, g.endTime, g.chairMinutes, g.reason, 'seed')

    db.prepare('DELETE FROM benchmarks').run()
    const bIns = db.prepare(
      `INSERT INTO benchmarks (metric,our_value,peer_median,top_quartile,unit,sample_size,direction)
       VALUES (?,?,?,?,?,?,?)`
    )
    for (const b of load<FxBenchmark[]>('benchmarks'))
      bIns.run(b.metric, Number(b.ourValue), Number(b.peerMedian), Number(b.topQuartile), b.unit, b.sampleSize, b.direction)

    db.prepare('DELETE FROM claims_pipeline').run()
    const cp = load<FxClaimsPipeline>('claims_pipeline')
    db.prepare(
      `INSERT INTO claims_pipeline (id,submitted_mtd,auto_posted,needs_review,flagged,paid_mtd,avg_days_to_payment,auto_post_rate)
       VALUES (1,?,?,?,?,?,?,?)`
    ).run(cp.submittedMTD, cp.autoPosted, cp.needsReview, cp.flagged, cp.paidMTD, cp.avgDaysToPayment, cp.autoPostRate)

    db.prepare('DELETE FROM claims_daily').run()
    const cdIns = db.prepare('INSERT INTO claims_daily (date,submitted,auto_posted,flagged,sort_order) VALUES (?,?,?,?,?)')
    load<FxClaimsDaily[]>('claims_daily').forEach((c, i) => cdIns.run(c.date, c.submitted, c.autoPosted, c.flagged, i))

    db.prepare('DELETE FROM carrier_claim_health').run()
    const cchIns = db.prepare(
      `INSERT INTO carrier_claim_health (carrier,submitted_mtd,auto_post_rate,avg_days_to_payment,denial_rate)
       VALUES (?,?,?,?,?)`
    )
    for (const c of load<FxCarrierClaimHealth[]>('carrier_claim_health'))
      cchIns.run(c.carrier, c.submittedMTD, c.autoPostRate, c.avgDaysToPayment, c.denialRate)

    db.prepare('DELETE FROM needs_review_claims').run()
    const nrIns = db.prepare(
      `INSERT INTO needs_review_claims (id,patient_display,patient_first_name,cdt_code,cdt_description,carrier,submitted_amount,paid_amount,adjustment_amount,adjustment_reason,days_outstanding,submitted_on,requires_action,note)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    for (const c of load<FxNeedsReviewClaim[]>('needs_review_claims'))
      nrIns.run(c.id, c.patientDisplay, c.patientFirstName, c.cdtCode, c.cdtDescription, c.carrier, c.submittedAmount, c.paidAmount, c.adjustmentAmount, c.adjustmentReason, c.daysOutstanding, c.submittedOn, c.requiresAction, c.note)

    db.prepare('DELETE FROM auto_posted_claims').run()
    const apIns = db.prepare(
      `INSERT INTO auto_posted_claims (id,patient_display,cdt_code,cdt_description,carrier,amount,submitted_on,paid_on,days_to_payment)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
    for (const c of load<FxAutoPostedClaim[]>('auto_posted_claims'))
      apIns.run(c.id, c.patientDisplay, c.cdtCode, c.cdtDescription, c.carrier, c.amount, c.submittedOn, c.paidOn, c.daysToPayment)

    db.prepare('DELETE FROM production_by_provider').run()
    const ppIns = db.prepare(
      `INSERT INTO production_by_provider (provider_id,provider_name,role,production,procedure_count,top_procedures)
       VALUES (?,?,?,?,?,?)`
    )
    for (const p of load<FxProdByProvider[]>('production_by_provider'))
      ppIns.run(p.providerId, p.providerName, p.role, p.production, p.procedureCount, JSON.stringify(p.topProcedures))

    db.prepare('DELETE FROM production_by_category').run()
    const pcIns = db.prepare('INSERT INTO production_by_category (category,amount,pct_of_total,procedure_count,sort_order) VALUES (?,?,?,?,?)')
    load<FxProdByCategory[]>('production_by_category').forEach((c, i) => pcIns.run(c.category, c.amount, c.pctOfTotal, c.procedureCount, i))

    db.prepare('DELETE FROM collections_by_source').run()
    const csIns = db.prepare('INSERT INTO collections_by_source (source,amount,pct_of_total,transaction_count,sort_order) VALUES (?,?,?,?,?)')
    load<FxCollectionsBySource[]>('collections_by_source').forEach((c, i) => csIns.run(c.source, c.amount, c.pctOfTotal, c.transactionCount, i))

    db.prepare('DELETE FROM collections_by_carrier').run()
    const ccIns = db.prepare('INSERT INTO collections_by_carrier (carrier,collected,outstanding,avg_days_to_payment,claim_count) VALUES (?,?,?,?,?)')
    for (const c of load<FxCollectionsByCarrier[]>('collections_by_carrier'))
      ccIns.run(c.carrier, c.collected, c.outstanding, c.avgDaysToPayment, c.claimCount)

    db.prepare('DELETE FROM new_patient_records').run()
    const npIns = db.prepare(
      `INSERT INTO new_patient_records (id,patient_display,date,source,referred_by,insurance_carrier,treatment_accepted,first_visit_production,scheduled_next_visit)
       VALUES (?,?,?,?,?,?,?,?,?)`
    )
    for (const n of load<FxNewPatient[]>('new_patient_records'))
      npIns.run(n.id, n.patientDisplay, n.date, n.source, n.referredBy ?? null, n.insuranceCarrier, n.treatmentAccepted ? 1 : 0, n.firstVisitProduction, n.scheduledNextVisit ? 1 : 0)

    db.prepare('DELETE FROM hygiene_recall_patients').run()
    const hrIns = db.prepare(
      `INSERT INTO hygiene_recall_patients (id,patient_display,last_visit,months_overdue,carrier,remaining_benefits,recall_status,assigned_hygienist)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    for (const h of load<FxHygiene[]>('hygiene_recall_list'))
      hrIns.run(h.id, h.patientDisplay, h.lastVisit, h.monthsOverdue, h.carrier, h.remainingBenefits, h.recallStatus, h.assignedHygienist)

    db.prepare('DELETE FROM inventory_items').run()
    const invIns = db.prepare(
      `INSERT INTO inventory_items (id,sku,category,name,unit,on_hand,par,reorder_point,vendor,unit_cost,expected_consumption_7d,days_to_expire,lot_number)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    for (const i of load<FxInventoryItem[]>('inventory_items'))
      invIns.run(i.id, i.sku, i.category, i.name, i.unit, i.onHand, i.par, i.reorderPoint, i.vendor, i.unitCost, i.expectedConsumption7d, i.daysToExpire ?? null, i.lotNumber ?? null)

    db.prepare('DELETE FROM payroll_lines').run()
    db.prepare('DELETE FROM payroll_periods').run()
    const pp = load<FxPayrollPeriod>('payroll_period')
    db.prepare(
      `INSERT INTO payroll_periods (id,label,start_date,end_date,due_date,status,total_gross,total_net,total_pay,payroll_pct_of_production,industry_benchmark_low,industry_benchmark_high)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(pp.id, pp.label, pp.startDate, pp.endDate, pp.dueDate, pp.status, pp.totalGross, pp.totalNet, pp.totalPay, pp.payrollPctOfProduction, pp.industryBenchmarkRangeLow, pp.industryBenchmarkRangeHigh)
    const plIns = db.prepare(
      `INSERT INTO payroll_lines (period_id,provider_id,provider_name,role,hours_worked,gross_production,net_collections,lab_fees,contract_terms_label,calc_explanation,computed_pay,benchmark_pct_of_production,flags)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    for (const l of pp.lines)
      plIns.run(pp.id, l.providerId, l.providerName, l.role, l.hoursWorked, l.grossProduction, l.netCollections, l.labFees, l.contractTermsLabel, l.calcExplanation, l.computedPay, l.benchmarkPctOfProduction, JSON.stringify(l.flags))

    db.prepare('DELETE FROM phone_calls').run()
    const phIns = db.prepare(
      `INSERT INTO phone_calls (id,direction,patient_display,patient_first_name,reason,duration_sec,outcome,occurred_at,transcript,post_call_actions,recovered_value)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    )
    for (const c of load<FxPhoneCall[]>('phone_calls'))
      phIns.run(c.id, c.direction, c.patientDisplay, c.patientFirstName, c.reason, c.durationSec, c.outcome, c.occurredAt, JSON.stringify(c.transcript), JSON.stringify(c.postCallActions), c.recoveredValue ?? null)

    db.prepare('DELETE FROM monthly_close').run()
    const mc = load<FxMonthlyClose>('monthly_close')
    db.prepare(
      `INSERT INTO monthly_close (month,status,net_income,net_income_pct_of_revenue,benchmark_range_low,benchmark_range_high,reconciliation_steps,pnl,ar_snapshot,write_offs)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    ).run(mc.month, mc.status, mc.netIncome, mc.netIncomePctOfRevenue, mc.benchmarkRangeLow, mc.benchmarkRangeHigh, JSON.stringify(mc.reconciliationSteps), JSON.stringify(mc.pnl), JSON.stringify(mc.arSnapshot), JSON.stringify(mc.writeOffs))

    db.prepare('DELETE FROM production_trend').run()
    const ptIns = db.prepare(
      `INSERT INTO production_trend (iso,date,production,collections,new_patients,sort_order)
       VALUES (?,?,?,?,?,?)`
    )
    load<FxTrendPoint[]>('production_trend').forEach((p, i) => ptIns.run(p.iso, p.date, p.production, p.collections, p.newPatients, i))
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

// Allow `tsx run.ts` to seed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('run.ts')) {
  seed()
  console.log('Seed complete.')
}
