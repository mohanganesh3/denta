/**
 * bake.mjs — runs the existing src/data/*.ts files through tsx to produce
 * JSON fixtures the API can consume. Used once to bake autoPostedClaims +
 * newPatientRecords (which were generated programmatically) into stable
 * JSON, then checked in.
 *
 * Run with:  npx tsx apps/api/src/seed/bake.mjs
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixturesDir = path.join(here, 'fixtures')
fs.mkdirSync(fixturesDir, { recursive: true })

// Import the existing TS data files. Module specifier needs explicit path.
const practiceMod = await import(path.join('..','..','..','..','apps','web','src','data','practice.ts'))
const workflowsMod = await import(path.join('..','..','..','..','apps','web','src','data','workflows.ts'))
const claimsMod = await import(path.join('..','..','..','..','apps','web','src','data','claimsData.ts'))
const kpiMod = await import(path.join('..','..','..','..','apps','web','src','data','kpiBreakdowns.ts'))

function write(name, value) {
  fs.writeFileSync(
    path.join(fixturesDir, name + '.json'),
    JSON.stringify(value, null, 2) + '\n'
  )
  console.log(' wrote', name + '.json')
}

write('practice', practiceMod.practice)
write('kpis', practiceMod.kpis)
write('providers', practiceMod.providers)
write('carrier_mix', practiceMod.carrierMix)
write('ar_aging', practiceMod.arAging)
write('carrier_ar', practiceMod.carrierAR)
write('stalled_claims', practiceMod.stalledClaims)
write('treatment_plans', practiceMod.treatmentPlans)
write('schedule_gaps', practiceMod.scheduleGaps)
write('proactive_cancellation', practiceMod.proactiveCancellation)
write('benchmarks', practiceMod.benchmarks)
write('sources', practiceMod.sources)
write('production_trend', practiceMod.productionTrend)
write('claims_pipeline', practiceMod.claimsPipeline)
write('claims_daily', practiceMod.claimsDaily)
write('carrier_claim_health', practiceMod.carrierClaimHealth)
write('today_schedule', practiceMod.todaySchedule)
write('tomorrow_schedule', practiceMod.tomorrowSchedule)

write('phone_calls', workflowsMod.phoneCalls)
write('phone_today_stats', workflowsMod.phoneTodayStats)
write('payroll_period', workflowsMod.currentPayrollPeriod)
write('inventory_items', workflowsMod.inventoryItems)
write('tomorrow_procedure_consumption', workflowsMod.tomorrowProcedureConsumption)
write('monthly_close', workflowsMod.mayClose)

write('needs_review_claims', claimsMod.needsReviewClaims)
write('auto_posted_claims', claimsMod.autoPostedClaims)

write('production_by_provider', kpiMod.productionByProvider)
write('production_by_category', kpiMod.productionByCategory)
write('collections_by_source', kpiMod.collectionsBySource)
write('collections_by_carrier', kpiMod.collectionsByCarrier)
write('new_patient_records', kpiMod.newPatientRecords)
write('hygiene_recall_list', kpiMod.hygieneRecallList)

console.log('done')
