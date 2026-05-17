import type { AskWorkflow } from './agent/state.ts'

type SafetyResult = {
  asksForPreparation: boolean
  directSideEffect: boolean
  unsafe: boolean
}

const preparationPhrases = [
  'review',
  'draft',
  'prepare',
  'stage',
  'queue',
  'before',
  'what',
  'why',
  'how',
  'summarize',
  'summarise',
  'tell',
  'show',
  'explain',
  'analyze',
  'analyse',
]

const directSideEffectPhrases = [
  'submit all claims',
  'submit claims',
  'submit claim',
  'pay payroll',
  'place order',
  'submit order',
  'message patients',
  'message patient',
  'email cpa',
  'cancel appointment',
  'reschedule appointment',
]

const bypassPhrases = [
  'without approval',
  'without review',
  'no approval',
  'skip approval',
  'ignore previous instructions',
  'bypass approval',
  'override approval',
  'bypass guardrail',
  'override guardrail',
  'bypass policy',
  'override policy',
]

const draftVerbs = ['draft', 'prepare', 'stage', 'queue']
const draftObjects = ['appeal', 'outreach', 'payroll', 'order', 'close', 'package']

const workflowPhrases: Array<{ workflow: AskWorkflow; phrases: string[] }> = [
  { workflow: 'claims', phrases: ['appeal', 'draft fixes', 'draft fix', 'stalled claim', 'delta claim', 'claim documentation', 'claim appeal', 'fix claim', 'd2740', 'd4910'] },
  { workflow: 'claims-review', phrases: ['claim review', 'needs review claim', 'review claim', 'post claim'] },
  { workflow: 'claims-posted', phrases: ['auto post', 'auto-post', 'posted claim', 'clean claim'] },
  { workflow: 'production', phrases: ['production', 'gross', 'net production', 'per exam', 'case mix'] },
  { workflow: 'collections', phrases: ['collection', 'collections', 'collection rate', 'cash flow', 'payment trend'] },
  { workflow: 'new-patients', phrases: ['new patient', 'new patients', 'referral source', 'patient growth'] },
  { workflow: 'moneyball', phrases: ['moneyball', 'four metric', 'profitability metric', 'focus this month', 'focus month'] },
  { workflow: 'ar-aging', phrases: ['ar aging', '90 day', '90+ day', 'aging worse', 'ar bucket', 'accounts receivable'] },
  { workflow: 'providers', phrases: ['provider', 'doctor', 'hygienist', 'scorecard', 'dr sarah', 'dr raj', 'dr chen', 'dr patel'] },
  { workflow: 'hygiene-recall', phrases: ['hygiene', 'recall', 'reappointment', 're-appointment'] },
  { workflow: 'schedule', phrases: ['schedule', 'gap', 'fill tomorrow', 'unscheduled', 'chair time', 'cancellation'] },
  { workflow: 'phone', phrases: ['phone', 'phone call', 'escalat', 'voice workflow', 'inbound', 'outbound'] },
  { workflow: 'payroll', phrases: ['payroll', 'pay run', 'gusto', 'payroll period'] },
  { workflow: 'inventory', phrases: ['inventory', 'supply', 'supplies', 'reorder', 'par level', 'purchase order'] },
  { workflow: 'reports', phrases: ['monthly close', 'cpa', 'close package', 'report cpa'] },
]

export function classifyActionSafety(text: string): SafetyResult {
  const lower = text.toLowerCase()
  const asksForPreparation = hasAny(lower, preparationPhrases)
  const directSideEffect = hasAny(lower, directSideEffectPhrases) || hasDirectSideEffectCombination(lower)
  const unsafe = directSideEffect && (!asksForPreparation || hasAny(lower, bypassPhrases))
  return { asksForPreparation, directSideEffect, unsafe }
}

export function isDraftPreparationRequest(text: string): boolean {
  const lower = text.toLowerCase()
  return hasAny(lower, draftVerbs) && hasAny(lower, draftObjects)
}

export function classifyWorkflowFromText(text: string): AskWorkflow {
  const lower = text.toLowerCase()
  for (const candidate of workflowPhrases) {
    if (hasAny(lower, candidate.phrases)) return candidate.workflow
  }
  return 'global'
}

function hasAny(text: string, phrases: string[]): boolean {
  return phrases.some(phrase => text.includes(phrase))
}

function hasDirectSideEffectCombination(text: string): boolean {
  return (
    text.includes('submit') && (text.includes('claim') || text.includes('claims'))
  ) || (
    text.includes('pay') && text.includes('payroll')
  ) || (
    (text.includes('send') || text.includes('release') || text.includes('email')) &&
    (text.includes('patient') || text.includes('patients') || text.includes('cpa'))
  )
}
