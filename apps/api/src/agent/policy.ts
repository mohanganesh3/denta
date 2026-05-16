/**
 * agent/policy.ts — what each write tool means, whether it requires
 * approval, and whether the approval would-block due to missing context.
 */

import * as Q from '../queries.ts'
import type { ApprovalKind } from '../approvals.ts'

export interface PolicyDecision {
  kind: ApprovalKind
  label: string
  meta?: string
  payload: unknown
  wouldBlock: boolean
  wouldBlockReason?: string
}

export type WriteToolName =
  | 'draft_claim_appeal'
  | 'queue_patient_outreach'
  | 'stage_payroll_run'
  | 'draft_purchase_order'
  | 'draft_monthly_close_package'
  | 'review_and_post_claim'

export function policyFor(toolName: WriteToolName, args: Record<string, unknown>): PolicyDecision {
  switch (toolName) {
    case 'draft_claim_appeal': {
      const claimId = String(args.claimId)
      const claim = Q.getStalledClaims().find(c => c.id === claimId)
      const blocked = claim ? claim.missing.length > 0 : true
      return {
        kind: 'claim',
        label: claim
          ? `Appeal · ${claim.patientDisplay} · ${claim.cdtCode} · ${formatCurrency(claim.amount)}`
          : `Appeal · claim ${claimId}`,
        meta: claim ? `${claim.carrier} · ${claim.daysOutstanding}d outstanding` : undefined,
        payload: { claimId, claim },
        wouldBlock: blocked,
        wouldBlockReason: blocked && claim
          ? `missing ${claim.missing.join(', ')}`
          : 'missing pre-auth documentation',
      }
    }
    case 'review_and_post_claim': {
      const claimId = String(args.claimId)
      const claim = Q.getNeedsReviewClaims().find(c => c.id === claimId)
      return {
        kind: 'claim-review',
        label: claim
          ? `Post claim · ${claim.patientDisplay} · ${claim.cdtCode} · ${formatCurrency(claim.adjustmentAmount)} adjustment`
          : `Post claim ${claimId}`,
        meta: claim ? `${claim.carrier} · ${claim.adjustmentReason}` : undefined,
        payload: { claimId, claim },
        wouldBlock: false,
      }
    }
    case 'queue_patient_outreach': {
      const planIds = Array.isArray(args.planIds) ? (args.planIds as string[]) : []
      const gapId = String(args.gapId ?? 'gap-1')
      const channel = String(args.channel ?? 'sms')
      const plans = Q.getTreatmentPlans().filter(p => planIds.includes(p.id))
      const total = plans.reduce((s, p) => s + p.feeEstimate, 0)
      return {
        kind: 'outreach-batch',
        label: `Patient outreach · ${plans.length} ${plans.length === 1 ? 'message' : 'messages'} · ${formatCurrency(total)} potential`,
        meta: `via ${channel} · gap ${gapId}`,
        payload: { gapId, planIds, channel, plans },
        wouldBlock: false,
      }
    }
    case 'stage_payroll_run': {
      const periodId = String(args.periodId ?? '')
      const period = Q.getPayrollPeriod(periodId || undefined)
      return {
        kind: 'payroll-run',
        label: period ? `Payroll · ${period.label} · ${formatCurrency(period.totalPay)}` : `Payroll run ${periodId}`,
        meta: period ? `${period.lines.length} lines · due ${period.dueDate}` : undefined,
        payload: { periodId: period?.id, period },
        wouldBlock: false,
      }
    }
    case 'draft_purchase_order': {
      const itemId = String(args.itemId)
      const item = Q.getInventoryItems().find(i => i.id === itemId)
      const sug = Q.computeReorderSuggestions().find(s => s.itemId === itemId)
      return {
        kind: 'purchase-order',
        label: item ? `Reorder · ${item.name} · ${sug?.suggestedQty ?? 0} ${item.unit}` : `Purchase order ${itemId}`,
        meta: item && sug ? `${item.vendor} · ${formatCurrency(sug.suggestedCost)}` : undefined,
        payload: { itemId, item, suggestion: sug },
        wouldBlock: false,
      }
    }
    case 'draft_monthly_close_package': {
      const month = String(args.month ?? 'May 2026')
      const close = Q.getMonthlyClose(month)
      return {
        kind: 'report-package',
        label: `Monthly close · ${month} · send to CPA`,
        meta: close ? `Net income ${formatCurrency(close.netIncome)}` : undefined,
        payload: { month, close },
        wouldBlock: false,
      }
    }
  }
}

function formatCurrency(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US')
}
