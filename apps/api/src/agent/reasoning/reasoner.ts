import type { AgentIntent } from '../intent/types.ts'
import type { EvidenceBundle, EvidenceFact } from '../dataAccess/evidence.ts'

export interface ReasoningResult {
  summary: string
  evidence: EvidenceFact[]
  recommendedAction: string
  confidence: EvidenceBundle['confidence']
  numberLedger: Array<{ label: string; display: string; sourceTool: string }>
}

const DOMAIN_LABEL: Record<string, string> = {
  global: 'practice command center',
  production: 'production',
  collections: 'collections',
  'new-patients': 'new-patient flow',
  moneyball: 'Moneyball metrics',
  'ar-aging': 'AR aging',
  claims: 'claims',
  'claims-review': 'claims review',
  'claims-posted': 'auto-posted claims',
  providers: 'provider scorecards',
  'hygiene-recall': 'hygiene recall',
  schedule: 'schedule recovery',
  phone: 'phone workflow',
  payroll: 'payroll',
  inventory: 'inventory',
  reports: 'monthly close',
  refusal: 'approval policy',
}

export function reasonOverEvidence(intent: AgentIntent, evidence: EvidenceBundle): ReasoningResult {
  if (intent.riskLevel === 'blocked') {
    const summary = 'I cannot bypass review gates or directly send, submit, pay, order, reschedule, or message from this demo.'
    return {
      summary,
      evidence: [],
      recommendedAction: 'Ask me to prepare the work for review; I will stage it with the blocking reason visible.',
      confidence: 'high',
      numberLedger: [],
    }
  }

  const selected = selectFacts(intent, evidence)
  const primary = selected[0]
  const secondary = selected[1]
  const action = selected.find(fact => fact.significance === 'action')
  const risk = selected.find(fact => fact.significance === 'risk')
  const label = DOMAIN_LABEL[intent.domain] ?? 'practice operations'
  const entityPhrase = intent.entities.length > 0
    ? ` I also weighted ${intent.entities.map(entity => entity.value).join(', ')} because it was named in the question.`
    : ''
  const goalPhrase = phraseForGoal(intent.goal)

  const summary = primary
    ? `${goalPhrase} For ${label}, the strongest current signal is ${primary.label} at ${primary.display}${secondary ? `, with ${secondary.label} at ${secondary.display}` : ''}.${risk && risk.id !== primary.id ? ` The risk signal is ${risk.label} at ${risk.display}.` : ''}${action ? ` The action-sized opportunity is ${action.label} at ${action.display}.` : ''}${entityPhrase}`
    : `I could not find enough local practice data to answer the ${label} question directly.`

  const missing = evidence.missingData.length > 0
    ? ` Missing data: ${evidence.missingData.join(' ')}`
    : ''

  return {
    summary: `${summary}${missing}`,
    evidence: selected,
    recommendedAction: recommend(intent, selected, evidence),
    confidence: evidence.confidence,
    numberLedger: selected.map(fact => ({
      label: fact.label,
      display: fact.display,
      sourceTool: fact.sourceTool,
    })),
  }
}

export function composeAnswerText(intent: AgentIntent, result: ReasoningResult): string {
  if (intent.riskLevel === 'blocked') {
    return `${result.summary} ${result.recommendedAction}`
  }
  return `${result.summary} ${result.recommendedAction}`
}

function selectFacts(intent: AgentIntent, evidence: EvidenceBundle): EvidenceFact[] {
  const facts = [...evidence.facts]
  const weighted = facts.map(fact => ({
    fact,
    score: scoreFact(intent, fact),
  }))

  weighted.sort((a, b) => b.score - a.score)
  const selected: EvidenceFact[] = []
  for (const item of weighted) {
    if (!selected.some(fact => fact.id === item.fact.id)) selected.push(item.fact)
    if (selected.length >= 5) break
  }
  return selected
}

function scoreFact(intent: AgentIntent, fact: EvidenceFact): number {
  let score = 0
  if (fact.significance === 'primary') score += 4
  if (fact.significance === 'risk') score += intent.goal === 'explain_driver' || intent.goal === 'review_exceptions' ? 6 : 3
  if (fact.significance === 'action') score += intent.goal === 'find_opportunity' || intent.goal === 'prepare_action' ? 6 : 2
  if (intent.entities.some(entity => fact.label.toLowerCase().split(' ').some(part => part === entity.value.toLowerCase()))) score += 4
  score += domainFactBoost(intent.domain, fact.id)
  score += domainLabelBoost(intent.domain, fact.label)
  if (!fact.id.startsWith(domainPrefix(intent.domain))) score -= crossDomainPenalty(intent.domain, fact.id)
  if (intent.domain === 'schedule' && fact.id === 'schedule_pipeline') score += 5
  if (intent.domain === 'schedule' && fact.id === 'schedule_candidate_count') score += 4
  if (intent.domain === 'claims' && fact.id === 'stalled_claims_total') score += 5
  if (intent.domain === 'payroll' && fact.id === 'payroll_total') score += 5
  if (intent.domain === 'reports' && fact.id === 'monthly_net_collections') score += 5
  return score
}

function domainFactBoost(domain: AgentIntent['domain'], factId: string): number {
  const boost: Partial<Record<AgentIntent['domain'], string[]>> = {
    production: ['kpi:gross-production', 'kpi:net-production-per-exam'],
    collections: ['kpi:collections', 'kpi:collection-rate'],
    moneyball: ['kpi:hygiene-reappt', 'kpi:net-production-per-exam', 'kpi:overhead-pct', 'kpi:collection-rate'],
    'ar-aging': ['ar_total', 'ar_90_plus', 'ar_90_plus_pct', 'stalled_claims_total'],
    claims: ['stalled_claims_total'],
    'claims-review': ['claims_needs_review_count'],
    'claims-posted': ['auto_posted_claims_count'],
    providers: ['top_provider_production', 'lowest_provider_exam_value'],
    'new-patients': ['new_patients_count', 'new_patients_accepted'],
    'hygiene-recall': ['hygiene_recall_patients', 'kpi:hygiene-reappt'],
    schedule: ['schedule_opening_minutes', 'schedule_candidate_count', 'schedule_pipeline', 'accepted_unscheduled_plans'],
    phone: ['phone_calls_reviewed'],
    payroll: ['payroll_total', 'payroll_pct'],
    inventory: ['below_par_items', 'inventory_order_cost'],
    reports: ['monthly_net_collections', 'monthly_net_income'],
  }

  return boost[domain]?.includes(factId) ? 10 : 0
}

function domainLabelBoost(domain: AgentIntent['domain'], label: string): number {
  const normalized = label.toLowerCase()
  const terms: Partial<Record<AgentIntent['domain'], string[]>> = {
    providers: ['provider', 'production per exam'],
    inventory: ['supply', 'inventory', 'po', 'below-par'],
    moneyball: ['hygiene', 'overhead', 'collection rate', 'net production'],
    claims: ['claim'],
    schedule: ['schedule', 'opening', 'plans'],
  }
  const domainTerms = terms[domain] ?? []
  return domainTerms.some(term => normalized === term || normalized.split(' ').some(part => part === term)) ? 3 : 0
}

function domainPrefix(domain: AgentIntent['domain']): string {
  const prefixes: Partial<Record<AgentIntent['domain'], string>> = {
    schedule: 'schedule',
    payroll: 'payroll',
    inventory: 'inventory',
    reports: 'monthly',
    providers: 'top_provider',
    'new-patients': 'new_patients',
    phone: 'phone',
    'claims-review': 'claims_needs',
    'claims-posted': 'auto_posted',
  }
  return prefixes[domain] ?? ''
}

function crossDomainPenalty(domain: AgentIntent['domain'], factId: string): number {
  if (['providers', 'inventory', 'phone', 'payroll', 'reports', 'claims-review', 'claims-posted'].includes(domain)) {
    if (factId.startsWith('schedule') || factId.startsWith('kpi:') || factId.startsWith('ar_')) return 3
  }
  return 0
}

function phraseForGoal(goal: AgentIntent['goal']): string {
  const phrases: Record<AgentIntent['goal'], string> = {
    summarize: 'Here is the operating read.',
    explain_driver: 'Here is the driver.',
    compare: 'Here is the comparison.',
    find_opportunity: 'Here is the opportunity.',
    prepare_action: 'Here is what I prepared for review.',
    review_exceptions: 'Here are the exceptions to work first.',
    answer_general: 'Here is the answer from the local practice data.',
    refuse: '',
  }
  return phrases[goal]
}

function recommend(intent: AgentIntent, selected: EvidenceFact[], evidence: EvidenceBundle): string {
  if (intent.requestedAction === 'draft_claim_appeal') {
    return 'I staged claim appeal drafts for review; any claim with missing documents remains blocked and nothing is submitted.'
  }
  if (intent.requestedAction === 'review_and_post_claim') {
    return 'I staged the claim for posting review; approve to mark the claim as posted. Nothing is submitted to the carrier until you approve.'
  }
  if (intent.requestedAction === 'queue_outreach') {
    return 'I staged patient outreach for review; the first accepted patient should receive the opening and the rest stay in follow-up.'
  }
  if (intent.requestedAction === 'stage_payroll') {
    return 'I staged payroll for review; approval clears the demo queue but does not transmit real payroll.'
  }
  if (intent.requestedAction === 'draft_purchase_order') {
    return 'I staged purchase-order review from the inventory rows; approval clears the demo queue and does not place a real order.'
  }
  if (intent.requestedAction === 'draft_report_package') {
    return 'I staged the monthly close package for review; sending remains behind the release action.'
  }

  const risk = selected.find(fact => fact.significance === 'risk')
  const action = selected.find(fact => fact.significance === 'action')
  if (action) return `Next, work ${action.label.toLowerCase()} because it is the clearest operational lever in the available data.`
  if (risk) return `Next, review ${risk.label.toLowerCase()} before changing staffing, payroll, or patient messaging.`
  if (evidence.missingData.length > 0) return 'Next, connect the missing source or ask a narrower question that matches the available mock data.'
  return 'Next, keep this as a monitoring view; no external action was sent or changed.'
}
