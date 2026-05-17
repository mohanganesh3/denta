/**
 * practice.ts — Riverside Dental Group
 *
 * Single source of truth for the practice dataset. Every number the agent
 * cites must trace back to an object in this file.
 *
 * Three source systems simulated:
 *   • Dentrix     — clinical / PMS (appointments, treatment plans, claims, patients)
 *   • QuickBooks  — accounting (AR, revenue, overhead)
 *   • Gusto       — payroll (hours, rates)
 *
 * Headline KPIs are keyed to match trydenta.com homepage: Production $142k,
 * Collections $138k, New Patients 45 — so the briefing registers as familiar
 * on first glance.
 *
 * Metric lexicon follows trydenta.com/blog (Net Production per Exam,
 * Schedule Utilization, Hygiene Reappointment Rate, etc.) — not generic terms.
 */

export type DataSource = 'Dentrix' | 'QuickBooks' | 'Gusto'

export interface Practice {
  name: string
  locationLabel: string
  ops: number
  reportingMonth: string
  reportingDate: string
}

export interface Provider {
  id: string
  name: string
  role: 'Doctor' | 'Hygienist'
  weeklyHours: number
  hourlyRateGusto: number         // Gusto
  netProductionMTD: number        // Dentrix -> QuickBooks (cross-source)
  examsMTD: number                // Dentrix
  productionPerExam: number       // derived
  productionPerVisit: number      // derived
  payrollMTD: number              // Gusto
  payrollPctOfProduction: number  // derived: Gusto / QuickBooks
  payrollPctTarget: number
  note?: string
}

export interface CarrierMix {
  carrier: string
  sharePct: number
}

export interface ARBucket {
  bucket: '0-30 days' | '31-60 days' | '61-90 days' | '90+ days'
  amount: number
}

export interface CarrierAR {
  carrier: string
  current: number
  d31_60: number
  d61_90: number
  d90plus: number
  total: number
  flag?: 'pattern-match'
}

export interface StalledClaim {
  id: string
  patientDisplay: string          // masked last name: "Martinez, J."
  patientFirstName: string        // for outreach draft personalization
  cdtCode: string
  cdtDescription: string
  carrier: string
  amount: number
  daysOutstanding: number
  submittedOn: string
  missing: string[]               // what's blocking payment
  draftAppealLetter: string       // pre-drafted
}

export interface TreatmentPlanItem {
  id: string
  patientDisplay: string
  patientFirstName: string
  cdtCode: string
  cdtDescription: string
  chairMinutes: number
  feeEstimate: number
  acceptedOn: string
  carrier: string
}

export interface ScheduleGap {
  providerId: string
  date: string
  startTime: string
  endTime: string
  chairMinutes: number
  reason: string
}

export interface Benchmark {
  metric: string
  ourValue: number | string
  peerMedian: number | string
  topQuartile: number | string
  unit: 'currency' | 'percent' | 'number' | 'days'
  sampleSize: number              // # of practices in the anonymized cohort
  direction: 'higher-better' | 'lower-better'
}

export interface SourceStatus {
  source: DataSource
  label: string
  lastSyncMinutesAgo: number
  status: 'healthy'
}

// ═══════════════════════════════════════════════════════════════════
// PRACTICE
// ═══════════════════════════════════════════════════════════════════

export const practice: Practice = {
  name: 'Riverside Dental Group',
  locationLabel: 'Main Street · 1 of 1 locations',
  ops: 3,
  reportingMonth: 'May 2026 MTD',
  reportingDate: 'May 15, 2026',
}

// ═══════════════════════════════════════════════════════════════════
// HEADLINE KPIs
// Ordered by importance to morning briefing. Keyed to match Denta's
// homepage feature hero: Production $142k · Collections $138k · New Patients 45.
// ═══════════════════════════════════════════════════════════════════

export interface Kpi {
  id: string
  label: string
  value: string
  raw: number
  unit: 'currency' | 'percent' | 'number'
  source: DataSource
  moneyball?: boolean
  goal?: string
  delta?: { value: string; direction: 'up' | 'down' | 'flat'; vs: string }
  status: 'healthy' | 'watch' | 'flagged'
}

export const kpis: Kpi[] = [
  {
    id: 'gross-production',
    label: 'Gross Production',
    value: '$142,380',
    raw: 142380,
    unit: 'currency',
    source: 'Dentrix',
    goal: '$165,000',
    delta: { value: '86.3%', direction: 'flat', vs: 'goal' },
    status: 'watch',
  },
  {
    id: 'collections',
    label: 'Collections',
    value: '$138,200',
    raw: 138200,
    unit: 'currency',
    source: 'QuickBooks',
    delta: { value: '+2.4%', direction: 'up', vs: 'Apr MTD' },
    status: 'healthy',
  },
  {
    id: 'collection-rate',
    label: 'Collection Rate',
    value: '97.1%',
    raw: 97.1,
    unit: 'percent',
    source: 'QuickBooks',
    moneyball: true,
    goal: '98%+',
    delta: { value: '-0.3pt', direction: 'down', vs: 'Apr' },
    status: 'healthy',
  },
  {
    id: 'net-production-per-exam',
    label: 'Net Production per Exam',
    value: '$538',
    raw: 538,
    unit: 'currency',
    source: 'Dentrix',
    moneyball: true,
    delta: { value: '-$47', direction: 'down', vs: 'peer median $610' },
    status: 'watch',
  },
  {
    id: 'overhead-pct',
    label: 'Overhead % of Collections',
    value: '64%',
    raw: 64,
    unit: 'percent',
    source: 'QuickBooks',
    moneyball: true,
    goal: '≤ 60%',
    delta: { value: '+3pt', direction: 'up', vs: 'Apr' },
    status: 'watch',
  },
  {
    id: 'hygiene-reappt',
    label: 'Hygiene Reappointment Rate',
    value: '68%',
    raw: 68,
    unit: 'percent',
    source: 'Dentrix',
    moneyball: true,
    goal: '85%+',
    delta: { value: '-6pt', direction: 'down', vs: 'Apr' },
    status: 'flagged',
  },
  {
    id: 'schedule-utilization',
    label: 'Schedule Utilization',
    value: '82%',
    raw: 82,
    unit: 'percent',
    source: 'Dentrix',
    goal: '85%+',
    delta: { value: '-3pt', direction: 'down', vs: 'Apr' },
    status: 'watch',
  },
  {
    id: 'new-patients',
    label: 'New Patient Count',
    value: '45',
    raw: 45,
    unit: 'number',
    source: 'Dentrix',
    delta: { value: '+4', direction: 'up', vs: 'Apr MTD' },
    status: 'healthy',
  },
  {
    id: 'case-acceptance',
    label: 'Case Acceptance Rate',
    value: '61%',
    raw: 61,
    unit: 'percent',
    source: 'Dentrix',
    goal: '78%',
    delta: { value: '+2pt', direction: 'up', vs: 'Apr' },
    status: 'watch',
  },
  {
    id: 'active-patients',
    label: 'Active Patient Count',
    value: '2,847',
    raw: 2847,
    unit: 'number',
    source: 'Dentrix',
    delta: { value: '+12', direction: 'up', vs: 'Apr' },
    status: 'healthy',
  },
]

// ═══════════════════════════════════════════════════════════════════
// PROVIDERS — using Denta's homepage example names (Patel, Kim, Torres,
// Adams), with Dr. Chen added as lead. Jack will recognize three of
// these names from his own marketing.
// ═══════════════════════════════════════════════════════════════════

export const providers: Provider[] = [
  {
    id: 'dr-chen',
    name: 'Dr. Sarah Chen',
    role: 'Doctor',
    weeklyHours: 38,
    hourlyRateGusto: 165,
    netProductionMTD: 64820,
    examsMTD: 95,
    productionPerExam: 682,
    productionPerVisit: 410,
    payrollMTD: 17710,
    payrollPctOfProduction: 27.3,
    payrollPctTarget: 28,
    note: 'Restorative and crown-and-bridge lead. On target.',
  },
  {
    id: 'dr-patel',
    name: 'Dr. Raj Patel',
    role: 'Doctor',
    weeklyHours: 34,
    hourlyRateGusto: 125,
    netProductionMTD: 32450,
    examsMTD: 79,
    productionPerExam: 412,
    productionPerVisit: 298,
    payrollMTD: 11050,
    payrollPctOfProduction: 34.1,
    payrollPctTarget: 28,
    note: 'Net Production per Exam $270 below peers. Three unfilled restorative slots this week.',
  },
  {
    id: 'hyg-kim',
    name: 'Sarah Kim',
    role: 'Hygienist',
    weeklyHours: 32,
    hourlyRateGusto: 54,
    netProductionMTD: 18940,
    examsMTD: 62,
    productionPerExam: 540,
    productionPerVisit: 215,
    payrollMTD: 7128,
    payrollPctOfProduction: 37.6,
    payrollPctTarget: 33,
    note: 'Reappointment rate 71% — above practice avg. Payroll ratio elevated due to unfilled chair.',
  },
  {
    id: 'hyg-torres',
    name: 'Mike Torres',
    role: 'Hygienist',
    weeklyHours: 28,
    hourlyRateGusto: 52,
    netProductionMTD: 12730,
    examsMTD: 48,
    productionPerExam: 415,
    productionPerVisit: 198,
    payrollMTD: 5824,
    payrollPctOfProduction: 45.8,
    payrollPctTarget: 33,
    note: 'Reappointment rate 61% — below practice avg. Primary driver of hygiene recall drop.',
  },
]

// ═══════════════════════════════════════════════════════════════════
// INSURANCE MIX (Dentrix)
// ═══════════════════════════════════════════════════════════════════

export const carrierMix: CarrierMix[] = [
  { carrier: 'Delta Dental PPO', sharePct: 38 },
  { carrier: 'Cigna DPPO',       sharePct: 24 },
  { carrier: 'MetLife',          sharePct: 18 },
  { carrier: 'Aetna Dental',     sharePct: 12 },
  { carrier: 'Fee-for-service',  sharePct: 8 },
]

// ═══════════════════════════════════════════════════════════════════
// AR AGING (QuickBooks × Dentrix)
// ═══════════════════════════════════════════════════════════════════

export const arAging: ARBucket[] = [
  { bucket: '0-30 days',  amount: 24610 },
  { bucket: '31-60 days', amount:  8420 },
  { bucket: '61-90 days', amount:  2630 },
  { bucket: '90+ days',   amount:  7540 }, // flagged
]

export const arTotal = arAging.reduce((s, b) => s + b.amount, 0) // 43,200

export const carrierAR: CarrierAR[] = [
  { carrier: 'Delta Dental PPO', current:  9420, d31_60: 3180, d61_90:  920, d90plus: 4890, total: 18410, flag: 'pattern-match' },
  { carrier: 'Cigna DPPO',       current:  6110, d31_60: 2240, d61_90:  680, d90plus: 1220, total: 10250 },
  { carrier: 'MetLife',          current:  4830, d31_60: 1610, d61_90:  540, d90plus:  820, total:  7800 },
  { carrier: 'Aetna Dental',     current:  2810, d31_60:  980, d61_90:  320, d90plus:  410, total:  4520 },
  { carrier: 'Other',            current:  1440, d31_60:  410, d61_90:  170, d90plus:  200, total:  2220 },
]

// ═══════════════════════════════════════════════════════════════════
// STALLED CLAIMS — the Delta Dental + D2740 + missing pre-auth pattern
// (real, extremely common problem — Jack will recognize it instantly)
// ═══════════════════════════════════════════════════════════════════

export const stalledClaims: StalledClaim[] = [
  {
    id: 'clm-8841',
    patientDisplay: 'Martinez, J.',
    patientFirstName: 'Jordan',
    cdtCode: 'D2740',
    cdtDescription: 'Crown — porcelain/ceramic',
    carrier: 'Delta Dental PPO',
    amount: 2450,
    daysOutstanding: 72,
    submittedOn: 'Mar 2, 2026',
    missing: ['Pre-authorization documentation', 'Periapical radiograph', 'Narrative of medical necessity'],
    draftAppealLetter:
      'To: Delta Dental PPO Claims Review\nRe: Claim #DDP-2026-8841 · Patient J. Martinez · DOS 03/02/2026\n\nPlease hold this appeal for review before submission. The claim is for CDT D2740 (porcelain crown, tooth #14), but the packet is not complete yet: pre-authorization documentation, current periapical radiograph, and a medical-necessity narrative are still required.\n\nWhen the missing files are attached, the narrative should emphasize the tooth\'s restorative history (prior MOD amalgam, 2019), remaining-structure risk, and why full coverage is clinically indicated instead of another direct restoration. Do not submit until the documentation checklist is complete.\n\nThank you,\nBilling Team · Riverside Dental Group',
  },
  {
    id: 'clm-8856',
    patientDisplay: 'Thompson, R.',
    patientFirstName: 'Rachel',
    cdtCode: 'D2740',
    cdtDescription: 'Crown — porcelain/ceramic',
    carrier: 'Delta Dental PPO',
    amount: 1340,
    daysOutstanding: 69,
    submittedOn: 'Mar 5, 2026',
    missing: ['Pre-authorization documentation', 'Narrative of medical necessity'],
    draftAppealLetter:
      'To: Delta Dental PPO Claims Review\nRe: Claim #DDP-2026-8856 · Patient R. Thompson · DOS 03/05/2026\n\nPlease hold this appeal for review before submission. The claim is for CDT D2740 (porcelain crown, tooth #19), but pre-authorization documentation and a medical-necessity narrative are still required.\n\nWhen the missing files are attached, the narrative should emphasize the fractured lingual cusp, failing DO composite, and why full-coverage restoration is the conservative next step. Do not submit until the documentation checklist is complete.\n\nThank you,\nBilling Team · Riverside Dental Group',
  },
  {
    id: 'clm-8878',
    patientDisplay: 'Williams, K.',
    patientFirstName: 'Kai',
    cdtCode: 'D2740',
    cdtDescription: 'Crown — porcelain/ceramic',
    carrier: 'Delta Dental PPO',
    amount: 1100,
    daysOutstanding: 67,
    submittedOn: 'Mar 7, 2026',
    missing: ['Pre-authorization documentation', 'Periapical radiograph'],
    draftAppealLetter:
      'To: Delta Dental PPO Claims Review\nRe: Claim #DDP-2026-8878 · Patient K. Williams · DOS 03/07/2026\n\nPlease hold this appeal for review before submission. The claim is for CDT D2740 (porcelain crown, tooth #30), but pre-authorization documentation and a current periapical radiograph are still required.\n\nWhen the missing files are attached, the narrative should emphasize extensive decay, cuspal fracture risk, existing large amalgam, and why full coverage is medically necessary. Do not submit until the documentation checklist is complete.\n\nThank you,\nBilling Team · Riverside Dental Group',
  },
]

export const stalledClaimsTotal = stalledClaims.reduce((s, c) => s + c.amount, 0) // $4,890

// ═══════════════════════════════════════════════════════════════════
// UNSCHEDULED TREATMENT PLANS (14 total, grouped by procedure)
// ═══════════════════════════════════════════════════════════════════

export const treatmentPlans: TreatmentPlanItem[] = [
  { id: 'tx-101', patientDisplay: 'Nguyen, A.',  patientFirstName: 'Anh',     cdtCode: 'D2740', cdtDescription: 'Crown — porcelain/ceramic',    chairMinutes: 90, feeEstimate: 1580, acceptedOn: 'Apr 28, 2026', carrier: 'Delta Dental PPO' },
  { id: 'tx-102', patientDisplay: 'Park, D.',    patientFirstName: 'Daniel',  cdtCode: 'D2740', cdtDescription: 'Crown — porcelain/ceramic',    chairMinutes: 90, feeEstimate: 1620, acceptedOn: 'May 01, 2026', carrier: 'Cigna DPPO'       },
  { id: 'tx-103', patientDisplay: 'Singh, P.',   patientFirstName: 'Priya',   cdtCode: 'D2750', cdtDescription: 'Crown — porcelain fused to high noble metal', chairMinutes: 90, feeEstimate: 1380, acceptedOn: 'Apr 30, 2026', carrier: 'MetLife'         },
  { id: 'tx-104', patientDisplay: 'Brown, M.',   patientFirstName: 'Marcus',  cdtCode: 'D3330', cdtDescription: 'Molar endodontic treatment',    chairMinutes: 90, feeEstimate: 1240, acceptedOn: 'May 02, 2026', carrier: 'Delta Dental PPO' },
  { id: 'tx-105', patientDisplay: 'Davis, L.',   patientFirstName: 'Lena',    cdtCode: 'D4341', cdtDescription: 'Periodontal scaling/root planing', chairMinutes: 60, feeEstimate:  620, acceptedOn: 'May 05, 2026', carrier: 'Aetna Dental'     },
  { id: 'tx-106', patientDisplay: 'Wilson, T.',  patientFirstName: 'Theo',    cdtCode: 'D4341', cdtDescription: 'Periodontal scaling/root planing', chairMinutes: 60, feeEstimate:  640, acceptedOn: 'May 06, 2026', carrier: 'Cigna DPPO'       },
  { id: 'tx-107', patientDisplay: 'Garcia, I.',  patientFirstName: 'Isabella',cdtCode: 'D2391', cdtDescription: 'Composite (1 surface, posterior)',  chairMinutes: 45, feeEstimate:  290, acceptedOn: 'May 07, 2026', carrier: 'MetLife'         },
  { id: 'tx-108', patientDisplay: 'Lee, S.',     patientFirstName: 'Simon',   cdtCode: 'D2391', cdtDescription: 'Composite (1 surface, posterior)',  chairMinutes: 45, feeEstimate:  285, acceptedOn: 'May 08, 2026', carrier: 'FFS'              },
  { id: 'tx-109', patientDisplay: 'Okafor, C.',  patientFirstName: 'Chidi',   cdtCode: 'D6010', cdtDescription: 'Implant placement',             chairMinutes: 120,feeEstimate: 2640, acceptedOn: 'Apr 22, 2026', carrier: 'FFS'              },
  { id: 'tx-110', patientDisplay: 'Hassan, R.',  patientFirstName: 'Rania',   cdtCode: 'D2750', cdtDescription: 'Crown — porcelain fused to high noble metal', chairMinutes: 90, feeEstimate: 1410, acceptedOn: 'May 09, 2026', carrier: 'Cigna DPPO'       },
  { id: 'tx-111', patientDisplay: 'Rivera, J.',  patientFirstName: 'Javier',  cdtCode: 'D3310', cdtDescription: 'Endodontic therapy — anterior', chairMinutes: 75, feeEstimate:  920, acceptedOn: 'May 10, 2026', carrier: 'Delta Dental PPO' },
  { id: 'tx-112', patientDisplay: 'Cohen, E.',   patientFirstName: 'Eli',     cdtCode: 'D2950', cdtDescription: 'Core buildup',                  chairMinutes: 45, feeEstimate:  340, acceptedOn: 'May 11, 2026', carrier: 'Aetna Dental'     },
  { id: 'tx-113', patientDisplay: 'Petrov, A.',  patientFirstName: 'Anastasia',cdtCode:'D2740', cdtDescription: 'Crown — porcelain/ceramic',    chairMinutes: 90, feeEstimate: 1550, acceptedOn: 'May 11, 2026', carrier: 'Delta Dental PPO' },
  { id: 'tx-114', patientDisplay: 'Johnson, K.', patientFirstName: 'Kenji',   cdtCode: 'D4910', cdtDescription: 'Perio maintenance',             chairMinutes: 60, feeEstimate:  380, acceptedOn: 'May 12, 2026', carrier: 'MetLife'         },
]

export const treatmentPlansTotal = treatmentPlans.reduce((s, t) => s + t.feeEstimate, 0)

// Matches tomorrow's 2-4 PM schedule gap (120 min, Dr. Patel, restorative-capable chair)
export const tomorrowMatchedTxIds = ['tx-114', 'tx-112', 'tx-113']
export const tomorrowEstimatedRecoveredProduction = 380 + 340 + 1550 // $2,270

// ═══════════════════════════════════════════════════════════════════
// SCHEDULE GAPS
// ═══════════════════════════════════════════════════════════════════

export const scheduleGaps: ScheduleGap[] = [
  { providerId: 'dr-patel', date: 'May 16, 2026 (tomorrow)', startTime: '2:00 PM', endTime: '4:00 PM', chairMinutes: 120, reason: 'Two restorative slots opened — earlier cancellations' },
  { providerId: 'dr-patel', date: 'May 18, 2026',            startTime: '10:00 AM',endTime: '11:30 AM',chairMinutes:  90, reason: 'Unfilled slot — treatment-plan capacity' },
  { providerId: 'hyg-torres',date:'May 16, 2026 (tomorrow)', startTime: '3:00 PM', endTime: '4:00 PM', chairMinutes:  60, reason: 'Hygiene reappointment no-show' },
]

// The Turn-6 proactive event: a brand-new cancellation that fires after demo idle.
export const proactiveCancellation: ScheduleGap = {
  providerId: 'dr-patel',
  date: 'May 16, 2026 (tomorrow)',
  startTime: '2:00 PM',
  endTime: '4:00 PM',
  chairMinutes: 120,
  reason: 'Two restorative slots opened — earlier cancellations',
}

// Three accepted plans individually fit the 120-minute cancellation. First acceptance gets the slot.
export const proactiveMatchedTxIds = ['tx-114', 'tx-112', 'tx-113']

// ═══════════════════════════════════════════════════════════════════
// PEER BENCHMARKS — Denta's moat. Simulated anonymized cohort of
// similar multi-provider GPs on the Denta Pro tier.
// ═══════════════════════════════════════════════════════════════════

export const benchmarkCohortSize = 42

export const benchmarks: Benchmark[] = [
  { metric: 'Net Production per Exam',          ourValue: 538,  peerMedian: 610,  topQuartile: 695,  unit: 'currency', sampleSize: 42, direction: 'higher-better' },
  { metric: 'Overhead % of Collections',        ourValue: 64,   peerMedian: 59,   topQuartile: 55,   unit: 'percent',  sampleSize: 42, direction: 'lower-better' },
  { metric: 'Collection Rate',                  ourValue: 96.8, peerMedian: 97.1, topQuartile: 98.4, unit: 'percent',  sampleSize: 42, direction: 'higher-better' },
  { metric: 'Hygiene Reappointment Rate',       ourValue: 68,   peerMedian: 79,   topQuartile: 86,   unit: 'percent',  sampleSize: 42, direction: 'higher-better' },
  { metric: 'Schedule Utilization',             ourValue: 82,   peerMedian: 85,   topQuartile: 91,   unit: 'percent',  sampleSize: 42, direction: 'higher-better' },
  { metric: 'Case Acceptance Rate',             ourValue: 61,   peerMedian: 68,   topQuartile: 78,   unit: 'percent',  sampleSize: 42, direction: 'higher-better' },
  { metric: 'AR > 90 days (% of total AR)',     ourValue: 17.4, peerMedian: 8.5,  topQuartile: 4.2,  unit: 'percent',  sampleSize: 42, direction: 'lower-better' },
]

// ═══════════════════════════════════════════════════════════════════
// SOURCE SYNC STATUS
// ═══════════════════════════════════════════════════════════════════

export const sources: SourceStatus[] = [
  { source: 'Dentrix',    label: 'Clinical',   lastSyncMinutesAgo: 2, status: 'healthy' },
  { source: 'QuickBooks', label: 'Accounting', lastSyncMinutesAgo: 1, status: 'healthy' },
  { source: 'Gusto',      label: 'Payroll',    lastSyncMinutesAgo: 5, status: 'healthy' },
]

// ═══════════════════════════════════════════════════════════════════
// ROADMAP CAPABILITIES — maps Jack's email pipeline word-for-word
// ═══════════════════════════════════════════════════════════════════

export const autonomousCapabilities: string[] = [
  'KPI monitoring across Dentrix, QuickBooks, Gusto',
  'Anomaly detection against peer benchmarks',
  'AR aging analysis by carrier and CDT code',
  'Provider scorecards and Net Production per Exam',
  'Schedule-gap ↔ unscheduled treatment-plan matching',
  'Payroll % of production synthesis',
]

export const needsApprovalCapabilities: string[] = [
  'Release flagged insurance claims or claim exceptions',
  'Send patient communications',
  'Modify the schedule',
  'Run payroll',
  'Close a task',
]

export const roadmapCapabilities: string[] = [
  'Automated scheduling',
  'Inventory management',
  'Outbound phone · rescheduling',
  'Inbound phone · booking',
  'Automated payroll',
  'Accounting-ready reports',
]

// ═══════════════════════════════════════════════════════════════════
// PRODUCTION TREND — last 14 business days, daily net production
// (Dentrix × QuickBooks join)
// ═══════════════════════════════════════════════════════════════════

export interface TrendPoint {
  date: string       // 'May 1', 'May 2', etc.
  iso: string        // '2026-05-01'
  production: number
  collections: number
  newPatients: number
}

export const productionTrend: TrendPoint[] = [
  { date: 'Apr 28', iso: '2026-04-28', production: 13840, collections: 13210, newPatients: 3 },
  { date: 'Apr 29', iso: '2026-04-29', production: 14920, collections: 14105, newPatients: 4 },
  { date: 'Apr 30', iso: '2026-04-30', production: 13290, collections: 12980, newPatients: 2 },
  { date: 'May 1',  iso: '2026-05-01', production: 15180, collections: 14690, newPatients: 5 },
  { date: 'May 2',  iso: '2026-05-02', production:  9240, collections:  8910, newPatients: 2 },
  { date: 'May 4',  iso: '2026-05-04', production: 14120, collections: 13780, newPatients: 4 },
  { date: 'May 5',  iso: '2026-05-05', production: 15490, collections: 14920, newPatients: 5 },
  { date: 'May 6',  iso: '2026-05-06', production: 14260, collections: 13845, newPatients: 3 },
  { date: 'May 7',  iso: '2026-05-07', production: 13710, collections: 13410, newPatients: 4 },
  { date: 'May 8',  iso: '2026-05-08', production: 14480, collections: 14190, newPatients: 4 },
  { date: 'May 11', iso: '2026-05-11', production: 14890, collections: 14520, newPatients: 5 },
  { date: 'May 12', iso: '2026-05-12', production: 13540, collections: 13180, newPatients: 3 },
  { date: 'May 14', iso: '2026-05-14', production: 14050, collections: 13690, newPatients: 4 },
  { date: 'May 15', iso: '2026-05-15', production:  9820, collections:  0,     newPatients: 0 }, // partial / projection
]

// ═══════════════════════════════════════════════════════════════════
// CLAIMS PIPELINE HEALTH — the feature Jack's team is actively building
// Auto-post rate, review queue, flag queue. This is the centerpiece of
// the "automatically posting insurance claims" story.
// ═══════════════════════════════════════════════════════════════════

export interface ClaimsPipeline {
  submittedMTD: number        // total claims submitted this month
  autoPosted: number          // clean claims posted via configured straight-through rules
  needsReview: number         // AI prepared, waiting for human approval
  flagged: number             // AI couldn't process (missing info, denials)
  paidMTD: number             // payments posted back via ERA
  avgDaysToPayment: number    // A/R days-sales-outstanding style
  autoPostRate: number        // 0-100
}

export const claimsPipeline: ClaimsPipeline = {
  submittedMTD: 147,
  autoPosted: 112,
  needsReview: 23,
  flagged: 12,
  paidMTD: 128,
  avgDaysToPayment: 22,
  autoPostRate: 76.2,
}

// Last 30 days of daily claim activity, for the mini bar chart on the Claims page
export interface ClaimsDailyPoint {
  date: string
  submitted: number
  autoPosted: number
  flagged: number
}

export const claimsDaily: ClaimsDailyPoint[] = [
  { date: 'Apr 14', submitted: 7,  autoPosted: 5, flagged: 0 },
  { date: 'Apr 15', submitted: 8,  autoPosted: 6, flagged: 1 },
  { date: 'Apr 16', submitted: 6,  autoPosted: 5, flagged: 0 },
  { date: 'Apr 17', submitted: 9,  autoPosted: 7, flagged: 1 },
  { date: 'Apr 18', submitted: 5,  autoPosted: 4, flagged: 0 },
  { date: 'Apr 21', submitted: 8,  autoPosted: 6, flagged: 1 },
  { date: 'Apr 22', submitted: 9,  autoPosted: 7, flagged: 0 },
  { date: 'Apr 23', submitted: 7,  autoPosted: 5, flagged: 1 },
  { date: 'Apr 24', submitted: 10, autoPosted: 8, flagged: 1 },
  { date: 'Apr 25', submitted: 6,  autoPosted: 5, flagged: 0 },
  { date: 'Apr 28', submitted: 8,  autoPosted: 6, flagged: 1 },
  { date: 'Apr 29', submitted: 9,  autoPosted: 7, flagged: 0 },
  { date: 'Apr 30', submitted: 7,  autoPosted: 6, flagged: 0 },
  { date: 'May 1',  submitted: 10, autoPosted: 8, flagged: 1 },
  { date: 'May 2',  submitted: 5,  autoPosted: 4, flagged: 0 },
  { date: 'May 5',  submitted: 9,  autoPosted: 7, flagged: 1 },
  { date: 'May 6',  submitted: 8,  autoPosted: 6, flagged: 1 },
  { date: 'May 7',  submitted: 7,  autoPosted: 6, flagged: 0 },
  { date: 'May 8',  submitted: 10, autoPosted: 8, flagged: 1 },
  { date: 'May 9',  submitted: 6,  autoPosted: 5, flagged: 0 },
  { date: 'May 11', submitted: 9,  autoPosted: 7, flagged: 1 },
  { date: 'May 12', submitted: 8,  autoPosted: 6, flagged: 1 },
  { date: 'May 15', submitted: 7,  autoPosted: 5, flagged: 1 },
]

// ═══════════════════════════════════════════════════════════════════
// CLAIMS BY CARRIER — auto-post rate per payer. Not all carriers
// accept the same EDI attachments; Delta + Cigna are the best-supported.
// ═══════════════════════════════════════════════════════════════════

export interface CarrierClaimHealth {
  carrier: string
  submittedMTD: number
  autoPostRate: number
  avgDaysToPayment: number
  denialRate: number
}

export const carrierClaimHealth: CarrierClaimHealth[] = [
  { carrier: 'Delta Dental PPO', submittedMTD: 56, autoPostRate: 82, avgDaysToPayment: 19, denialRate: 11 },
  { carrier: 'Cigna DPPO',       submittedMTD: 35, autoPostRate: 79, avgDaysToPayment: 21, denialRate:  8 },
  { carrier: 'MetLife',          submittedMTD: 27, autoPostRate: 74, avgDaysToPayment: 24, denialRate:  9 },
  { carrier: 'Aetna Dental',     submittedMTD: 18, autoPostRate: 68, avgDaysToPayment: 28, denialRate: 14 },
  { carrier: 'Other',            submittedMTD: 11, autoPostRate: 54, avgDaysToPayment: 31, denialRate: 18 },
]

// ═══════════════════════════════════════════════════════════════════
// TODAY'S SCHEDULE SNAPSHOT (Dentrix)
// ═══════════════════════════════════════════════════════════════════

export interface ScheduleSnapshot {
  date: string
  totalAppointments: number
  completed: number
  inChair: number
  upcoming: number
  cancellations: number
  openSlots: number
  fillRate: number
}

export const todaySchedule: ScheduleSnapshot = {
  date: 'Today · May 15, 2026',
  totalAppointments: 34,
  completed: 21,
  inChair: 3,
  upcoming: 10,
  cancellations: 2,
  openSlots: 1,
  fillRate: 94,
}

export const tomorrowSchedule: ScheduleSnapshot = {
  date: 'Tomorrow · May 16, 2026',
  totalAppointments: 28,
  completed: 0,
  inChair: 0,
  upcoming: 28,
  cancellations: 0,
  openSlots: 4, // the 2-4 PM Dr. Patel gap + one 60-min + the proactive cancellation later
  fillRate: 82,
}

// ═══════════════════════════════════════════════════════════════════
// DERIVED HELPERS
// ═══════════════════════════════════════════════════════════════════

export function getMoneyballKpis(): Kpi[] {
  return kpis.filter(k => k.moneyball)
}

export function getProviderById(id: string): Provider | undefined {
  return providers.find(p => p.id === id)
}

export function getTreatmentPlansByIds(ids: string[]): TreatmentPlanItem[] {
  return ids.map(id => treatmentPlans.find(t => t.id === id)!).filter(Boolean)
}

export function formatCurrency(n: number): string {
  return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

export function formatPercent(n: number, decimals = 1): string {
  return n.toFixed(decimals) + '%'
}
