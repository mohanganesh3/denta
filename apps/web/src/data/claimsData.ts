/**
 * claimsData.ts — Individual claim data backing the ClaimsPipeline aggregates.
 *
 * practice.ts shows: autoPosted = 112, needsReview = 23, flagged = 12.
 * The 3 stalled Delta claims (stalledClaims) are the worst of the 12 flagged.
 * This file provides the full drill-down data for the "needs review" and
 * "auto-posted" queues so the chat UI can render interactive breakdowns.
 */

// ═══════════════════════════════════════════════════════════════════
// NEEDS-REVIEW CLAIMS (23 total)
// These are claims the AI auto-poster couldn't straight-through because
// the ERA payment didn't match expectations. A human must review the
// adjustment before posting to the patient ledger.
// ═══════════════════════════════════════════════════════════════════

export type AdjustmentReason =
  | 'PPO adjustment'
  | 'Patient responsibility'
  | 'Coding error'
  | 'Missing documentation'
  | 'Downcoded'
  | 'Benefit maximum reached'

export type ReviewAction =
  | 'Review and post'
  | 'Contact patient'
  | 'Resubmit'
  | 'Write off'
  | 'Appeal'

export interface NeedsReviewClaim {
  id: string
  patientDisplay: string
  patientFirstName: string
  cdtCode: string
  cdtDescription: string
  carrier: string
  submittedAmount: number
  paidAmount: number
  adjustmentAmount: number
  adjustmentReason: AdjustmentReason
  daysOutstanding: number
  submittedOn: string
  requiresAction: ReviewAction
  note: string
}

export const needsReviewClaims: NeedsReviewClaim[] = [
  // PPO adjustment batch — most common, usually just post-and-go
  { id: 'rv-001', patientDisplay: 'Anderson, M.', patientFirstName: 'Maria', cdtCode: 'D2391', cdtDescription: 'Composite (1 surface, posterior)', carrier: 'Delta Dental PPO', submittedAmount: 285, paidAmount: 218, adjustmentAmount: 67, adjustmentReason: 'PPO adjustment', daysOutstanding: 3, submittedOn: 'May 12, 2026', requiresAction: 'Review and post', note: 'Standard PPO fee schedule adjustment. Payment matches contracted rate.' },
  { id: 'rv-002', patientDisplay: 'Baker, T.', patientFirstName: 'Thomas', cdtCode: 'D2740', cdtDescription: 'Crown — porcelain/ceramic', carrier: 'Cigna DPPO', submittedAmount: 1580, paidAmount: 1190, adjustmentAmount: 390, adjustmentReason: 'PPO adjustment', daysOutstanding: 5, submittedOn: 'May 10, 2026', requiresAction: 'Review and post', note: 'Cigna PPO adjustment within normal range. No patient balance.' },
  { id: 'rv-003', patientDisplay: 'Chen, W.', patientFirstName: 'Wei', cdtCode: 'D4341', cdtDescription: 'Periodontal scaling/root planing', carrier: 'MetLife', submittedAmount: 620, paidAmount: 496, adjustmentAmount: 124, adjustmentReason: 'PPO adjustment', daysOutstanding: 4, submittedOn: 'May 11, 2026', requiresAction: 'Review and post', note: 'MetLife standard write-off. 80% coverage applied correctly.' },
  { id: 'rv-004', patientDisplay: 'Diaz, R.', patientFirstName: 'Rosa', cdtCode: 'D1110', cdtDescription: 'Adult prophylaxis', carrier: 'Delta Dental PPO', submittedAmount: 145, paidAmount: 112, adjustmentAmount: 33, adjustmentReason: 'PPO adjustment', daysOutstanding: 2, submittedOn: 'May 13, 2026', requiresAction: 'Review and post', note: 'Routine prophy. Standard contracted rate.' },
  { id: 'rv-005', patientDisplay: 'Evans, J.', patientFirstName: 'James', cdtCode: 'D2750', cdtDescription: 'Crown — porcelain fused to high noble metal', carrier: 'Aetna Dental', submittedAmount: 1410, paidAmount: 988, adjustmentAmount: 422, adjustmentReason: 'PPO adjustment', daysOutstanding: 7, submittedOn: 'May 8, 2026', requiresAction: 'Review and post', note: 'Aetna adjustment higher than usual — verify fee schedule is current.' },

  // Patient responsibility — need to bill or collect from patient
  { id: 'rv-006', patientDisplay: 'Foster, K.', patientFirstName: 'Karen', cdtCode: 'D2740', cdtDescription: 'Crown — porcelain/ceramic', carrier: 'Delta Dental PPO', submittedAmount: 1580, paidAmount: 948, adjustmentAmount: 316, adjustmentReason: 'Patient responsibility', daysOutstanding: 8, submittedOn: 'May 7, 2026', requiresAction: 'Contact patient', note: 'Patient copay $316 due. Insurance paid 60% — patient has 50/50 plan on crowns.' },
  { id: 'rv-007', patientDisplay: 'Gomez, L.', patientFirstName: 'Luis', cdtCode: 'D3330', cdtDescription: 'Molar endodontic treatment', carrier: 'Cigna DPPO', submittedAmount: 1240, paidAmount: 744, adjustmentAmount: 496, adjustmentReason: 'Patient responsibility', daysOutstanding: 12, submittedOn: 'May 3, 2026', requiresAction: 'Contact patient', note: 'Patient owes $496 after insurance. 60% coverage on endo. Statement sent May 5.' },
  { id: 'rv-008', patientDisplay: 'Harris, A.', patientFirstName: 'Amy', cdtCode: 'D6010', cdtDescription: 'Implant placement', carrier: 'MetLife', submittedAmount: 2640, paidAmount: 1320, adjustmentAmount: 1320, adjustmentReason: 'Patient responsibility', daysOutstanding: 14, submittedOn: 'May 1, 2026', requiresAction: 'Contact patient', note: 'Implant at 50% coverage. Large patient balance — payment plan may be needed.' },
  { id: 'rv-009', patientDisplay: 'Irving, D.', patientFirstName: 'Diana', cdtCode: 'D2391', cdtDescription: 'Composite (1 surface, posterior)', carrier: 'Aetna Dental', submittedAmount: 290, paidAmount: 174, adjustmentAmount: 116, adjustmentReason: 'Patient responsibility', daysOutstanding: 6, submittedOn: 'May 9, 2026', requiresAction: 'Contact patient', note: 'Aetna 60% on composites. Patient copay $116.' },

  // Downcoded — carrier paid at a lower code, need to decide: accept or appeal
  { id: 'rv-010', patientDisplay: 'Jackson, S.', patientFirstName: 'Sean', cdtCode: 'D2740', cdtDescription: 'Crown — porcelain/ceramic', carrier: 'Delta Dental PPO', submittedAmount: 1580, paidAmount: 820, adjustmentAmount: 760, adjustmentReason: 'Downcoded', daysOutstanding: 18, submittedOn: 'Apr 27, 2026', requiresAction: 'Appeal', note: 'Delta downcoded D2740 to D2750 — paid PFM rate instead of all-ceramic. Narrative needed.' },
  { id: 'rv-011', patientDisplay: 'Kim, H.', patientFirstName: 'Hannah', cdtCode: 'D4341', cdtDescription: 'Periodontal scaling/root planing', carrier: 'Cigna DPPO', submittedAmount: 640, paidAmount: 385, adjustmentAmount: 255, adjustmentReason: 'Downcoded', daysOutstanding: 15, submittedOn: 'Apr 30, 2026', requiresAction: 'Appeal', note: 'Cigna downcoded SRP to D4342 (1-3 teeth). Full quad documentation needed.' },
  { id: 'rv-012', patientDisplay: 'Lopez, C.', patientFirstName: 'Carlos', cdtCode: 'D2750', cdtDescription: 'Crown — porcelain fused to high noble metal', carrier: 'MetLife', submittedAmount: 1380, paidAmount: 980, adjustmentAmount: 400, adjustmentReason: 'Downcoded', daysOutstanding: 11, submittedOn: 'May 4, 2026', requiresAction: 'Appeal', note: 'MetLife paid at amalgam alternative rate. Clinical narrative for PFM needed.' },

  // Benefit maximum reached — patient needs to know
  { id: 'rv-013', patientDisplay: 'Mitchell, B.', patientFirstName: 'Brian', cdtCode: 'D2391', cdtDescription: 'Composite (1 surface, posterior)', carrier: 'Delta Dental PPO', submittedAmount: 285, paidAmount: 0, adjustmentAmount: 285, adjustmentReason: 'Benefit maximum reached', daysOutstanding: 9, submittedOn: 'May 6, 2026', requiresAction: 'Contact patient', note: 'Patient hit $1,500 annual max. Full balance is patient responsibility.' },
  { id: 'rv-014', patientDisplay: 'Nelson, P.', patientFirstName: 'Patricia', cdtCode: 'D1110', cdtDescription: 'Adult prophylaxis', carrier: 'Aetna Dental', submittedAmount: 145, paidAmount: 58, adjustmentAmount: 87, adjustmentReason: 'Benefit maximum reached', daysOutstanding: 10, submittedOn: 'May 5, 2026', requiresAction: 'Contact patient', note: 'Only $58 remaining on annual max. Balance $87 is patient responsibility.' },

  // Missing documentation — need to gather and resubmit
  { id: 'rv-015', patientDisplay: 'Ortiz, V.', patientFirstName: 'Victor', cdtCode: 'D2740', cdtDescription: 'Crown — porcelain/ceramic', carrier: 'MetLife', submittedAmount: 1580, paidAmount: 0, adjustmentAmount: 1580, adjustmentReason: 'Missing documentation', daysOutstanding: 22, submittedOn: 'Apr 23, 2026', requiresAction: 'Resubmit', note: 'MetLife requesting perio chart and x-ray. Claim on hold until docs attached.' },
  { id: 'rv-016', patientDisplay: 'Pham, N.', patientFirstName: 'Nguyen', cdtCode: 'D3310', cdtDescription: 'Endodontic therapy — anterior', carrier: 'Cigna DPPO', submittedAmount: 920, paidAmount: 0, adjustmentAmount: 920, adjustmentReason: 'Missing documentation', daysOutstanding: 19, submittedOn: 'Apr 26, 2026', requiresAction: 'Resubmit', note: 'Cigna requesting pre-op radiograph and vitality test results.' },
  { id: 'rv-017', patientDisplay: 'Quinn, E.', patientFirstName: 'Elena', cdtCode: 'D4910', cdtDescription: 'Perio maintenance', carrier: 'Delta Dental PPO', submittedAmount: 380, paidAmount: 0, adjustmentAmount: 380, adjustmentReason: 'Missing documentation', daysOutstanding: 16, submittedOn: 'Apr 29, 2026', requiresAction: 'Resubmit', note: 'Delta requesting prior perio treatment history to justify D4910 vs D1110.' },

  // Coding errors — need to correct and resubmit
  { id: 'rv-018', patientDisplay: 'Reed, G.', patientFirstName: 'Grace', cdtCode: 'D2950', cdtDescription: 'Core buildup', carrier: 'Aetna Dental', submittedAmount: 340, paidAmount: 0, adjustmentAmount: 340, adjustmentReason: 'Coding error', daysOutstanding: 13, submittedOn: 'May 2, 2026', requiresAction: 'Resubmit', note: 'D2950 bundled with crown — need to submit with separate date of service or unbundling modifier.' },
  { id: 'rv-019', patientDisplay: 'Santos, F.', patientFirstName: 'Felipe', cdtCode: 'D2391', cdtDescription: 'Composite (1 surface, posterior)', carrier: 'Delta Dental PPO', submittedAmount: 285, paidAmount: 0, adjustmentAmount: 285, adjustmentReason: 'Coding error', daysOutstanding: 8, submittedOn: 'May 7, 2026', requiresAction: 'Resubmit', note: 'Wrong tooth number submitted. Correct tooth is #14 not #15. Resubmit with correction.' },

  // Additional PPO adjustments to reach 23 total
  { id: 'rv-020', patientDisplay: 'Taylor, R.', patientFirstName: 'Rebecca', cdtCode: 'D0274', cdtDescription: 'Bitewing radiographs — four films', carrier: 'Cigna DPPO', submittedAmount: 78, paidAmount: 62, adjustmentAmount: 16, adjustmentReason: 'PPO adjustment', daysOutstanding: 2, submittedOn: 'May 13, 2026', requiresAction: 'Review and post', note: 'Standard radiograph PPO write-off.' },
  { id: 'rv-021', patientDisplay: 'Uribe, M.', patientFirstName: 'Miguel', cdtCode: 'D0120', cdtDescription: 'Periodic oral evaluation', carrier: 'MetLife', submittedAmount: 65, paidAmount: 52, adjustmentAmount: 13, adjustmentReason: 'PPO adjustment', daysOutstanding: 3, submittedOn: 'May 12, 2026', requiresAction: 'Review and post', note: 'Routine evaluation. Standard MetLife adjustment.' },
  { id: 'rv-022', patientDisplay: 'Vasquez, I.', patientFirstName: 'Isabella', cdtCode: 'D1110', cdtDescription: 'Adult prophylaxis', carrier: 'Delta Dental PPO', submittedAmount: 145, paidAmount: 116, adjustmentAmount: 29, adjustmentReason: 'PPO adjustment', daysOutstanding: 1, submittedOn: 'May 14, 2026', requiresAction: 'Review and post', note: 'Same-day prophy. Standard Delta adjustment.' },
  { id: 'rv-023', patientDisplay: 'Ward, C.', patientFirstName: 'Claire', cdtCode: 'D2391', cdtDescription: 'Composite (1 surface, posterior)', carrier: 'Aetna Dental', submittedAmount: 290, paidAmount: 220, adjustmentAmount: 70, adjustmentReason: 'PPO adjustment', daysOutstanding: 4, submittedOn: 'May 11, 2026', requiresAction: 'Review and post', note: 'Aetna composite rate. Standard adjustment.' },
]

export const needsReviewTotal = needsReviewClaims.reduce((s, c) => s + c.adjustmentAmount, 0)
export const needsReviewByReason = (reason: AdjustmentReason) =>
  needsReviewClaims.filter(c => c.adjustmentReason === reason)

// ═══════════════════════════════════════════════════════════════════
// AUTO-POSTED CLAIMS (112 total)
// These are clean claims that went straight through the auto-poster.
// Generated programmatically from realistic dental data patterns.
// ═══════════════════════════════════════════════════════════════════

export interface AutoPostedClaim {
  id: string
  patientDisplay: string
  cdtCode: string
  cdtDescription: string
  carrier: string
  amount: number
  submittedOn: string
  paidOn: string
  daysToPayment: number
}

// Realistic CDT code distribution for a GP practice
const CDT_POOL: Array<{ code: string; desc: string; feeRange: [number, number] }> = [
  { code: 'D0120', desc: 'Periodic oral evaluation', feeRange: [52, 75] },
  { code: 'D0150', desc: 'Comprehensive oral evaluation', feeRange: [78, 115] },
  { code: 'D0210', desc: 'Intraoral radiographs — complete series', feeRange: [120, 165] },
  { code: 'D0274', desc: 'Bitewing radiographs — four films', feeRange: [55, 82] },
  { code: 'D0330', desc: 'Panoramic radiographic image', feeRange: [105, 140] },
  { code: 'D1110', desc: 'Adult prophylaxis', feeRange: [95, 145] },
  { code: 'D1120', desc: 'Prophylaxis — child', feeRange: [65, 95] },
  { code: 'D1208', desc: 'Topical fluoride application', feeRange: [28, 42] },
  { code: 'D1351', desc: 'Sealant — per tooth', feeRange: [38, 58] },
  { code: 'D2140', desc: 'Amalgam — one surface', feeRange: [145, 195] },
  { code: 'D2150', desc: 'Amalgam — two surfaces', feeRange: [185, 245] },
  { code: 'D2391', desc: 'Composite (1 surface, posterior)', feeRange: [210, 310] },
  { code: 'D2392', desc: 'Resin composite — two surfaces', feeRange: [265, 385] },
  { code: 'D2740', desc: 'Crown — porcelain/ceramic', feeRange: [1180, 1620] },
  { code: 'D2750', desc: 'Crown — porcelain fused to high noble metal', feeRange: [1080, 1420] },
  { code: 'D2950', desc: 'Core buildup', feeRange: [280, 380] },
  { code: 'D4341', desc: 'Periodontal scaling/root planing', feeRange: [480, 680] },
  { code: 'D7140', desc: 'Extraction — erupted tooth', feeRange: [165, 245] },
  { code: 'D7210', desc: 'Extraction — surgical', feeRange: [285, 420] },
]

const CARRIERS = ['Delta Dental PPO', 'Cigna DPPO', 'MetLife', 'Aetna Dental', 'FFS']
const CARRIER_WEIGHTS = [0.38, 0.24, 0.18, 0.12, 0.08]
const LAST_NAMES = [
  'Adams', 'Bell', 'Clark', 'Dean', 'Ellis', 'Ford', 'Grant', 'Hayes', 'Ibarra', 'Jones',
  'Kang', 'Lane', 'Moore', 'Nash', 'Owen', 'Price', 'Reyes', 'Shaw', 'Tran', 'Vu',
  'Webb', 'Xu', 'Young', 'Zhou', 'Blake', 'Cole', 'Drew', 'Fong', 'Gray', 'Hunt',
  'Ito', 'Jay', 'Knox', 'Lin', 'Marx', 'Neal', 'Park', 'Ray', 'Stone', 'Todd',
  'Vale', 'Wong', 'Yee', 'Ali', 'Bose', 'Cruz', 'Das', 'Evers', 'Finn', 'Gold',
  'Hill', 'Jain', 'Kirk', 'Lam', 'Mori', 'Ngo', 'Obi', 'Pena', 'Roth', 'Sato',
]

function seededRandom(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function generateAutoPostedClaims(): AutoPostedClaim[] {
  const rng = seededRandom(42)
  const claims: AutoPostedClaim[] = []

  for (let i = 0; i < 112; i++) {
    const cdt = CDT_POOL[Math.floor(rng() * CDT_POOL.length)]
    const fee = Math.round(cdt.feeRange[0] + rng() * (cdt.feeRange[1] - cdt.feeRange[0]))

    // Pick carrier based on weights
    const r = rng()
    let cumulative = 0
    let carrierIdx = 0
    for (let j = 0; j < CARRIER_WEIGHTS.length; j++) {
      cumulative += CARRIER_WEIGHTS[j]
      if (r < cumulative) { carrierIdx = j; break }
    }

    const lastName = LAST_NAMES[i % LAST_NAMES.length]
    const firstInitial = String.fromCharCode(65 + Math.floor(rng() * 26))

    // Dates spread across April 14 – May 15
    const dayOffset = Math.floor(rng() * 31) // 0-30 days back
    const submitDate = new Date(2026, 3, 14 + dayOffset) // April 14 base
    const paymentDays = 12 + Math.floor(rng() * 18) // 12-29 days
    const paidDate = new Date(submitDate.getTime() + paymentDays * 86400000)

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const fmtDate = (d: Date) => `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`

    claims.push({
      id: `ap-${String(i + 1).padStart(3, '0')}`,
      patientDisplay: `${lastName}, ${firstInitial}.`,
      cdtCode: cdt.code,
      cdtDescription: cdt.desc,
      carrier: CARRIERS[carrierIdx],
      amount: fee,
      submittedOn: fmtDate(submitDate),
      paidOn: fmtDate(paidDate),
      daysToPayment: paymentDays,
    })
  }

  return claims
}

export const autoPostedClaims = generateAutoPostedClaims()
export const autoPostedTotal = autoPostedClaims.reduce((s, c) => s + c.amount, 0)
export const autoPostedAvgDays = Math.round(
  autoPostedClaims.reduce((s, c) => s + c.daysToPayment, 0) / autoPostedClaims.length
)

// ═══════════════════════════════════════════════════════════════════
// SUMMARY STATS — consistent with claimsPipeline in practice.ts
// ═══════════════════════════════════════════════════════════════════

export function getReviewSummary() {
  const byReason: Record<AdjustmentReason, { count: number; total: number }> = {
    'PPO adjustment': { count: 0, total: 0 },
    'Patient responsibility': { count: 0, total: 0 },
    'Coding error': { count: 0, total: 0 },
    'Missing documentation': { count: 0, total: 0 },
    'Downcoded': { count: 0, total: 0 },
    'Benefit maximum reached': { count: 0, total: 0 },
  }
  for (const c of needsReviewClaims) {
    byReason[c.adjustmentReason].count++
    byReason[c.adjustmentReason].total += c.adjustmentAmount
  }
  return byReason
}

export function getAutoPostedByCarrier() {
  const map: Record<string, { count: number; total: number; avgDays: number }> = {}
  for (const c of autoPostedClaims) {
    if (!map[c.carrier]) map[c.carrier] = { count: 0, total: 0, avgDays: 0 }
    map[c.carrier].count++
    map[c.carrier].total += c.amount
    map[c.carrier].avgDays += c.daysToPayment
  }
  for (const k of Object.keys(map)) {
    map[k].avgDays = Math.round(map[k].avgDays / map[k].count)
  }
  return map
}
