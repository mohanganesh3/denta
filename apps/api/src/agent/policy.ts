/**
 * agent/policy.ts — typed write-tool approval policy engine.
 *
 * Every write tool has a defined PolicyDecision that determines:
 *   - What kind of approval row to create
 *   - The human-readable label and metadata
 *   - Whether the action is blocked by missing context
 *   - The exact payload structure passed to the approval queue
 *
 * This is a pure function per tool — no side effects, no DB access
 * beyond reading claim/plan data for the label. The actual approval
 * creation happens in catalog.ts via createWriteApproval().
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
  | 'cancel_appointment'
  | 'reschedule_appointment'
  | 'update_inventory_par_level'


/**
 * Determine the approval policy for a given write tool and its arguments.
 * Pure function — no mutations, no DB writes.
 */
export function policyFor(
  toolName: WriteToolName,
  args: Record<string, unknown>,
): PolicyDecision {
  switch (toolName) {
    case 'draft_claim_appeal': {
      const claimId = String(args.claimId)
      const claim = Q.getStalledClaims().find((c) => c.id === claimId)
      const blocked = claim ? claim.missing.length > 0 : true
      return {
        kind: 'claim',
        label: claim
          ? `Appeal · ${claim.patientDisplay} · ${claim.cdtCode} · ${formatCurrency(claim.amount)}`
          : `Appeal · claim ${claimId}`,
        meta: claim
          ? `${claim.carrier} · ${claim.daysOutstanding}d outstanding`
          : undefined,
        payload: {
          claimId,
          claim,
          missingDocuments: claim?.missing ?? [],
          appealLetter: claim?.draftAppealLetter ?? '',
        },
        wouldBlock: blocked,
        wouldBlockReason: blocked && claim
          ? `Missing: ${claim.missing.join(', ')}`
          : 'Missing pre-authorization documentation',
      }
    }

    case 'review_and_post_claim': {
      const claimId = String(args.claimId)
      const claim = Q.getNeedsReviewClaims().find((c) => c.id === claimId)
      return {
        kind: 'claim-review',
        label: claim
          ? `Post claim · ${claim.patientDisplay} · ${claim.cdtCode} · ${formatCurrency(claim.adjustmentAmount)} adjustment`
          : `Post claim ${claimId}`,
        meta: claim
          ? `${claim.carrier} · ${claim.adjustmentReason}`
          : undefined,
        payload: { claimId, claim },
        wouldBlock: false,
      }
    }

    case 'queue_patient_outreach': {
      const planIds = Array.isArray(args.planIds)
        ? (args.planIds as string[])
        : []
      const gapId = String(args.gapId ?? 'gap-1')
      const channel = String(args.channel ?? 'sms')
      const plans = Q.getTreatmentPlans().filter((p) => planIds.includes(p.id))
      const total = plans.reduce((s, p) => s + p.feeEstimate, 0)

      return {
        kind: 'outreach-batch',
        label: `Patient outreach · ${plans.length} ${plans.length === 1 ? 'message' : 'messages'} · ${formatCurrency(total)} potential`,
        meta: `Via ${channel} · gap ${gapId}`,
        payload: {
          gapId,
          planIds,
          channel,
          plans: plans.map((p) => ({
            id: p.id,
            patient: p.patientDisplay,
            procedure: `${p.cdtCode} ${p.cdtDescription}`,
            feeEstimate: p.feeEstimate,
            carrier: p.carrier,
          })),
          total,
        },
        wouldBlock: false,
      }
    }

    case 'stage_payroll_run': {
      const periodId = String(args.periodId ?? '')
      const period = Q.getPayrollPeriod(periodId || undefined)
      return {
        kind: 'payroll-run',
        label: period
          ? `Payroll · ${period.label} · ${formatCurrency(period.totalPay)}`
          : `Payroll run ${periodId}`,
        meta: period
          ? `${period.lines.length} lines · ${period.payrollPctOfProduction?.toFixed(1) ?? '?'}% of production`
          : undefined,
        payload: {
          periodId: period?.id,
          period,
        },
        wouldBlock: false,
      }
    }

    case 'draft_purchase_order': {
      const itemId = String(args.itemId)
      const item = Q.getInventoryItems().find((i) => i.id === itemId)
      const sug = Q.computeReorderSuggestions().find((s) => s.itemId === itemId)
      return {
        kind: 'purchase-order',
        label: item
          ? `Reorder · ${item.name} · ${sug?.suggestedQty ?? 0} ${item.unit}`
          : `Purchase order ${itemId}`,
        meta: item && sug
          ? `${item.vendor} · ${formatCurrency(sug.suggestedCost)}`
          : undefined,
        payload: {
          itemId,
          item,
          suggestion: sug,
        },
        wouldBlock: false,
      }
    }

    case 'draft_monthly_close_package': {
      const month = String(args.month ?? 'May 2026')
      const close = Q.getMonthlyClose(month)
      return {
        kind: 'report-package',
        label: `Monthly close · ${month} · send to CPA`,
        meta: close
          ? `Net income ${formatCurrency(close.netIncome)}`
          : undefined,
        payload: { month, close },
        wouldBlock: false,
      }
    }

    case 'cancel_appointment': {
      const appointmentId = String(args.appointmentId)
      return {
        kind: 'schedule-change',
        label: `Cancel · appointment ${appointmentId}`,
        meta: args.reason ? String(args.reason) : 'No reason provided',
        payload: {
          appointmentId,
          reason: args.reason,
        },
        wouldBlock: false,
      }
    }

    case 'reschedule_appointment': {
      const appointmentId = String(args.appointmentId)
      return {
        kind: 'schedule-change',
        label: `Reschedule · appointment ${appointmentId}`,
        meta: `To ${args.newTimeSlot}`,
        payload: {
          appointmentId,
          newTimeSlot: args.newTimeSlot,
        },
        wouldBlock: false,
      }
    }

    case 'update_inventory_par_level': {
      const itemId = String(args.itemId)
      const item = Q.getInventoryItems().find((i) => i.id === itemId)
      return {
        kind: 'inventory-update',
        label: item
          ? `Adjust par · ${item.name} · new level ${args.newParLevel}`
          : `Update par ${itemId}`,
        meta: item
          ? `${item.vendor} · current ${item.par}`
          : undefined,
        payload: {
          itemId,
          newParLevel: args.newParLevel,
        },
        wouldBlock: false,
      }
    }
  }
}


function formatCurrency(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US')
}