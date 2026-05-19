import type { DentalPracticeState } from '../state.ts'
import type { AgentIntent } from '../intent/types.ts'
import {
  arrayField,
  getCachedArray,
  getCachedRecord,
  numberField,
  stringField,
  type EvidenceBundle,
} from '../dataAccess/evidence.ts'

export interface ApprovalPlanStep {
  name: string
  args: Record<string, unknown>
  executesOnApprove: string
}

export function planApprovalSteps(
  state: DentalPracticeState,
  intent: AgentIntent,
  evidence: EvidenceBundle,
): ApprovalPlanStep[] {
  if (intent.riskLevel === 'blocked' || intent.requestedAction === 'none') return []

  switch (intent.requestedAction) {
    case 'draft_claim_appeal':
      return claimAppealSteps(state)
    case 'review_and_post_claim':
      return claimPostSteps(state, intent)
    case 'queue_outreach':
      return scheduleOutreachSteps(evidence)
    case 'stage_payroll':
      return payrollSteps(state)
    case 'draft_purchase_order':
      return inventoryOrderSteps(state)
    case 'draft_report_package':
      return reportPackageSteps(state)
    case 'unsafe_direct_side_effect':
      return []
  }
}

function claimPostSteps(state: DentalPracticeState, intent: AgentIntent): ApprovalPlanStep[] {
  // If the user specified a claim ID entity, post just that one
  const entityClaimId = intent.entities.find(e => e.type === 'claim_id')?.value
  if (entityClaimId) {
    return [{
      name: 'review_and_post_claim',
      args: { claimId: entityClaimId },
      executesOnApprove: 'post_claim',
    }]
  }
  // Otherwise post all needs-review claims
  return getCachedArray(state.readCache, 'get_claims_needs_review')
    .map(claim => stringField(claim, 'id'))
    .filter((claimId): claimId is string => Boolean(claimId))
    .slice(0, 10)
    .map(claimId => ({
      name: 'review_and_post_claim',
      args: { claimId },
      executesOnApprove: 'post_claim',
    }))
}

function claimAppealSteps(state: DentalPracticeState): ApprovalPlanStep[] {
  return getCachedArray(state.readCache, 'get_stalled_claims')
    .map(claim => stringField(claim, 'id'))
    .filter((claimId): claimId is string => Boolean(claimId))
    .map(claimId => ({
      name: 'draft_claim_appeal',
      args: { claimId },
      executesOnApprove: 'submit_claim_appeal',
    }))
}

function scheduleOutreachSteps(evidence: EvidenceBundle): ApprovalPlanStep[] {
  const gap = evidence.records.bestScheduleGap as Record<string, unknown> | undefined
  const candidates = Array.isArray(evidence.records.scheduleCandidates)
    ? evidence.records.scheduleCandidates as Array<Record<string, unknown>>
    : []
  const planIds = candidates
    .map(plan => stringField(plan, 'id'))
    .filter((planId): planId is string => Boolean(planId))

  if (!gap || planIds.length === 0) return []

  return [{
    name: 'queue_patient_outreach',
    args: {
      gapId: stringField(gap, 'id') ?? stableGapId(gap),
      planIds,
      channel: 'sms',
    },
    executesOnApprove: 'send_patient_outreach',
  }]
}

function payrollSteps(state: DentalPracticeState): ApprovalPlanStep[] {
  const payroll = getCachedRecord(state.readCache, 'get_payroll')
  const periodId = stringField(payroll, 'id')

  return [{
    name: 'stage_payroll_run',
    args: periodId ? { periodId } : {},
    executesOnApprove: 'release_payroll_run',
  }]
}

function inventoryOrderSteps(state: DentalPracticeState): ApprovalPlanStep[] {
  const inventory = getCachedRecord(state.readCache, 'get_inventory')
  const suggestions = arrayField(inventory, 'suggestions')
    .filter(item => stringField(item, 'reason') === 'below-par')
    .sort((a, b) => (numberField(b, 'suggestedCost') ?? 0) - (numberField(a, 'suggestedCost') ?? 0))

  const itemId = stringField(suggestions[0] ?? null, 'itemId')
  if (!itemId) return []

  return [{
    name: 'draft_purchase_order',
    args: { itemId },
    executesOnApprove: 'place_purchase_order',
  }]
}

function reportPackageSteps(state: DentalPracticeState): ApprovalPlanStep[] {
  const close = getCachedRecord(state.readCache, 'get_monthly_close')
  const month = stringField(close, 'month') ?? 'May 2026'

  return [{
    name: 'draft_monthly_close_package',
    args: { month },
    executesOnApprove: 'send_cpa_package',
  }]
}

function stableGapId(gap: Record<string, unknown>): string {
  const provider = stringField(gap, 'providerId') ?? 'provider'
  const date = stringField(gap, 'date') ?? 'date'
  const start = stringField(gap, 'startTime') ?? 'start'
  return `${provider}-${date}-${start}`
}
