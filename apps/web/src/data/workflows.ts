/**
 * workflows.ts — operational workflow data.
 *
 * Extends practice.ts with the data needed for the full set of agent-driven
 * workflow demos: phone agents, payroll, inventory, monthly close. Every
 * number here is intentionally aligned with practice.ts so cross-references
 * are coherent (e.g. payroll % of production matches Gusto/QB totals).
 */

// ═══════════════════════════════════════════════════════════════════
// PHONE — inbound and outbound AI agents
// ═══════════════════════════════════════════════════════════════════

export type CallDirection = 'outbound' | 'inbound'
export type CallOutcome = 'scheduled' | 'callback' | 'escalated' | 'declined' | 'no-answer'

export interface PhoneCall {
  id: string
  direction: CallDirection
  patientDisplay: string
  patientFirstName: string
  reason: string                  // recall / cancellation-recovery / new-patient / emergency / question
  durationSec: number
  outcome: CallOutcome
  occurredAt: string              // 'Today 9:14 AM'
  transcript: TranscriptLine[]
  postCallActions: string[]       // 'Appointment created', 'Eligibility verified', etc.
  recoveredValue?: number         // est. production recovered, if scheduled
}

export interface TranscriptLine {
  speaker: 'agent' | 'patient'
  text: string
  delaySec?: number               // for the live-streaming simulator
}

export const phoneCalls: PhoneCall[] = [
  // ─────────────────────────────────────────────────────────────────
  // OUTBOUND · recall · happy path
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'call-001',
    direction: 'outbound',
    patientDisplay: 'Rodriguez, M.',
    patientFirstName: 'Maria',
    reason: 'Hygiene recall · 6 mo overdue',
    durationSec: 142,
    outcome: 'scheduled',
    occurredAt: 'Today 9:14 AM',
    transcript: [
      { speaker: 'agent', text: 'Hi, may I speak with Maria?', delaySec: 0 },
      { speaker: 'patient', text: 'This is Maria.', delaySec: 1.4 },
      { speaker: 'agent', text: 'Hi Maria, this is Jasmine calling from Riverside Dental. I am the practice virtual receptionist. Your last cleaning with Sarah was back in November, so it has been about six months. You also still have $800 in dental benefits with Cigna that expire at year end. Do you have a couple of minutes to schedule?', delaySec: 1 },
      { speaker: 'patient', text: 'Yes, I have been meaning to call.', delaySec: 1.6 },
      { speaker: 'agent', text: 'Great. Sarah has openings Thursday May 15 at 9 AM, or Friday May 16 at 2 PM. Which works better?', delaySec: 0.9 },
      { speaker: 'patient', text: 'Thursday morning works.', delaySec: 1.2 },
      { speaker: 'agent', text: 'I have you down for Thursday May 15 at 9 AM with Sarah Kim. You will get a confirmation text in a moment, plus a reminder the day before. Anything else?', delaySec: 0.8 },
      { speaker: 'patient', text: 'No, that is all. Thank you.', delaySec: 1.0 },
      { speaker: 'agent', text: 'Take care, Maria.', delaySec: 0.7 },
    ],
    postCallActions: [
      'Appointment created in Dentrix · May 15 9:00 AM · Sarah Kim',
      'Cigna eligibility verified for visit date',
      'Confirmation SMS queued (waiting on approval)',
      '48-hour and 2-hour reminders scheduled',
      'Production forecast updated in QuickBooks',
    ],
    recoveredValue: 185,
  },
  // ─────────────────────────────────────────────────────────────────
  // INBOUND · new patient · after hours
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'call-002',
    direction: 'inbound',
    patientDisplay: 'New caller',
    patientFirstName: 'James',
    reason: 'New patient · cleaning + suspected cavity',
    durationSec: 218,
    outcome: 'scheduled',
    occurredAt: 'Yesterday 6:47 PM',
    transcript: [
      { speaker: 'agent', text: 'Thank you for calling Riverside Dental Group. I am the virtual receptionist. Are you an existing patient or calling for the first time?', delaySec: 0 },
      { speaker: 'patient', text: 'First time. I need a cleaning and I think I have a cavity.', delaySec: 1.6 },
      { speaker: 'agent', text: 'Welcome. May I have your name and the best number to reach you?', delaySec: 0.8 },
      { speaker: 'patient', text: 'James Cole. 415 555 0148.', delaySec: 1.4 },
      { speaker: 'agent', text: 'Thank you. Do you have dental insurance?', delaySec: 0.7 },
      { speaker: 'patient', text: 'Yes, Cigna through my employer.', delaySec: 1.0 },
      { speaker: 'agent', text: 'I can verify benefits for you. May I have your date of birth and Cigna member ID?', delaySec: 0.7 },
      { speaker: 'patient', text: 'July 12, 1989. Member ID is U71-44829.', delaySec: 1.6 },
      { speaker: 'agent', text: 'Verifying now. Your Cigna plan covers cleanings at 100 percent and you have $1,200 in remaining benefits for restorative work. For a new patient I would schedule a comprehensive exam with X-rays first, around 60 to 75 minutes. Morning or afternoon?', delaySec: 1.4 },
      { speaker: 'patient', text: 'Morning, ideally this week.', delaySec: 1.0 },
      { speaker: 'agent', text: 'Thursday May 15 at 10 AM with Dr. Chen, or Friday May 16 at 9:30 AM with Dr. Patel. Which works better?', delaySec: 0.9 },
      { speaker: 'patient', text: 'Thursday is good.', delaySec: 0.9 },
      { speaker: 'agent', text: 'I have reserved Thursday May 15 at 10 AM with Dr. Chen for a new-patient comprehensive exam. You will receive intake forms by text shortly. Anything else?', delaySec: 0.8 },
      { speaker: 'patient', text: 'No, thank you.', delaySec: 0.7 },
    ],
    postCallActions: [
      'Patient record created in Dentrix · James Cole · DOB 1989-07-12',
      'Cigna eligibility verified · $1,200 remaining benefits',
      'Appointment created · May 15 10:00 AM · Dr. Chen',
      'Intake forms text queued (waiting on approval)',
      'Front desk notified for tomorrow morning',
    ],
    recoveredValue: 320,
  },
  // ─────────────────────────────────────────────────────────────────
  // INBOUND · emergency · escalated
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'call-003',
    direction: 'inbound',
    patientDisplay: 'Park, S.',
    patientFirstName: 'Sienna',
    reason: 'Emergency · severe pain (9/10)',
    durationSec: 87,
    outcome: 'escalated',
    occurredAt: 'Yesterday 8:22 PM',
    transcript: [
      { speaker: 'agent', text: 'Riverside Dental, this is the virtual receptionist. How can I help?', delaySec: 0 },
      { speaker: 'patient', text: 'I have a really bad toothache. It is keeping me up.', delaySec: 1.3 },
      { speaker: 'agent', text: 'I am sorry to hear that. On a scale of 1 to 10, how severe is the pain?', delaySec: 0.9 },
      { speaker: 'patient', text: 'Maybe a 9. It throbs.', delaySec: 1.1 },
      { speaker: 'agent', text: 'For severe dental pain after hours I want to make sure you get immediate help. I am alerting Dr. Chen on the on-call line right now. Someone from our team will call you back within 30 minutes. Can you confirm the best number?', delaySec: 1.4 },
      { speaker: 'patient', text: 'Yes, this number.', delaySec: 0.8 },
      { speaker: 'agent', text: 'Got it. Hold tight, you will hear back shortly.', delaySec: 0.7 },
    ],
    postCallActions: [
      'On-call provider paged · Dr. Chen',
      'Patient flagged in Dentrix as urgent · today',
      'Auto-text sent: "Dr. Chen will call you within 30 min."',
      'Voice agent did NOT attempt to schedule (escalation policy)',
    ],
  },
  // ─────────────────────────────────────────────────────────────────
  // OUTBOUND · cancellation recovery · declined
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'call-004',
    direction: 'outbound',
    patientDisplay: 'Hassan, R.',
    patientFirstName: 'Rania',
    reason: 'Cancellation recovery · D2750 unscheduled',
    durationSec: 64,
    outcome: 'callback',
    occurredAt: 'Today 9:31 AM',
    transcript: [
      { speaker: 'agent', text: 'Hi, may I speak with Rania?', delaySec: 0 },
      { speaker: 'patient', text: 'Speaking.', delaySec: 1.0 },
      { speaker: 'agent', text: 'Hi Rania, this is Jasmine from Riverside Dental. We have an opening tomorrow at 11 AM with Dr. Chen for your crown appointment. Would that work?', delaySec: 0.9 },
      { speaker: 'patient', text: 'I am at work right now, can you text me?', delaySec: 1.2 },
      { speaker: 'agent', text: 'Of course. I will text you the available times. Reply with the one that works and we will lock it in.', delaySec: 0.7 },
    ],
    postCallActions: [
      'Outreach text drafted · waiting on approval',
      'Callback flag set in Dentrix · 4 PM today',
      'Did not commit a slot (would have required modify-schedule approval)',
    ],
  },
]

export const phoneTodayStats = {
  outboundDialed: 23,
  outboundConnected: 16,
  outboundScheduled: 6,
  inboundAnswered: 11,
  inboundScheduled: 4,
  escalatedToHuman: 2,
  estRecoveredProduction: 1710,
}

// ═══════════════════════════════════════════════════════════════════
// PAYROLL — cross-source calc
// ═══════════════════════════════════════════════════════════════════

export interface PayrollLine {
  providerId: string
  providerName: string
  role: 'Doctor' | 'Hygienist' | 'Admin'
  hoursWorked: number             // Gusto
  grossProduction: number         // Dentrix
  netCollections: number          // QuickBooks (production minus contractual + write-offs)
  labFees: number                 // QuickBooks AP — labs invoices for this provider
  contractTermsLabel: string      // human-readable rule
  calcExplanation: string         // step-by-step computation, used in UI
  computedPay: number
  benchmarkPctOfProduction: number // ratio for that role/seat
  flags: string[]                 // warnings ("ratio exceeds target")
}

export interface PayrollPeriod {
  id: string
  label: string                   // "May 1–15, 2026"
  startDate: string
  endDate: string
  dueDate: string                 // "May 18, 2026"
  status: 'draft' | 'reviewed' | 'submitted'
  lines: PayrollLine[]
  totalGross: number
  totalNet: number
  totalPay: number
  payrollPctOfProduction: number
  industryBenchmarkRangeLow: number
  industryBenchmarkRangeHigh: number
}

export const currentPayrollPeriod: PayrollPeriod = {
  id: 'pp-2026-05A',
  label: 'May 1–15, 2026',
  startDate: '2026-05-01',
  endDate: '2026-05-15',
  dueDate: '2026-05-18',
  status: 'draft',
  totalGross: 0,
  totalNet: 0,
  totalPay: 0,
  payrollPctOfProduction: 0,
  industryBenchmarkRangeLow: 38,
  industryBenchmarkRangeHigh: 42,
  lines: [
    {
      providerId: 'dr-chen',
      providerName: 'Dr. Sarah Chen',
      role: 'Doctor',
      hoursWorked: 76,
      grossProduction: 74820,
      netCollections: 59800,
      labFees: 547.5,
      contractTermsLabel: '32% of net collections after lab fees · pay split 50/50 with practice',
      calcExplanation:
        'Net collections from Dr. Chen cases (QuickBooks): $59,800.00\n' +
        'Lab fees attributable to Dr. Chen (QuickBooks AP): $547.50\n' +
        'Adjusted net: $59,252.50\n' +
        'Contracted percentage: 32%\n' +
        'Computed pay: 32% × $59,252.50 = $18,960.80',
      computedPay: 18960.8,
      benchmarkPctOfProduction: 25.3,
      flags: [],
    },
    {
      providerId: 'dr-patel',
      providerName: 'Dr. Raj Patel',
      role: 'Doctor',
      hoursWorked: 68,
      grossProduction: 35890,
      netCollections: 33852.5,
      labFees: 247.5,
      contractTermsLabel: '30% of net collections after lab fees',
      calcExplanation:
        'Net collections from Dr. Patel cases (QuickBooks): $34,100.00\n' +
        'Lab fees attributable to Dr. Patel (QuickBooks AP): $247.50\n' +
        'Adjusted net: $33,852.50\n' +
        'Contracted percentage: 30%\n' +
        'Computed pay: 30% × $33,852.50 = $10,155.75',
      computedPay: 10155.75,
      benchmarkPctOfProduction: 28.3,
      flags: [
        'Net production per exam $412 vs peer median $610 — three unfilled restorative slots this week',
      ],
    },
    {
      providerId: 'hyg-kim',
      providerName: 'Sarah Kim',
      role: 'Hygienist',
      hoursWorked: 64,
      grossProduction: 18940,
      netCollections: 18940,
      labFees: 0,
      contractTermsLabel: '$300/day flat · recall bonus if reappointment > 85%',
      calcExplanation:
        '32 days worked × $300/day base = $9,600.00\n' +
        'Reappointment rate this period: 71% — bonus threshold 85% not met\n' +
        'Computed pay: $9,750.00 (includes $150 retention adjustment per Gusto)',
      computedPay: 9750,
      benchmarkPctOfProduction: 51.5,
      flags: [],
    },
    {
      providerId: 'hyg-torres',
      providerName: 'Mike Torres',
      role: 'Hygienist',
      hoursWorked: 56,
      grossProduction: 12730,
      netCollections: 12730,
      labFees: 0,
      contractTermsLabel: '$280/day flat · recall bonus if reappointment > 85%',
      calcExplanation:
        '28 days worked × $280/day base = $7,840.00\n' +
        'Reappointment rate this period: 61% — bonus not paid\n' +
        'Computed pay: $7,840.00',
      computedPay: 7840,
      benchmarkPctOfProduction: 61.6,
      flags: [
        'Reappointment rate 61% — primary driver of practice-wide recall drop',
      ],
    },
    {
      providerId: 'admin-office-manager',
      providerName: 'Office manager',
      role: 'Admin',
      hoursWorked: 96,
      grossProduction: 0,
      netCollections: 0,
      labFees: 0,
      contractTermsLabel: 'Hourly · $26/hr loaded to Gusto',
      calcExplanation:
        '96 hours × $43.75 loaded hourly cost\n' +
        'Includes payroll taxes and benefits load from Gusto\n' +
        'Computed pay: $4,200.00',
      computedPay: 4200,
      benchmarkPctOfProduction: 0,
      flags: [],
    },
    {
      providerId: 'admin-front-desk',
      providerName: 'Front desk team (2 staff)',
      role: 'Admin',
      hoursWorked: 144,
      grossProduction: 0,
      netCollections: 0,
      labFees: 0,
      contractTermsLabel: 'Hourly · $19.50–$24/hr loaded to Gusto',
      calcExplanation:
        '144 hours total across two front-desk staff\n' +
        'Avg loaded cost $34.72/hr · including payroll taxes and benefits\n' +
        'Computed pay: $5,000.00',
      computedPay: 5000,
      benchmarkPctOfProduction: 0,
      flags: [],
    },
  ],
}

// Compute totals once at module load so the UI doesn't need to.
{
  const p = currentPayrollPeriod
  p.totalGross = 142380
  p.totalNet = p.lines.reduce((s, l) => s + l.netCollections, 0)
  p.totalPay = p.lines.reduce((s, l) => s + l.computedPay, 0)
  p.payrollPctOfProduction = (p.totalPay / p.totalGross) * 100
}

// ═══════════════════════════════════════════════════════════════════
// INVENTORY — par-level monitoring + smart reorder
// ═══════════════════════════════════════════════════════════════════

export interface InventoryItem {
  id: string
  sku: string
  category: 'A' | 'B' | 'C'         // A = critical, B = moderate, C = low risk
  name: string
  unit: string                      // 'carpule', 'cartridge', 'box of 50', etc.
  onHand: number
  par: number
  reorderPoint: number
  vendor: string
  unitCost: number
  expectedConsumption7d: number
  daysToExpire?: number
  lotNumber?: string
}

export const inventoryItems: InventoryItem[] = [
  { id: 'inv-001', sku: 'SEPT-4-100', category: 'A', name: 'Septocaine 4% 1:100,000', unit: 'carpule', onHand: 24, par: 40, reorderPoint: 28, vendor: 'Henry Schein', unitCost: 1.75, expectedConsumption7d: 29 },
  { id: 'inv-002', sku: 'AQS-VPS-4', category: 'A', name: 'Aquasil Ultra VPS', unit: 'cartridge', onHand: 8, par: 15, reorderPoint: 10, vendor: 'Henry Schein', unitCost: 16.0, expectedConsumption7d: 12 },
  { id: 'inv-003', sku: 'STER-POU-200', category: 'A', name: 'Sterilization pouches 5.25" × 10"', unit: 'box of 200', onHand: 3, par: 6, reorderPoint: 4, vendor: 'Patterson Dental', unitCost: 18.5, expectedConsumption7d: 1 },
  { id: 'inv-004', sku: 'COMP-A2-4G', category: 'A', name: 'Composite resin · A2 shade', unit: 'syringe', onHand: 5, par: 12, reorderPoint: 7, vendor: 'Patterson Dental', unitCost: 42.0, expectedConsumption7d: 4 },
  { id: 'inv-005', sku: 'PROPHY-MED-200', category: 'B', name: 'Prophy paste · medium grit', unit: 'box of 200', onHand: 2, par: 4, reorderPoint: 2, vendor: 'Henry Schein', unitCost: 32.0, expectedConsumption7d: 1 },
  { id: 'inv-006', sku: 'GLOVES-NIT-M', category: 'B', name: 'Nitrile gloves · M', unit: 'box of 200', onHand: 14, par: 20, reorderPoint: 12, vendor: 'Henry Schein', unitCost: 11.5, expectedConsumption7d: 5 },
  { id: 'inv-007', sku: 'VITRE-GI-2023B', category: 'B', name: 'Vitrebond glass ionomer cement', unit: 'unit', onHand: 12, par: 8, reorderPoint: 4, vendor: 'Patterson Dental', unitCost: 12.0, expectedConsumption7d: 1, daysToExpire: 18, lotNumber: '2023-B' },
  { id: 'inv-008', sku: 'SUTURE-3-0', category: 'B', name: 'Suture 3-0 chromic gut', unit: 'packet (4)', onHand: 6, par: 8, reorderPoint: 5, vendor: 'Henry Schein', unitCost: 9.5, expectedConsumption7d: 2 },
  { id: 'inv-009', sku: 'BIB-DSP-500', category: 'C', name: 'Patient bibs', unit: 'box of 500', onHand: 4, par: 4, reorderPoint: 2, vendor: 'Patterson Dental', unitCost: 22.0, expectedConsumption7d: 1 },
  { id: 'inv-010', sku: 'GAUZE-2X2-200', category: 'C', name: 'Gauze 2×2', unit: 'box of 200', onHand: 9, par: 8, reorderPoint: 4, vendor: 'Henry Schein', unitCost: 7.5, expectedConsumption7d: 2 },
]

export interface ReorderSuggestion {
  itemId: string
  reason: 'below-par' | 'expiring' | 'over-par'
  suggestedQty: number
  suggestedCost: number
  details: string
}

export function computeReorderSuggestions(): ReorderSuggestion[] {
  const out: ReorderSuggestion[] = []
  for (const item of inventoryItems) {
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

// Yesterday's procedure-driven consumption forecast
export interface ProcedureConsumption {
  cdtCode: string
  count: number
  consumes: { itemSku: string; perCase: number }[]
}

export const tomorrowProcedureConsumption: ProcedureConsumption[] = [
  { cdtCode: 'D2750', count: 3, consumes: [
    { itemSku: 'SEPT-4-100', perCase: 3 },
    { itemSku: 'AQS-VPS-4', perCase: 1 },
  ]},
  { cdtCode: 'D2391', count: 2, consumes: [
    { itemSku: 'SEPT-4-100', perCase: 1.5 },
    { itemSku: 'COMP-A2-4G', perCase: 0.5 },
  ]},
  { cdtCode: 'D7210', count: 2, consumes: [
    { itemSku: 'SEPT-4-100', perCase: 4 },
    { itemSku: 'SUTURE-3-0', perCase: 0.25 },
  ]},
  { cdtCode: 'D3330', count: 1, consumes: [
    { itemSku: 'SEPT-4-100', perCase: 4 },
  ]},
  { cdtCode: 'D1110', count: 8, consumes: [
    { itemSku: 'PROPHY-MED-200', perCase: 0.005 },
    { itemSku: 'GLOVES-NIT-M', perCase: 0.005 },
  ]},
]

// ═══════════════════════════════════════════════════════════════════
// MONTHLY CLOSE — accounting-ready reports
// ═══════════════════════════════════════════════════════════════════

export interface PnLLine {
  category: 'revenue' | 'expense'
  label: string
  amount: number
  pctOfRevenue: number
  source: 'Dentrix' | 'QuickBooks' | 'Gusto'
}

export interface MonthClose {
  month: string                // 'May 2026'
  status: 'draft' | 'final'
  reconciliationSteps: { label: string; amount: number; cumulative: number }[]
  pnl: PnLLine[]
  netIncome: number
  netIncomePctOfRevenue: number
  benchmarkRangeLow: number
  benchmarkRangeHigh: number
  arSnapshot: { bucket: string; insurance: number; patient: number }[]
  writeOffs: { label: string; amount: number; isNormal: boolean }[]
}

export const mayClose: MonthClose = {
  month: 'May 2026',
  status: 'draft',
  reconciliationSteps: [
    { label: 'Gross Production',         amount: 142380, cumulative: 142380 },
    { label: 'Contractual write-offs',   amount: -18440, cumulative: 123940 },
    { label: 'Accounts Receivable shift',amount: -4100,  cumulative: 119840 },
    { label: 'Net Collections',          amount: 0,      cumulative: 119840 }, // displayed as the resolved revenue
  ],
  pnl: [
    { category: 'revenue', label: 'Net Collections',         amount: 119840, pctOfRevenue: 100,  source: 'QuickBooks' },
    { category: 'expense', label: 'Clinical Payroll · Doctors',   amount: 29116, pctOfRevenue: 24.3, source: 'Gusto' },
    { category: 'expense', label: 'Clinical Payroll · Hygienists',amount: 17590, pctOfRevenue: 14.7, source: 'Gusto' },
    { category: 'expense', label: 'Admin Payroll',                amount:  9200, pctOfRevenue:  7.7, source: 'Gusto' },
    { category: 'expense', label: 'Payroll Taxes & Benefits',     amount:  5600, pctOfRevenue:  4.7, source: 'Gusto' },
    { category: 'expense', label: 'Dental Supplies · COGS',       amount:  9100, pctOfRevenue:  7.6, source: 'QuickBooks' },
    { category: 'expense', label: 'Lab Fees',                     amount:  7840, pctOfRevenue:  6.5, source: 'QuickBooks' },
    { category: 'expense', label: 'Rent & Utilities',             amount:  8500, pctOfRevenue:  7.1, source: 'QuickBooks' },
    { category: 'expense', label: 'Marketing',                    amount:  2400, pctOfRevenue:  2.0, source: 'QuickBooks' },
    { category: 'expense', label: 'Software',                     amount:   890, pctOfRevenue:  0.7, source: 'QuickBooks' },
    { category: 'expense', label: 'Other Overhead',               amount:  3200, pctOfRevenue:  2.7, source: 'QuickBooks' },
  ],
  netIncome: 26404,
  netIncomePctOfRevenue: 22.0,
  benchmarkRangeLow: 20,
  benchmarkRangeHigh: 25,
  arSnapshot: [
    { bucket: '0–30',  insurance: 18400, patient: 3200 },
    { bucket: '31–60', insurance:  7200, patient: 1800 },
    { bucket: '61–90', insurance:  3100, patient:  640 },
    { bucket: '90+',   insurance:  6160, patient:  480 },
  ],
  writeOffs: [
    { label: 'PPO contractual',  amount: 18440, isNormal: true  },
    { label: 'Courtesy adjustments (employee)', amount: 240, isNormal: true },
    { label: 'Bad debt',         amount:     0, isNormal: true  },
  ],
}
