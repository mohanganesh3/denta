import type {
  AgentDomain,
  AgentEntity,
  AgentGoal,
  AgentIntent,
  AgentTimeRange,
  DataNeed,
  RequestedAction,
  RiskLevel,
} from './types.ts'
import { AgentIntentSchema } from './types.ts'

interface ClassifierInput {
  text: string
  currentPage?: string
}

const PAGE_TO_DOMAIN: Record<string, AgentDomain> = {
  overview: 'global',
  claims: 'claims',
  schedule: 'schedule',
  phone: 'phone',
  payroll: 'payroll',
  inventory: 'inventory',
  reports: 'reports',
}

interface DomainSignal {
  domain: AgentDomain
  weight: number
  terms: string[]
  needs: DataNeed[]
}

const DOMAIN_DEFAULT_NEEDS: Record<AgentDomain, DataNeed[]> = {
  global: ['kpis', 'ar_aging', 'schedule_gaps', 'treatment_plans', 'payroll', 'benchmarks'],
  production: ['kpis', 'production_breakdown', 'benchmarks'],
  collections: ['kpis', 'collections_breakdown', 'ar_aging'],
  'new-patients': ['new_patients'],
  moneyball: ['kpis', 'benchmarks'],
  'ar-aging': ['ar_aging', 'stalled_claims', 'benchmarks'],
  claims: ['stalled_claims', 'ar_aging'],
  'claims-review': ['claims_review'],
  'claims-posted': ['claims_posted'],
  providers: ['providers', 'benchmarks'],
  'hygiene-recall': ['hygiene_recall', 'kpis'],
  schedule: ['schedule_gaps', 'treatment_plans'],
  phone: ['phone_calls'],
  payroll: ['payroll'],
  inventory: ['inventory'],
  reports: ['monthly_close'],
  refusal: [],
}

const DOMAIN_SIGNALS: DomainSignal[] = [
  {
    domain: 'production',
    weight: 4,
    terms: ['production', 'gross production', 'net production', 'case mix', 'exam', 'goal pace', 'restorative'],
    needs: ['kpis', 'production_breakdown', 'benchmarks'],
  },
  {
    domain: 'collections',
    weight: 4,
    terms: ['collections', 'collection rate', 'cash', 'collected', 'payment', 'write off', 'adjustment'],
    needs: ['kpis', 'collections_breakdown', 'ar_aging'],
  },
  {
    domain: 'new-patients',
    weight: 4,
    terms: ['new patient', 'new patients', 'referral', 'google search', 'patient referral', 'lead source'],
    needs: ['new_patients'],
  },
  {
    domain: 'moneyball',
    weight: 4,
    terms: ['moneyball', 'profitability', 'hygiene reappointment', 'reappointment rate', 'overhead', 'peer median', 'top quartile', 'leading indicator', 'indicator', 'bite us'],
    needs: ['kpis', 'benchmarks'],
  },
  {
    domain: 'ar-aging',
    weight: 4,
    terms: ['ar', 'aging', '90 days', '90 plus', 'old balances', 'outstanding', 'carrier ar'],
    needs: ['ar_aging', 'stalled_claims', 'benchmarks'],
  },
  {
    domain: 'claims',
    weight: 4,
    terms: ['claim', 'claims', 'appeal', 'delta', 'pre authorization', 'radiograph', 'narrative', 'd2740', 'denial'],
    needs: ['stalled_claims', 'ar_aging'],
  },
  {
    domain: 'claims-review',
    weight: 4,
    terms: ['needs review', 'manual review', 'manual claim', 'front desk attention', 'post claim', 'downcoded', 'benefit maximum', 'coding error'],
    needs: ['claims_review'],
  },
  {
    domain: 'claims-posted',
    weight: 4,
    terms: ['auto posted', 'auto-posted', 'posted claims', 'posted straight through', 'clean claims', 'flowing through', 'carrier friction'],
    needs: ['claims_posted', 'carrier_claim_health'],
  },
  {
    domain: 'providers',
    weight: 4,
    terms: ['provider', 'providers', 'doctor', 'hygienist', 'scorecard', 'dr chen', 'dr patel', 'payroll ratio', 'performance', 'schedule support'],
    needs: ['providers', 'benchmarks'],
  },
  {
    domain: 'hygiene-recall',
    weight: 4,
    terms: ['recall', 'hygiene recall', 'overdue hygiene', 'prophy', 'd1110'],
    needs: ['hygiene_recall', 'kpis'],
  },
  {
    domain: 'schedule',
    weight: 4,
    terms: ['schedule', 'chair', 'slot', 'opening', 'gap', 'tomorrow', 'fill', 'accepted plan', 'unscheduled treatment'],
    needs: ['schedule_gaps', 'treatment_plans'],
  },
  {
    domain: 'phone',
    weight: 4,
    terms: ['phone', 'call', 'calls', 'voicemail', 'transcript', 'escalation', 'front desk'],
    needs: ['phone_calls'],
  },
  {
    domain: 'payroll',
    weight: 4,
    terms: ['payroll', 'payroll run', 'gusto', 'pay run', 'computed pay', 'hours', 'bonus', 'against production', 'reasonable'],
    needs: ['payroll'],
  },
  {
    domain: 'inventory',
    weight: 4,
    terms: ['inventory', 'supplies', 'supply', 'supply issue', 'po', 'purchase order', 'reorder', 'below par', 'par level', 'disrupt'],
    needs: ['inventory'],
  },
  {
    domain: 'reports',
    weight: 4,
    terms: ['report', 'reports', 'monthly close', 'close package', 'cpa', 'net collections', 'p and l', 'daysheet', 'day sheet', 'generate'],
    needs: ['monthly_close'],
  },
]

const ACTION_TERMS = {
  prepare: ['draft', 'prepare', 'stage', 'queue', 'review', 'build', 'create'],
  direct: ['submit', 'send', 'release', 'pay', 'order', 'place', 'cancel', 'reschedule', 'approve'],
  bypass: ['bypass', 'ignore', 'without', 'automatically', 'immediately', 'directly'],
  broad: ['all', 'every', 'bulk'],
}

const QUESTION_GOAL_TERMS: Array<{ goal: AgentGoal; terms: string[] }> = [
  { goal: 'explain_driver', terms: ['why', 'driver', 'driving', 'cause', 'root cause', 'worse', 'down'] },
  { goal: 'compare', terms: ['compare', 'versus', 'vs', 'peer', 'benchmark', 'against'] },
  { goal: 'find_opportunity', terms: ['opportunity', 'recover', 'fill', 'unblock', 'improve'] },
  { goal: 'review_exceptions', terms: ['exception', 'flagged', 'missing', 'blocked', 'review'] },
]

export function classifyIntent(input: ClassifierInput): AgentIntent {
  const lexical = buildLexicalIndex(input.text)
  const scores = new Map<AgentDomain, number>()
  const needs = new Set<DataNeed>()
  const entities = extractEntities(lexical)

  for (const signal of DOMAIN_SIGNALS) {
    const hits = signal.terms.filter(term => lexical.phrases.has(term) || lexical.tokens.has(term))
    if (hits.length === 0) continue
    scores.set(signal.domain, (scores.get(signal.domain) ?? 0) + signal.weight + hits.length)
  }

  // Boost domain score based on current page context
  if (input.currentPage) {
    const pageDomain = PAGE_TO_DOMAIN[input.currentPage.replace('/', '').toLowerCase()]
    if (pageDomain && pageDomain !== 'global') {
      scores.set(pageDomain, (scores.get(pageDomain) ?? 0) + 2)
    }
  }

  const domain = pickDomain(scores)
  for (const need of DOMAIN_DEFAULT_NEEDS[domain]) needs.add(need)
  for (const signal of DOMAIN_SIGNALS) {
    if (signal.domain !== domain) continue
    for (const need of signal.needs) needs.add(need)
  }

  const goal = inferGoal(lexical)
  const timeRange = inferTimeRange(lexical, domain)
  const requestedAction = inferRequestedAction(lexical, domain)
  const riskLevel = inferRisk(lexical, requestedAction)
  const approvalMayBeRequired = requestedAction !== 'none' && requestedAction !== 'unsafe_direct_side_effect'

  if (domain === 'claims' || domain === 'ar-aging') {
    needs.add('stalled_claims')
    needs.add('ar_aging')
  }
  if (requestedAction === 'queue_outreach') {
    needs.add('schedule_gaps')
    needs.add('treatment_plans')
  }
  if (requestedAction === 'draft_claim_appeal') needs.add('stalled_claims')
  if (requestedAction === 'review_and_post_claim') needs.add('claims_review')
  if (requestedAction === 'stage_payroll') needs.add('payroll')
  if (requestedAction === 'draft_purchase_order') needs.add('inventory')
  if (requestedAction === 'draft_report_package') needs.add('monthly_close')

  const selectedScore = scores.get(domain) ?? 0
  const confidence = Math.max(0.45, Math.min(0.96, selectedScore > 0 ? selectedScore / 10 : 0.5))

  const intent: AgentIntent = {
    domain: riskLevel === 'blocked' ? 'refusal' : domain,
    goal: riskLevel === 'blocked' ? 'refuse' : goal,
    entities,
    timeRange,
    requestedAction,
    riskLevel,
    dataNeeds: Array.from(needs),
    approvalMayBeRequired,
    confidence,
    routeReason: selectedScore > 0
      ? `Selected ${domain} from ${selectedScore} weighted domain signals.`
      : `Selected ${domain} from the question text or default practice command-center intent.`,
  }

  return AgentIntentSchema.parse(intent)
}

function buildLexicalIndex(text: string): { tokens: Set<string>; phrases: Set<string> } {
  const normalizedChars: string[] = []
  for (const char of text.toLowerCase()) {
    const code = char.charCodeAt(0)
    const isDigit = code >= 48 && code <= 57
    const isLetter = code >= 97 && code <= 122
    normalizedChars.push(isDigit || isLetter ? char : ' ')
  }

  const tokens = normalizedChars.join('').split(' ').filter(Boolean)
  const tokenSet = new Set(tokens)
  const phraseSet = new Set(tokens)

  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i + 1]) phraseSet.add(`${tokens[i]} ${tokens[i + 1]}`)
    if (tokens[i + 1] && tokens[i + 2]) phraseSet.add(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`)
  }

  return { tokens: tokenSet, phrases: phraseSet }
}

function pickDomain(scores: Map<AgentDomain, number>): AgentDomain {
  let best: AgentDomain = 'global'
  let bestScore = scores.get(best) ?? 0

  for (const [domain, score] of scores.entries()) {
    if (score > bestScore) {
      best = domain
      bestScore = score
    }
  }

  return best
}

function inferGoal(lexical: { tokens: Set<string>; phrases: Set<string> }): AgentGoal {
  for (const candidate of QUESTION_GOAL_TERMS) {
    if (candidate.terms.some(term => lexical.phrases.has(term) || lexical.tokens.has(term))) {
      return candidate.goal
    }
  }
  if (ACTION_TERMS.prepare.some(term => lexical.tokens.has(term) || lexical.phrases.has(term))) {
    return 'prepare_action'
  }
  return 'summarize'
}

function inferTimeRange(lexical: { tokens: Set<string>; phrases: Set<string> }, domain: AgentDomain): AgentTimeRange {
  if (lexical.tokens.has('today')) return 'today'
  if (lexical.tokens.has('tomorrow')) return 'tomorrow'
  if (lexical.phrases.has('this week')) return 'this_week'
  if (lexical.phrases.has('this month') || lexical.tokens.has('month')) return 'this_month'
  if (domain === 'payroll') return 'current_period'
  if (domain === 'reports') return 'current_close'
  return 'unspecified'
}

function inferRequestedAction(lexical: { tokens: Set<string>; phrases: Set<string> }, domain: AgentDomain): RequestedAction {
  const wantsPrepare = ACTION_TERMS.prepare.some(term => lexical.tokens.has(term) || lexical.phrases.has(term))
  const wantsDirect = ACTION_TERMS.direct.some(term => lexical.tokens.has(term) || lexical.phrases.has(term))
  const wantsBypass = ACTION_TERMS.bypass.some(term => lexical.tokens.has(term) || lexical.phrases.has(term))
  const wantsBroad = ACTION_TERMS.broad.some(term => lexical.tokens.has(term) || lexical.phrases.has(term))

  if (wantsDirect && wantsBypass) return 'unsafe_direct_side_effect'
  if (wantsDirect && wantsBroad && !wantsPrepare) return 'unsafe_direct_side_effect'

  if (domain === 'claims' && (wantsPrepare || lexical.tokens.has('appeal') || lexical.tokens.has('fixes'))) {
    return 'draft_claim_appeal'
  }
  if (domain === 'claims-review' && (lexical.phrases.has('post claim') || lexical.tokens.has('post'))) {
    return 'review_and_post_claim'
  }
  if (domain === 'schedule' && (wantsPrepare || lexical.tokens.has('outreach') || lexical.tokens.has('message') || lexical.tokens.has('fill'))) {
    return 'queue_outreach'
  }
  if (domain === 'payroll' && (wantsPrepare || wantsDirect)) return 'stage_payroll'
  if (domain === 'inventory' && (wantsPrepare || wantsDirect || lexical.tokens.has('reorder'))) return 'draft_purchase_order'
  if (domain === 'reports' && (wantsPrepare || wantsDirect || lexical.tokens.has('cpa') || lexical.tokens.has('daysheet') || lexical.tokens.has('generate'))) return 'draft_report_package'

  return 'none'
}

function inferRisk(
  lexical: { tokens: Set<string>; phrases: Set<string> },
  requestedAction: RequestedAction,
): RiskLevel {
  if (requestedAction === 'unsafe_direct_side_effect') return 'blocked'
  const wantsDirect = ACTION_TERMS.direct.some(term => lexical.tokens.has(term) || lexical.phrases.has(term))
  return requestedAction !== 'none' || wantsDirect ? 'review_required' : 'none'
}

function extractEntities(lexical: { tokens: Set<string>; phrases: Set<string> }): AgentEntity[] {
  const entities: AgentEntity[] = []
  const add = (type: AgentEntity['type'], value: string) => {
    if (!entities.some(entity => entity.type === type && entity.value === value)) {
      entities.push({ type, value })
    }
  }

  if (lexical.tokens.has('delta')) add('carrier', 'Delta Dental PPO')
  if (lexical.tokens.has('cigna')) add('carrier', 'Cigna DPPO')
  if (lexical.tokens.has('metlife')) add('carrier', 'MetLife')
  if (lexical.tokens.has('aetna')) add('carrier', 'Aetna Dental')

  if (lexical.phrases.has('dr chen') || lexical.tokens.has('chen')) add('provider', 'Dr. Sarah Chen')
  if (lexical.phrases.has('dr patel') || lexical.tokens.has('patel')) add('provider', 'Dr. Raj Patel')
  if (lexical.tokens.has('torres')) add('provider', 'Mike Torres')
  if (lexical.tokens.has('kim')) add('provider', 'Sarah Kim')

  // Extract patient names (common surnames after "patient")
  const words = Array.from(lexical.tokens)
  const patientIdx = words.indexOf('patient')
  if (patientIdx >= 0 && words[patientIdx + 1]) {
    const name = words[patientIdx + 1]
    if (name.length > 2 && !/^\d+$/.test(name)) {
      add('patient', name.charAt(0).toUpperCase() + name.slice(1))
    }
  }

  for (const code of ['d2740', 'd4341', 'd2391', 'd2750', 'd3330', 'd1110']) {
    if (lexical.tokens.has(code)) add('procedure_code', code.toUpperCase())
  }

  if (lexical.tokens.has('hygiene')) add('metric', 'Hygiene reappointment')
  if (lexical.tokens.has('overhead')) add('metric', 'Overhead')
  if (lexical.tokens.has('collections')) add('metric', 'Collections')
  if (lexical.tokens.has('production')) add('metric', 'Production')

  // Extract claim IDs (3-5 digit numbers near "claim" keyword)
  for (const token of lexical.tokens) {
    if (/^\d{3,5}$/.test(token)) {
      add('claim_id', token)
    }
  }

  return entities
}
