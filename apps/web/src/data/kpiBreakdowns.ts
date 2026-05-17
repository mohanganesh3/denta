/**
 * kpiBreakdowns.ts — Individual transaction/item data backing the
 * KPI aggregates shown in KpiHero widgets.
 *
 * Production ($142,380), Collections ($138,200), New Patients (45)
 * each get a drill-down breakdown for the chat rich cards.
 */

// ═══════════════════════════════════════════════════════════════════
// PRODUCTION BREAKDOWN — daily production by provider and procedure
// ═══════════════════════════════════════════════════════════════════

export interface ProductionByProvider {
  providerId: string
  providerName: string
  role: 'Doctor' | 'Hygienist'
  production: number
  procedureCount: number
  topProcedures: Array<{ cdtCode: string; description: string; count: number; total: number }>
}

export const productionByProvider: ProductionByProvider[] = [
  {
    providerId: 'dr-chen',
    providerName: 'Dr. Sarah Chen',
    role: 'Doctor',
    production: 64820,
    procedureCount: 95,
    topProcedures: [
      { cdtCode: 'D2740', description: 'Crown — porcelain/ceramic', count: 18, total: 28440 },
      { cdtCode: 'D2750', description: 'Crown — porcelain fused to high noble metal', count: 8, total: 11040 },
      { cdtCode: 'D3330', description: 'Molar endodontic treatment', count: 5, total: 6200 },
      { cdtCode: 'D2391', description: 'Composite (1 surface, posterior)', count: 22, total: 6380 },
      { cdtCode: 'D0120', description: 'Periodic oral evaluation', count: 42, total: 2730 },
    ],
  },
  {
    providerId: 'dr-patel',
    providerName: 'Dr. Raj Patel',
    role: 'Doctor',
    production: 32450,
    procedureCount: 79,
    topProcedures: [
      { cdtCode: 'D2740', description: 'Crown — porcelain/ceramic', count: 8, total: 12640 },
      { cdtCode: 'D2391', description: 'Composite (1 surface, posterior)', count: 18, total: 5220 },
      { cdtCode: 'D7140', description: 'Extraction — erupted tooth', count: 6, total: 1290 },
      { cdtCode: 'D2950', description: 'Core buildup', count: 5, total: 1650 },
      { cdtCode: 'D0120', description: 'Periodic oral evaluation', count: 35, total: 2275 },
    ],
  },
  {
    providerId: 'hyg-kim',
    providerName: 'Sarah Kim',
    role: 'Hygienist',
    production: 18940,
    procedureCount: 62,
    topProcedures: [
      { cdtCode: 'D1110', description: 'Adult prophylaxis', count: 38, total: 5130 },
      { cdtCode: 'D4341', description: 'Periodontal scaling/root planing', count: 8, total: 4960 },
      { cdtCode: 'D4910', description: 'Perio maintenance', count: 6, total: 2280 },
      { cdtCode: 'D0274', description: 'Bitewing radiographs — four films', count: 32, total: 2240 },
      { cdtCode: 'D1208', description: 'Topical fluoride application', count: 28, total: 980 },
    ],
  },
  {
    providerId: 'hyg-torres',
    providerName: 'Mike Torres',
    role: 'Hygienist',
    production: 12730,
    procedureCount: 48,
    topProcedures: [
      { cdtCode: 'D1110', description: 'Adult prophylaxis', count: 28, total: 3780 },
      { cdtCode: 'D4341', description: 'Periodontal scaling/root planing', count: 5, total: 3100 },
      { cdtCode: 'D4910', description: 'Perio maintenance', count: 4, total: 1520 },
      { cdtCode: 'D0274', description: 'Bitewing radiographs — four films', count: 24, total: 1680 },
      { cdtCode: 'D1208', description: 'Topical fluoride application', count: 20, total: 700 },
    ],
  },
]

// Verify total matches KPI: 64820 + 32450 + 18940 + 12730 = 128,940
// Note: This is provider-attributable production. The $142,380 gross
// also includes admin-submitted diagnostic procedures and lab work.
export const providerProductionTotal = productionByProvider.reduce((s, p) => s + p.production, 0)

export interface ProductionByCategory {
  category: string
  amount: number
  pctOfTotal: number
  procedureCount: number
}

export const productionByCategory: ProductionByCategory[] = [
  { category: 'Restorative', amount: 65370, pctOfTotal: 45.9, procedureCount: 79 },
  { category: 'Preventive', amount: 24850, pctOfTotal: 17.5, procedureCount: 152 },
  { category: 'Endodontic', amount: 12420, pctOfTotal: 8.7, procedureCount: 10 },
  { category: 'Periodontic', amount: 11860, pctOfTotal: 8.3, procedureCount: 23 },
  { category: 'Diagnostic', amount: 14280, pctOfTotal: 10.0, procedureCount: 165 },
  { category: 'Oral Surgery', amount: 6140, pctOfTotal: 4.3, procedureCount: 12 },
  { category: 'Prosthodontic', amount: 4820, pctOfTotal: 3.4, procedureCount: 6 },
  { category: 'Other', amount: 2640, pctOfTotal: 1.9, procedureCount: 8 },
]

// ═══════════════════════════════════════════════════════════════════
// COLLECTIONS BREAKDOWN — by source and carrier
// ═══════════════════════════════════════════════════════════════════

export interface CollectionsBySource {
  source: 'Insurance payment' | 'Patient payment' | 'Write-off applied'
  amount: number
  pctOfTotal: number
  transactionCount: number
}

export const collectionsBySource: CollectionsBySource[] = [
  { source: 'Insurance payment', amount: 108720, pctOfTotal: 78.7, transactionCount: 128 },
  { source: 'Patient payment', amount: 29480, pctOfTotal: 21.3, transactionCount: 94 },
  { source: 'Write-off applied', amount: -4100, pctOfTotal: 0, transactionCount: 18 },
]

export interface CollectionsByCarrier {
  carrier: string
  collected: number
  outstanding: number
  avgDaysToPayment: number
  claimCount: number
}

export const collectionsByCarrier: CollectionsByCarrier[] = [
  { carrier: 'Delta Dental PPO', collected: 42180, outstanding: 18410, avgDaysToPayment: 19, claimCount: 56 },
  { carrier: 'Cigna DPPO', collected: 28340, outstanding: 10250, avgDaysToPayment: 21, claimCount: 35 },
  { carrier: 'MetLife', collected: 20680, outstanding: 7800, avgDaysToPayment: 24, claimCount: 27 },
  { carrier: 'Aetna Dental', collected: 12290, outstanding: 4520, avgDaysToPayment: 28, claimCount: 18 },
  { carrier: 'FFS / Self-pay', collected: 5230, outstanding: 2220, avgDaysToPayment: 8, claimCount: 11 },
]

// ═══════════════════════════════════════════════════════════════════
// NEW PATIENTS BREAKDOWN — 45 patients this month
// ═══════════════════════════════════════════════════════════════════

export type ReferralSource = 'Google search' | 'Patient referral' | 'Insurance directory' | 'Social media' | 'Walk-in' | 'Dental society'

export interface NewPatientRecord {
  id: string
  patientDisplay: string
  date: string
  source: ReferralSource
  referredBy?: string
  insuranceCarrier: string
  treatmentAccepted: boolean
  firstVisitProduction: number
  scheduledNextVisit: boolean
}

// Generate 45 realistic new patients
function generateNewPatients(): NewPatientRecord[] {
  const sources: Array<{ source: ReferralSource; weight: number }> = [
    { source: 'Google search', weight: 0.35 },
    { source: 'Patient referral', weight: 0.28 },
    { source: 'Insurance directory', weight: 0.18 },
    { source: 'Social media', weight: 0.10 },
    { source: 'Walk-in', weight: 0.06 },
    { source: 'Dental society', weight: 0.03 },
  ]

  const carriers = ['Delta Dental PPO', 'Cigna DPPO', 'MetLife', 'Aetna Dental', 'FFS']
  const carrierW = [0.36, 0.22, 0.20, 0.14, 0.08]
  const lastNames = [
    'Abbott', 'Baxter', 'Chang', 'Doyle', 'Espinoza', 'Franco', 'Gill', 'Hart', 'Ingle', 'Joshi',
    'Keller', 'Lund', 'Marsh', 'Norris', 'Olson', 'Palmer', 'Quinn', 'Russo', 'Silva', 'Tucker',
    'Unger', 'Vega', 'Watts', 'Xiong', 'York', 'Zane', 'Amari', 'Bello', 'Cortez', 'Dang',
    'Ewing', 'Fields', 'Gupta', 'Ho', 'Irwin', 'Jules', 'Kraft', 'Logan', 'Malik', 'Novak',
    'Odom', 'Paz', 'Ramirez', 'Soto', 'Tang',
  ]

  let seed = 137
  const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }

  return lastNames.map((last, i) => {
    const firstInit = String.fromCharCode(65 + Math.floor(rng() * 26))
    const day = 1 + Math.floor(rng() * 15) // May 1-15
    const r1 = rng()
    let srcIdx = 0
    let cum = 0
    for (let j = 0; j < sources.length; j++) { cum += sources[j].weight; if (r1 < cum) { srcIdx = j; break } }

    const r2 = rng()
    let carIdx = 0
    cum = 0
    for (let j = 0; j < carrierW.length; j++) { cum += carrierW[j]; if (r2 < cum) { carIdx = j; break } }

    const accepted = rng() < 0.61 // matches case acceptance rate
    const firstVisit = 85 + Math.floor(rng() * 280) // $85-$365

    return {
      id: `np-${String(i + 1).padStart(3, '0')}`,
      patientDisplay: `${last}, ${firstInit}.`,
      date: `May ${day}, 2026`,
      source: sources[srcIdx].source,
      referredBy: sources[srcIdx].source === 'Patient referral' ? lastNames[(i + 7) % lastNames.length] + ' family' : undefined,
      insuranceCarrier: carriers[carIdx],
      treatmentAccepted: accepted,
      firstVisitProduction: firstVisit,
      scheduledNextVisit: rng() < 0.72,
    }
  })
}

export const newPatientRecords = generateNewPatients()

export interface NewPatientsBySource {
  source: ReferralSource
  count: number
  accepted: number
  avgFirstVisit: number
}

export function getNewPatientsBySource(): NewPatientsBySource[] {
  const map: Record<string, { count: number; accepted: number; totalFirstVisit: number }> = {}
  for (const p of newPatientRecords) {
    if (!map[p.source]) map[p.source] = { count: 0, accepted: 0, totalFirstVisit: 0 }
    map[p.source].count++
    if (p.treatmentAccepted) map[p.source].accepted++
    map[p.source].totalFirstVisit += p.firstVisitProduction
  }
  return Object.entries(map)
    .map(([source, data]) => ({
      source: source as ReferralSource,
      count: data.count,
      accepted: data.accepted,
      avgFirstVisit: Math.round(data.totalFirstVisit / data.count),
    }))
    .sort((a, b) => b.count - a.count)
}

// ═══════════════════════════════════════════════════════════════════
// HYGIENE RECALL BREAKDOWN
// ═══════════════════════════════════════════════════════════════════

export interface HygieneRecallPatient {
  id: string
  patientDisplay: string
  lastVisit: string
  monthsOverdue: number
  carrier: string
  remainingBenefits: number
  recallStatus: 'Overdue' | 'Due this month' | 'Scheduled' | 'Attempted — no answer'
  assignedHygienist: string
}

export const hygieneRecallList: HygieneRecallPatient[] = [
  { id: 'hr-01', patientDisplay: 'Adams, T.', lastVisit: 'Nov 2025', monthsOverdue: 6, carrier: 'Delta Dental PPO', remainingBenefits: 820, recallStatus: 'Overdue', assignedHygienist: 'Mike Torres' },
  { id: 'hr-02', patientDisplay: 'Bell, S.', lastVisit: 'Oct 2025', monthsOverdue: 7, carrier: 'Cigna DPPO', remainingBenefits: 640, recallStatus: 'Overdue', assignedHygienist: 'Mike Torres' },
  { id: 'hr-03', patientDisplay: 'Clark, M.', lastVisit: 'Dec 2025', monthsOverdue: 5, carrier: 'MetLife', remainingBenefits: 490, recallStatus: 'Attempted — no answer', assignedHygienist: 'Sarah Kim' },
  { id: 'hr-04', patientDisplay: 'Dean, R.', lastVisit: 'Nov 2025', monthsOverdue: 6, carrier: 'Delta Dental PPO', remainingBenefits: 1100, recallStatus: 'Overdue', assignedHygienist: 'Mike Torres' },
  { id: 'hr-05', patientDisplay: 'Ellis, J.', lastVisit: 'Sep 2025', monthsOverdue: 8, carrier: 'Aetna Dental', remainingBenefits: 380, recallStatus: 'Overdue', assignedHygienist: 'Sarah Kim' },
  { id: 'hr-06', patientDisplay: 'Ford, K.', lastVisit: 'Jan 2026', monthsOverdue: 4, carrier: 'Delta Dental PPO', remainingBenefits: 950, recallStatus: 'Due this month', assignedHygienist: 'Sarah Kim' },
  { id: 'hr-07', patientDisplay: 'Grant, P.', lastVisit: 'Jan 2026', monthsOverdue: 4, carrier: 'Cigna DPPO', remainingBenefits: 720, recallStatus: 'Due this month', assignedHygienist: 'Mike Torres' },
  { id: 'hr-08', patientDisplay: 'Hayes, L.', lastVisit: 'Dec 2025', monthsOverdue: 5, carrier: 'MetLife', remainingBenefits: 560, recallStatus: 'Scheduled', assignedHygienist: 'Sarah Kim' },
  { id: 'hr-09', patientDisplay: 'Ibarra, V.', lastVisit: 'Oct 2025', monthsOverdue: 7, carrier: 'Delta Dental PPO', remainingBenefits: 420, recallStatus: 'Attempted — no answer', assignedHygienist: 'Mike Torres' },
  { id: 'hr-10', patientDisplay: 'Jones, C.', lastVisit: 'Nov 2025', monthsOverdue: 6, carrier: 'Aetna Dental', remainingBenefits: 680, recallStatus: 'Overdue', assignedHygienist: 'Mike Torres' },
  { id: 'hr-11', patientDisplay: 'Kang, A.', lastVisit: 'Jan 2026', monthsOverdue: 4, carrier: 'Delta Dental PPO', remainingBenefits: 1200, recallStatus: 'Scheduled', assignedHygienist: 'Sarah Kim' },
  { id: 'hr-12', patientDisplay: 'Lane, D.', lastVisit: 'Sep 2025', monthsOverdue: 8, carrier: 'Cigna DPPO', remainingBenefits: 310, recallStatus: 'Overdue', assignedHygienist: 'Mike Torres' },
]

export const hygieneRecallStats = {
  totalOverdue: hygieneRecallList.filter(p => p.recallStatus === 'Overdue').length,
  totalDueThisMonth: hygieneRecallList.filter(p => p.recallStatus === 'Due this month').length,
  totalScheduled: hygieneRecallList.filter(p => p.recallStatus === 'Scheduled').length,
  totalAttempted: hygieneRecallList.filter(p => p.recallStatus === 'Attempted — no answer').length,
  lostBenefitsAtRisk: hygieneRecallList
    .filter(p => p.recallStatus === 'Overdue' || p.recallStatus === 'Attempted — no answer')
    .reduce((s, p) => s + p.remainingBenefits, 0),
  byHygienist: {
    'Sarah Kim': {
      total: hygieneRecallList.filter(p => p.assignedHygienist === 'Sarah Kim').length,
      overdue: hygieneRecallList.filter(p => p.assignedHygienist === 'Sarah Kim' && p.recallStatus === 'Overdue').length,
      rate: 71,
    },
    'Mike Torres': {
      total: hygieneRecallList.filter(p => p.assignedHygienist === 'Mike Torres').length,
      overdue: hygieneRecallList.filter(p => p.assignedHygienist === 'Mike Torres' && p.recallStatus === 'Overdue').length,
      rate: 61,
    },
  },
}
