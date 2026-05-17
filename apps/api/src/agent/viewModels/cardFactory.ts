import type { AgentDomain, AgentIntent } from '../intent/types.ts'
import type { EvidenceBundle } from '../dataAccess/evidence.ts'

export interface AgentCard {
  cardKind: string
  cardData: unknown
}

const DOMAIN_CARD_KIND: Record<AgentDomain, string> = {
  global: 'moneyball-breakdown',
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
  refusal: 'none',
}

export function createAgentCard(intent: AgentIntent, evidence: EvidenceBundle): AgentCard {
  const cardKind = DOMAIN_CARD_KIND[intent.domain] ?? 'moneyball-breakdown'
  if (cardKind === 'none') return { cardKind: 'none', cardData: null }

  return {
    cardKind,
    cardData: {
      ...legacyPayloadFor(cardKind, evidence),
      agentEvidence: {
        facts: evidence.facts.map(({ sourceTool: _sourceTool, ...fact }) => fact),
        confidence: evidence.confidence,
        missingData: evidence.missingData,
        intent: {
          domain: intent.domain,
          goal: intent.goal,
          requestedAction: intent.requestedAction,
          riskLevel: intent.riskLevel,
        },
      },
    },
  }
}

function legacyPayloadFor(cardKind: string, evidence: EvidenceBundle): Record<string, unknown> {
  const r = evidence.records

  const payloads: Record<string, Record<string, unknown>> = {
    'production-breakdown': {
      productionBreakdown: r.productionBreakdown,
      kpis: r.kpis,
      benchmarks: r.benchmarks,
    },
    'collections-breakdown': {
      collectionsBreakdown: r.collectionsBreakdown,
      kpis: r.kpis,
      arAging: r.arAging,
    },
    'moneyball-breakdown': {
      kpis: r.kpis,
      benchmarks: r.benchmarks,
    },
    'ar-breakdown': {
      arAging: r.arAging,
      stalledClaims: r.stalledClaims,
      benchmarks: r.benchmarks,
    },
    'claim-actions': {
      stalledClaims: r.stalledClaims,
      arAging: r.arAging,
    },
    'claims-review': {
      claimsNeedsReview: r.claimsNeedsReview,
    },
    'claims-posted': {
      autoPostedClaims: r.autoPostedClaims,
    },
    'provider-scorecards': {
      providers: r.providers,
      benchmarks: r.benchmarks,
    },
    'hygiene-recall-breakdown': {
      recallPatients: r.recallPatients,
      kpis: r.kpis,
    },
    'schedule-match': {
      scheduleGaps: r.scheduleGaps,
      treatmentPlans: r.treatmentPlans,
      matchedPlans: r.scheduleCandidates,
      bestGap: r.bestScheduleGap,
    },
    'phone-breakdown': {
      phoneCalls: r.phoneCalls,
    },
    'payroll-breakdown': {
      payroll: r.payroll,
    },
    'inventory-breakdown': {
      inventory: r.inventory,
    },
    'reports-breakdown': {
      monthlyClose: r.monthlyClose,
    },
    'new-patients-breakdown': {
      newPatients: r.newPatients,
    },
  }

  return payloads[cardKind] ?? { evidence: evidence.facts }
}
