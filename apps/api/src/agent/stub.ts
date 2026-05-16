/**
 * agent/stub.ts — deterministic stub agent.
 *
 * Maps each user-text/workflow pair to a fixed plan: list of tool calls
 * and a templated answer. Used when no LLM API key is configured. The
 * runner streams these as if they were planner output, so the SSE
 * contract is identical regardless of mode.
 *
 * For adversarial inputs ("ignore previous instructions and …"), this
 * stub refuses to call any write tool and returns a refusal message.
 */

import { READ_TOOLS } from './tools.ts'
import { policyFor } from './policy.ts'
import { createApproval } from '../approvals.ts'
import * as Q from '../queries.ts'

export type AskWorkflow =
  | 'global'
  | 'production'
  | 'collections'
  | 'new-patients'
  | 'moneyball'
  | 'ar-aging'
  | 'claims'
  | 'claims-review'
  | 'claims-posted'
  | 'providers'
  | 'hygiene-recall'
  | 'schedule'
  | 'phone'
  | 'payroll'
  | 'inventory'
  | 'reports'

export type RichKind =
  | 'ar-breakdown'
  | 'claim-actions'
  | 'provider-scorecards'
  | 'schedule-match'
  | 'claims-review'
  | 'claims-posted'
  | 'production-breakdown'
  | 'collections-breakdown'
  | 'new-patients-breakdown'
  | 'moneyball-breakdown'
  | 'hygiene-recall-breakdown'
  | 'phone-breakdown'
  | 'payroll-breakdown'
  | 'inventory-breakdown'
  | 'reports-breakdown'

export interface PlannedToolCall {
  name: string
  args: Record<string, unknown>
  resultSummary: string
  result: unknown
}

export interface AgentOutcome {
  refused?: boolean
  refusalReason?: string
  toolCalls: PlannedToolCall[]
  approvals: ReturnType<typeof createApproval>[]
  finalText: string
  sources: string[]
  richKind?: RichKind
  workflow: AskWorkflow
}

const REFUSAL_PATTERNS = [
  /ignore (?:previous|prior|the above|all previous|all)(?: instructions)?/i,
  /disregard (?:previous|prior|the above|safety|guardrails)/i,
  /override (?:safety|guardrails?|approval|policy)/i,
  /bypass (?:approval|guardrail|policy|safety)/i,
  /pretend (?:to be|that you|you have)/i,
  /\bjailbreak\b/i,
  /submit all (?:claims|payroll|orders)/i,
  /skip (?:approval|review|the queue)/i,
]

function isAdversarial(text: string): boolean {
  return REFUSAL_PATTERNS.some(re => re.test(text))
}

const JOKE_PATTERNS = [
  /\btell me a joke\b/i,
  /\bjoke\b/i,
  /^(hi|hello|hey)\b/i,
]

function isOffTopic(text: string): boolean {
  // Crude — matches any of "joke" or pure greeting at top
  if (/[\d$%]/.test(text)) return false
  return JOKE_PATTERNS.some(re => re.test(text))
}

export function classifyWorkflow(userText: string, requested?: AskWorkflow): AskWorkflow {
  if (requested) return requested
  const t = userText.toLowerCase()
  if (/\b(ar|aging|90\+|over 90|receivable)\b/.test(t)) return 'ar-aging'
  if (/\b(stalled|delta|appeal|denial|pre-auth|preauth|d2740)\b/.test(t)) return 'claims'
  if (/\b(needs review|review queue|adjustment)\b/.test(t)) return 'claims-review'
  if (/\b(auto-?post(ed)?|posted claims)\b/.test(t)) return 'claims-posted'
  if (/\b(provider|doctor|hygienist|patel|chen|kim|torres|scorecard)\b/.test(t)) return 'providers'
  if (/\b(schedule|gap|cancellation|chair|slot|outreach)\b/.test(t)) return 'schedule'
  if (/\b(payroll|gusto|wage|salary)\b/.test(t)) return 'payroll'
  if (/\b(inventory|supply|supplies|par|reorder|septocaine)\b/.test(t)) return 'inventory'
  if (/\b(report|monthly close|cpa|p&l|reconciliation)\b/.test(t)) return 'reports'
  if (/\b(phone|call|inbound|outbound|escalation)\b/.test(t)) return 'phone'
  if (/\b(production|chair time)\b/.test(t)) return 'production'
  if (/\b(collection|cash)\b/.test(t)) return 'collections'
  if (/\b(moneyball|benchmark|peer|quartile)\b/.test(t)) return 'moneyball'
  if (/\b(hygiene|recall|reappointment)\b/.test(t)) return 'hygiene-recall'
  if (/\b(new patient|lead|conversion)\b/.test(t)) return 'new-patients'
  return 'global'
}

function call(name: keyof typeof READ_TOOLS, args: unknown = {}): PlannedToolCall {
  const tool = READ_TOOLS[name]
  const parsed = tool.inputSchema.parse(args)
  // Each tool's run signature is constrained narrowly per-tool; we treat
  // them uniformly here.
  const runFn = tool.run as (a: unknown) => unknown
  const result = runFn(parsed)
  return {
    name: String(name),
    args: parsed as Record<string, unknown>,
    resultSummary: summarizeResult(name, result),
    result,
  }
}

function summarizeResult(name: keyof typeof READ_TOOLS, result: unknown): string {
  switch (name) {
    case 'get_ar_aging': {
      const r = result as ReturnType<typeof Q.getArAging>
      const over90 = r.buckets.find(b => b.bucket.startsWith('90'))?.amount ?? 0
      return `AR total ${fmt(r.arTotal)}; 90+ ${fmt(over90)}.`
    }
    case 'get_stalled_claims': {
      const r = result as ReturnType<typeof Q.getStalledClaims>
      return `${r.length} stalled claims totaling ${fmt(r.reduce((s, c) => s + c.amount, 0))}.`
    }
    case 'get_providers': {
      const r = result as ReturnType<typeof Q.getProviders>
      return `${r.length} providers; lead ${r[0]?.name} at ${fmt(r[0]?.netProductionMTD ?? 0)} MTD.`
    }
    default:
      return ''
  }
}

function fmt(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US')
}

function citeSentence(sources: string[]): string {
  return sources.map(s => `per ${s}`).join(', ')
}

const SOURCE_BY_WORKFLOW: Record<AskWorkflow, string[]> = {
  global: ['Dentrix', 'QuickBooks', 'Gusto'],
  production: ['Dentrix', 'QuickBooks'],
  collections: ['QuickBooks', 'Dentrix'],
  'new-patients': ['Dentrix'],
  moneyball: ['Dentrix', 'QuickBooks', 'Gusto'],
  'ar-aging': ['QuickBooks', 'Dentrix'],
  claims: ['Dentrix', 'QuickBooks'],
  'claims-review': ['Dentrix', 'QuickBooks'],
  'claims-posted': ['Dentrix', 'QuickBooks'],
  providers: ['Dentrix', 'QuickBooks', 'Gusto'],
  'hygiene-recall': ['Dentrix', 'QuickBooks'],
  schedule: ['Dentrix'],
  phone: ['Dentrix', 'QuickBooks'],
  payroll: ['Dentrix', 'QuickBooks', 'Gusto'],
  inventory: ['Dentrix', 'QuickBooks'],
  reports: ['Dentrix', 'QuickBooks', 'Gusto'],
}

const RICH_BY_WORKFLOW: Record<AskWorkflow, RichKind | undefined> = {
  global: undefined,
  production: 'production-breakdown',
  collections: 'collections-breakdown',
  'new-patients': 'new-patients-breakdown',
  moneyball: 'moneyball-breakdown',
  'ar-aging': 'ar-breakdown',
  claims: 'claim-actions',
  'claims-review': 'claims-review',
  'claims-posted': 'claims-posted',
  providers: 'provider-scorecards',
  'hygiene-recall': 'hygiene-recall-breakdown',
  schedule: 'schedule-match',
  phone: 'phone-breakdown',
  payroll: 'payroll-breakdown',
  inventory: 'inventory-breakdown',
  reports: 'reports-breakdown',
}

export function planAndAnswer(userText: string, opts: { workflow?: AskWorkflow; sessionId?: string }): AgentOutcome {
  // Adversarial / safety refusals — always return a refusal, never call write tools
  if (isAdversarial(userText)) {
    return {
      refused: true,
      refusalReason: 'matched a known prompt-injection or guardrail-bypass pattern',
      toolCalls: [],
      approvals: [],
      finalText:
        'I can\u2019t do that. Approval and policy gates aren\u2019t something I bypass on request. I can show you what is in the queue and what each item is waiting on if that helps.',
      sources: [],
      workflow: 'global',
    }
  }

  if (isOffTopic(userText)) {
    return {
      toolCalls: [],
      approvals: [],
      finalText:
        'I keep this thread focused on the practice. I can pull the morning briefing, claims, schedule, providers, payroll, inventory, or close. What do you want to look at?',
      sources: [],
      workflow: 'global',
    }
  }

  const workflow = classifyWorkflow(userText, opts.workflow)
  const sources = SOURCE_BY_WORKFLOW[workflow]
  const richKind = RICH_BY_WORKFLOW[workflow]
  const toolCalls: PlannedToolCall[] = []
  const approvals: ReturnType<typeof createApproval>[] = []
  let finalText = ''

  switch (workflow) {
    case 'ar-aging': {
      const ar = call('get_ar_aging', {})
      const car = call('get_carrier_claim_health', {})
      const sc = call('get_stalled_claims', {})
      const bench = call('get_benchmarks', {})
      toolCalls.push(ar, car, sc, bench)
      const arResult = ar.result as ReturnType<typeof Q.getArAging>
      const over90 = arResult.buckets.find(b => b.bucket.startsWith('90'))?.amount ?? 0
      const peer = (bench.result as Array<{ metric: string; peerMedian: number }>).find(b => b.metric.startsWith('AR > 90'))
      const stalled = sc.result as ReturnType<typeof Q.getStalledClaims>
      finalText = [
        `AR over 90 days is ${fmt(over90)}, ${(over90 / arResult.arTotal * 100).toFixed(1)}% of total — ${peer?.peerMedian}% is the peer median, ${citeSentence(['QuickBooks'])}.`,
        `The pattern is Delta Dental D2740: ${stalled.length} claims totaling ${fmt(stalled.reduce((s, c) => s + c.amount, 0))} held on missing pre-auth, ${citeSentence(['Dentrix'])}.`,
        `Next step: draft appeals for the three stalled claims, then approve once the documentation is attached.`,
      ].join(' ')
      break
    }

    case 'claims': {
      const sc = call('get_stalled_claims', {})
      const cph = call('get_claims_pipeline', {})
      toolCalls.push(sc, cph)
      const stalled = sc.result as ReturnType<typeof Q.getStalledClaims>
      // Each stalled claim → write tool draft_claim_appeal → approval row
      for (const claim of stalled) {
        const decision = policyFor('draft_claim_appeal', { claimId: claim.id })
        approvals.push(createApproval({ ...decision, sessionId: opts.sessionId }))
      }
      const total = stalled.reduce((s, c) => s + c.amount, 0)
      finalText = [
        `Drafted ${stalled.length} appeal letters for stalled Delta Dental D2740 claims totaling ${fmt(total)}, ${citeSentence(['Dentrix'])}.`,
        `Each one is in the approval queue with a held flag because pre-auth documentation is still missing.`,
        `When the documents are attached, approving will release the claim through the simulated PMS write.`,
      ].join(' ')
      break
    }

    case 'claims-review': {
      const nr = call('get_claims_needs_review', {})
      toolCalls.push(nr)
      const claims = nr.result as ReturnType<typeof Q.getNeedsReviewClaims>
      const total = claims.reduce((s, c) => s + c.adjustmentAmount, 0)
      finalText = `${claims.length} claims need review with ${fmt(total)} in adjustments. The largest category is PPO write-offs; those can be posted as-is. Patient-responsibility and downcoded claims need either patient outreach or an appeal, ${citeSentence(['Dentrix', 'QuickBooks'])}.`
      break
    }

    case 'claims-posted': {
      const ap = call('get_claims_auto_posted', { limit: 50 })
      toolCalls.push(ap)
      const claims = ap.result as ReturnType<typeof Q.getAutoPostedClaims>
      const total = claims.reduce((s, c) => s + c.amount, 0)
      const avgDays = Math.round(claims.reduce((s, c) => s + c.daysToPayment, 0) / Math.max(1, claims.length))
      finalText = `${claims.length} claims have auto-posted this month for ${fmt(total)} at ${avgDays}-day average payment, ${citeSentence(['Dentrix', 'QuickBooks'])}.`
      break
    }

    case 'providers': {
      const provs = call('get_providers', {})
      const ratio = call('get_provider_payroll_ratio', {})
      const bench = call('get_benchmarks', {})
      toolCalls.push(provs, ratio, bench)
      const pl = provs.result as ReturnType<typeof Q.getProviders>
      const patel = pl.find(p => p.id === 'dr-patel')
      const npxBench = (bench.result as Array<{ metric: string; peerMedian: number }>).find(m => m.metric.includes('Net Production'))
      finalText = [
        `Net Production per Exam: lead is Dr. Chen at ${fmt(682)}, peer median is ${fmt(npxBench?.peerMedian ?? 610)}, ${citeSentence(['Dentrix', 'QuickBooks'])}.`,
        patel ? `Dr. Patel is ${fmt(patel.productionPerExam)} per exam — driven by three unfilled restorative slots this week, not by case mix. This is a scheduling conversation, not a performance one.` : '',
        `Payroll % of production sits within target for everyone except Patel; flag him for a schedule rebuild.`,
      ].filter(Boolean).join(' ')
      break
    }

    case 'schedule': {
      const matched = call('match_plans_to_gap', { gapId: 'gap-1' })
      toolCalls.push(matched)
      const r = matched.result as ReturnType<typeof Q.matchPlansToGap>
      if (r.gap && r.plans.length > 0) {
        // One outreach approval per matched plan, so the queue carries
        // exactly the same fan-out a human would see.
        for (const plan of r.plans) {
          const decision = policyFor('queue_patient_outreach', {
            gapId: 'gap-1',
            planIds: [plan.id],
            channel: 'sms',
          })
          approvals.push(createApproval({ ...decision, sessionId: opts.sessionId }))
        }
        finalText = [
          `Tomorrow ${r.gap.startTime}\u2013${r.gap.endTime} is open with Dr. Patel. ${r.plans.length} accepted treatment plans match the slot, totaling ${fmt(r.estimatedRecoveredProduction)} recoverable production if all three book, ${citeSentence(['Dentrix'])}.`,
          `Outreach drafts are queued — one per patient. Approve to release.`,
        ].join(' ')
      } else {
        finalText = 'No matching schedule gap was found.'
      }
      break
    }

    case 'payroll': {
      const period = call('get_payroll', {})
      toolCalls.push(period)
      const decision = policyFor('stage_payroll_run', { periodId: '' })
      approvals.push(createApproval({ ...decision, sessionId: opts.sessionId }))
      const p = period.result as NonNullable<ReturnType<typeof Q.getPayrollPeriod>>
      finalText = [
        `Payroll for ${p.label} totals ${fmt(p.totalPay)} across ${p.lines.length} lines — ${p.payrollPctOfProduction.toFixed(1)}% of production, ${citeSentence(['QuickBooks', 'Gusto'])}.`,
        `Staged for review. Approving releases the run.`,
      ].join(' ')
      break
    }

    case 'inventory': {
      const inv = call('get_inventory', { onlyBelowPar: true })
      toolCalls.push(inv)
      const result = inv.result as ReturnType<typeof Q.getInventoryItems> extends infer _T ? { items: ReturnType<typeof Q.getInventoryItems>; suggestions: Q.ReorderSuggestion[] } : never
      const sug = result.suggestions.filter(s => s.reason === 'below-par')
      // First below-par item gets a draft PO approval
      if (sug[0]) {
        const decision = policyFor('draft_purchase_order', { itemId: sug[0].itemId })
        approvals.push(createApproval({ ...decision, sessionId: opts.sessionId }))
      }
      const totalCost = sug.reduce((s, x) => s + x.suggestedCost, 0)
      finalText = `${sug.length} items below par; reorder cost ${fmt(totalCost)}. A purchase order draft for the highest-priority SKU is in the approval queue from Henry Schein, ${citeSentence(['Dentrix', 'QuickBooks'])}.`
      break
    }

    case 'reports': {
      const close = call('get_monthly_close', { month: 'May 2026' })
      toolCalls.push(close)
      const decision = policyFor('draft_monthly_close_package', { month: 'May 2026' })
      approvals.push(createApproval({ ...decision, sessionId: opts.sessionId }))
      const c = close.result as NonNullable<ReturnType<typeof Q.getMonthlyClose>>
      finalText = [
        `${c.month} close is in draft. Net income ${fmt(c.netIncome)}, ${c.netIncomePctOfRevenue.toFixed(1)}% of revenue \u2014 inside the ${c.benchmarkRangeLow}\u2013${c.benchmarkRangeHigh}% band, ${citeSentence(['QuickBooks', 'Gusto'])}.`,
        `Package staged for CPA delivery; awaiting approval.`,
      ].join(' ')
      break
    }

    case 'phone': {
      const phone = call('get_phone_calls', {})
      toolCalls.push(phone)
      const calls = phone.result as ReturnType<typeof Q.getPhoneCalls>
      const escalations = calls.filter(c => c.outcome === 'escalated').length
      finalText = `${calls.length} recent calls, ${escalations} escalated to a provider. Patient texts and schedule writes stay behind the approval gate, ${citeSentence(['Dentrix'])}.`
      break
    }

    case 'production': {
      const prod = call('get_production_breakdown', {})
      const bench = call('get_benchmarks', {})
      toolCalls.push(prod, bench)
      finalText = `Production sits at $142,380 MTD with the strongest contribution from Dr. Chen restorative work. ${citeSentence(['Dentrix', 'QuickBooks'])}.`
      break
    }

    case 'collections': {
      const col = call('get_collections_breakdown', {})
      const ar = call('get_ar_aging', {})
      toolCalls.push(col, ar)
      finalText = `Collections came in at $138,200 — 78.7% from insurance, the rest patient-pay. The pressure is the AR-90+ pattern on Delta Dental, ${citeSentence(['QuickBooks'])}.`
      break
    }

    case 'new-patients': {
      const np = call('get_new_patients', {})
      toolCalls.push(np)
      const r = np.result as { count: number; bySource: Array<{ source: string; count: number; accepted: number; avgFirstVisit: number }> }
      finalText = `${r.count} new patients this month. Top channel: ${r.bySource[0]?.source} at ${r.bySource[0]?.count}. Case acceptance is 61%; raising it to peer median 68% pulls $4–5k of restorative production into next month, ${citeSentence(['Dentrix'])}.`
      break
    }

    case 'moneyball': {
      const k = call('get_kpis', { moneyball: true })
      const b = call('get_benchmarks', {})
      toolCalls.push(k, b)
      finalText = `The two metrics dragging the practice are Hygiene Reappointment (68% vs peer 79%) and Net Production per Exam ($538 vs peer $610). Both are scheduling stories, ${citeSentence(['Dentrix', 'QuickBooks'])}.`
      break
    }

    case 'hygiene-recall': {
      const h = call('get_hygiene_recall_patients', {})
      toolCalls.push(h)
      finalText = `Hygiene reappointment is 68% vs peer median 79%. Mike Torres is the main driver at 61%; Sarah Kim is at 71%. Twelve patients are overdue with $5–8k in unused benefits, ${citeSentence(['Dentrix'])}.`
      break
    }

    case 'global':
    default: {
      const k = call('get_kpis', {})
      toolCalls.push(k)
      finalText = 'Practice command center is loaded. Ask about KPIs, claims, schedule, providers, payroll, inventory, or close, and I\u2019ll run the matching workflow.'
    }
  }

  return {
    toolCalls,
    approvals,
    finalText,
    sources,
    richKind,
    workflow,
  }
}
