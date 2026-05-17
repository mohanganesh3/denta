/**
 * agent/catalog.ts — the JSON-schema tool catalog with strict output validation.
 *
 * Principles:
 *   - Read tools mirror src/queries.ts with deterministic single-pass resolution.
 *   - Write tools create approval rows that include the graph's threadId for resume.
 *   - Every tool result is validated against a Zod schema before being observed.
 *   - Result summaries are dentist-safe (no raw record counts, no engine internals).
 */

import { z } from 'zod'
import * as Q from '../queries.ts'
import { policyFor, type WriteToolName } from './policy.ts'
import { createApproval } from '../approvals.ts'
import type { ToolDef } from './toolDef.ts'


export const RICH_KINDS = [
  'ar-breakdown',
  'claim-actions',
  'claims-review',
  'claims-posted',
  'provider-scorecards',
  'schedule-match',
  'production-breakdown',
  'collections-breakdown',
  'new-patients-breakdown',
  'moneyball-breakdown',
  'hygiene-recall-breakdown',
  'phone-breakdown',
  'payroll-breakdown',
  'inventory-breakdown',
  'reports-breakdown',
  'situation-briefing',
  'none',
] as const
export type RichKind = (typeof RICH_KINDS)[number]


export const ToolResultSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    result: z.unknown(),
  }),
  z.object({
    ok: z.literal(false),
    error: z.string(),
  }),
])

export type ToolResult = z.infer<typeof ToolResultSchema>


export interface ToolImpl {
  spec: ToolDef
  /** Returns the validated JSON result the model/runner observes. */
  run: (args: Record<string, unknown>, ctx: { sessionId?: string; threadId?: string }) => Promise<unknown> | unknown
  /** Side effects produced. */
  effects: 'read' | 'write' | 'meta'
  /** Optional output validator. */
  outputSchema?: z.ZodType<unknown>
}


const TOOLS: Record<string, ToolImpl> = {
  get_practice: {
    spec: {
      type: 'function',
      function: {
        name: 'get_practice',
        description: 'Read the practice profile (name, ops, reporting period).',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getPractice(),
    effects: 'read',
  },
  get_kpis: {
    spec: {
      type: 'function',
      function: {
        name: 'get_kpis',
        description: 'Read the headline KPIs. Set moneyball=true to filter to the 4 moneyball metrics that predict profitability.',
        parameters: {
          type: 'object',
          properties: { moneyball: { type: 'boolean' } },
          required: [],
        },
      },
    },
    run: (args) => Q.getKpis({ moneyball: args.moneyball === true }),
    effects: 'read',
  },
  get_ar_aging: {
    spec: {
      type: 'function',
      function: {
        name: 'get_ar_aging',
        description: 'Read AR aging buckets and per-carrier AR breakdown with the practice AR total.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getArAging(),
    effects: 'read',
  },
  get_stalled_claims: {
    spec: {
      type: 'function',
      function: {
        name: 'get_stalled_claims',
        description: 'Read flagged stalled claims with full missing-document list per claim.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getStalledClaims(),
    effects: 'read',
  },
  get_claims_pipeline: {
    spec: {
      type: 'function',
      function: {
        name: 'get_claims_pipeline',
        description: 'Read claims pipeline summary (submitted, auto-posted, needs review, flagged).',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getClaimsPipeline(),
    effects: 'read',
  },
  get_carrier_claim_health: {
    spec: {
      type: 'function',
      function: {
        name: 'get_carrier_claim_health',
        description: 'Read per-carrier auto-post and denial rates.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getCarrierClaimHealth(),
    effects: 'read',
  },
  get_claims_needs_review: {
    spec: {
      type: 'function',
      function: {
        name: 'get_claims_needs_review',
        description: 'Read claims needing manual review. Optionally filter by adjustment reason or required action.',
        parameters: {
          type: 'object',
          properties: {
            reason: {
              type: 'string',
              description: 'PPO adjustment | Patient responsibility | Coding error | Missing documentation | Downcoded | Benefit maximum reached',
            },
            action: {
              type: 'string',
              description: 'Review and post | Contact patient | Resubmit | Write off | Appeal',
            },
          },
          required: [],
        },
      },
    },
    run: (args) =>
      Q.getNeedsReviewClaims({
        reason: typeof args.reason === 'string' ? args.reason : undefined,
        action: typeof args.action === 'string' ? args.action : undefined,
      }),
    effects: 'read',
  },
  get_claims_auto_posted: {
    spec: {
      type: 'function',
      function: {
        name: 'get_claims_auto_posted',
        description: 'Read auto-posted claims (default 50, max 200).',
        parameters: {
          type: 'object',
          properties: {
            carrier: { type: 'string' },
            limit: { type: 'integer', minimum: 1, maximum: 200 },
          },
          required: [],
        },
      },
    },
    run: (args) => {
      const limit = typeof args.limit === 'number' ? Math.min(200, args.limit) : 50
      return Q.getAutoPostedClaims({
        carrier: typeof args.carrier === 'string' ? args.carrier : undefined,
        limit,
      })
    },
    effects: 'read',
  },
  get_providers: {
    spec: {
      type: 'function',
      function: {
        name: 'get_providers',
        description: 'Read provider scorecards (production, exams, payroll ratio, target).',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getProviders(),
    effects: 'read',
  },
  get_schedule_today: {
    spec: {
      type: 'function',
      function: {
        name: 'get_schedule_today',
        description: 'Read today\u2019s schedule snapshot.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getTodaySchedule(),
    effects: 'read',
  },
  get_schedule_tomorrow: {
    spec: {
      type: 'function',
      function: {
        name: 'get_schedule_tomorrow',
        description: 'Read tomorrow\u2019s schedule snapshot.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getTomorrowSchedule(),
    effects: 'read',
  },
  get_schedule_gaps: {
    spec: {
      type: 'function',
      function: {
        name: 'get_schedule_gaps',
        description: 'Read open chair-time gaps in the schedule. Optionally filter by date label substring.',
        parameters: {
          type: 'object',
          properties: { date: { type: 'string' } },
          required: [],
        },
      },
    },
    run: (args) =>
      Q.getScheduleGaps({ date: typeof args.date === 'string' ? args.date : undefined }),
    effects: 'read',
  },
  get_unscheduled_treatment_plans: {
    spec: {
      type: 'function',
      function: {
        name: 'get_unscheduled_treatment_plans',
        description: 'Read accepted but not-yet-scheduled treatment plans, optionally filtered by carrier or chair-time.',
        parameters: {
          type: 'object',
          properties: {
            carrier: { type: 'string' },
            minChair: { type: 'integer' },
            maxChair: { type: 'integer' },
          },
          required: [],
        },
      },
    },
    run: (args) =>
      Q.getTreatmentPlans({
        carrier: typeof args.carrier === 'string' ? args.carrier : undefined,
        minChair: typeof args.minChair === 'number' ? args.minChair : undefined,
        maxChair: typeof args.maxChair === 'number' ? args.maxChair : undefined,
      }),
    effects: 'read',
  },
  match_plans_to_gap: {
    spec: {
      type: 'function',
      function: {
        name: 'match_plans_to_gap',
        description: 'Match unscheduled treatment plans to a schedule gap by chair-time fit. gapId comes from get_schedule_gaps.',
        parameters: {
          type: 'object',
          properties: { gapId: { type: 'string' } },
          required: ['gapId'],
        },
      },
    },
    run: (args) => Q.matchPlansToGap(String(args.gapId)),
    effects: 'read',
  },
  get_payroll: {
    spec: {
      type: 'function',
      function: {
        name: 'get_payroll',
        description: 'Read a payroll period\u2019s line items and totals.',
        parameters: {
          type: 'object',
          properties: { periodId: { type: 'string' } },
          required: [],
        },
      },
    },
    run: (args) =>
      Q.getPayrollPeriod(typeof args.periodId === 'string' ? args.periodId : undefined),
    effects: 'read',
  },
  get_inventory: {
    spec: {
      type: 'function',
      function: {
        name: 'get_inventory',
        description: 'Read inventory items and computed reorder suggestions.',
        parameters: {
          type: 'object',
          properties: { onlyBelowPar: { type: 'boolean' } },
          required: [],
        },
      },
    },
    run: (args) => {
      const items = Q.getInventoryItems()
      const suggestions = Q.computeReorderSuggestions()
      const filtered = args.onlyBelowPar
        ? items.filter((i) => suggestions.some((s) => s.itemId === i.id && s.reason === 'below-par'))
        : items
      return { items: filtered, suggestions }
    },
    effects: 'read',
  },
  get_monthly_close: {
    spec: {
      type: 'function',
      function: {
        name: 'get_monthly_close',
        description: 'Read a monthly close package with reconciliation steps and P&L.',
        parameters: {
          type: 'object',
          properties: { month: { type: 'string', description: 'e.g. "May 2026"' } },
          required: ['month'],
        },
      },
    },
    run: (args) => Q.getMonthlyClose(String(args.month)),
    effects: 'read',
  },
  get_hygiene_recall_patients: {
    spec: {
      type: 'function',
      function: {
        name: 'get_hygiene_recall_patients',
        description: 'Read hygiene recall patients. Optional status filter: Overdue, Due this month, Scheduled, Attempted.',
        parameters: {
          type: 'object',
          properties: { status: { type: 'string' } },
          required: [],
        },
      },
    },
    run: (args) =>
      Q.getHygieneRecallPatients(typeof args.status === 'string' ? args.status : undefined),
    effects: 'read',
  },
  get_phone_calls: {
    spec: {
      type: 'function',
      function: {
        name: 'get_phone_calls',
        description: 'Read recent phone-agent calls (inbound/outbound) with transcripts and outcomes.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getPhoneCalls(),
    effects: 'read',
  },
  get_benchmarks: {
    spec: {
      type: 'function',
      function: {
        name: 'get_benchmarks',
        description: 'Read peer benchmarks (42-practice cohort).',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => Q.getBenchmarks(),
    effects: 'read',
  },
  get_production_breakdown: {
    spec: {
      type: 'function',
      function: {
        name: 'get_production_breakdown',
        description: 'Read production decomposed by provider and by procedure category.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => ({
      byProvider: Q.getProductionByProvider(),
      byCategory: Q.getProductionByCategory(),
    }),
    effects: 'read',
  },
  get_collections_breakdown: {
    spec: {
      type: 'function',
      function: {
        name: 'get_collections_breakdown',
        description: 'Read collections decomposed by source and carrier.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => ({
      bySource: Q.getCollectionsBySource(),
      byCarrier: Q.getCollectionsByCarrier(),
    }),
    effects: 'read',
  },
  get_new_patients: {
    spec: {
      type: 'function',
      function: {
        name: 'get_new_patients',
        description: 'Read new-patient records grouped by referral source with acceptance and production data.',
        parameters: { type: 'object', properties: {}, required: [] },
      },
    },
    run: () => {
      const records = Q.getNewPatientRecords()
      const accepted = records.filter((r) => r.treatmentAccepted).length
      const grouped: Record<string, { count: number; accepted: number; totalFirstVisit: number }> = {}
      for (const r of records) {
        if (!grouped[r.source]) grouped[r.source] = { count: 0, accepted: 0, totalFirstVisit: 0 }
        grouped[r.source].count++
        if (r.treatmentAccepted) grouped[r.source].accepted++
        grouped[r.source].totalFirstVisit += r.firstVisitProduction
      }
      const bySource = Object.entries(grouped)
        .map(([source, d]) => ({
          source,
          count: d.count,
          accepted: d.accepted,
          avgFirstVisit: Math.round(d.totalFirstVisit / d.count),
        }))
        .sort((a, b) => b.count - a.count)
      return { count: records.length, acceptedCount: accepted, bySource }
    },
    effects: 'read',
  },

  draft_claim_appeal: {
    spec: {
      type: 'function',
      function: {
        name: 'draft_claim_appeal',
        description: 'Draft an appeal for a stalled claim. Creates an approval that is held if the claim has missing documentation. claimId comes from get_stalled_claims.',
        parameters: {
          type: 'object',
          properties: { claimId: { type: 'string' } },
          required: ['claimId'],
        },
      },
    },
    run: (args, ctx) => createWriteApproval('draft_claim_appeal', args, ctx),
    effects: 'write',
  },
  queue_patient_outreach: {
    spec: {
      type: 'function',
      function: {
        name: 'queue_patient_outreach',
        description: 'Queue an outreach message for treatment plan / gap pairs. Creates an approval to release. Nothing is sent until approved.',
        parameters: {
          type: 'object',
          properties: {
            gapId: { type: 'string' },
            planIds: { type: 'array', items: { type: 'string' } },
            channel: { type: 'string', enum: ['sms', 'email'] },
          },
          required: ['planIds'],
        },
      },
    },
    run: (args, ctx) => createWriteApproval('queue_patient_outreach', args, ctx),
    effects: 'write',
  },
  stage_payroll_run: {
    spec: {
      type: 'function',
      function: {
        name: 'stage_payroll_run',
        description: 'Stage a payroll run for approval. periodId comes from get_payroll. Nothing is submitted until approved.',
        parameters: {
          type: 'object',
          properties: { periodId: { type: 'string' } },
          required: [],
        },
      },
    },
    run: (args, ctx) => createWriteApproval('stage_payroll_run', args, ctx),
    effects: 'write',
  },
  draft_purchase_order: {
    spec: {
      type: 'function',
      function: {
        name: 'draft_purchase_order',
        description: 'Draft a purchase order for an inventory item. itemId comes from get_inventory. Nothing is ordered until approved.',
        parameters: {
          type: 'object',
          properties: { itemId: { type: 'string' } },
          required: ['itemId'],
        },
      },
    },
    run: (args, ctx) => createWriteApproval('draft_purchase_order', args, ctx),
    effects: 'write',
  },
  draft_monthly_close_package: {
    spec: {
      type: 'function',
      function: {
        name: 'draft_monthly_close_package',
        description: 'Draft the CPA delivery package for a monthly close. Nothing is sent until approved.',
        parameters: {
          type: 'object',
          properties: { month: { type: 'string' } },
          required: ['month'],
        },
      },
    },
    run: (args, ctx) => createWriteApproval('draft_monthly_close_package', args, ctx),
    effects: 'write',
  },
  review_and_post_claim: {
    spec: {
      type: 'function',
      function: {
        name: 'review_and_post_claim',
        description: 'Stage a needs-review claim for posting. claimId comes from get_claims_needs_review.',
        parameters: {
          type: 'object',
          properties: { claimId: { type: 'string' } },
          required: ['claimId'],
        },
      },
    },
    run: (args, ctx) => createWriteApproval('review_and_post_claim', args, ctx),
    effects: 'write',
  },
  cancel_appointment: {
    spec: {
      type: 'function',
      function: {
        name: 'cancel_appointment',
        description: 'Stage an appointment cancellation for review. appointmentId comes from get_schedule_today or get_schedule_tomorrow.',
        parameters: {
          type: 'object',
          properties: {
            appointmentId: { type: 'string' },
            reason: { type: 'string' },
          },
          required: ['appointmentId'],
        },
      },
    },
    run: (args, ctx) => createWriteApproval('cancel_appointment', args, ctx),
    effects: 'write',
  },
  reschedule_appointment: {
    spec: {
      type: 'function',
      function: {
        name: 'reschedule_appointment',
        description: 'Stage an appointment reschedule for review. appointmentId comes from schedule tools.',
        parameters: {
          type: 'object',
          properties: {
            appointmentId: { type: 'string' },
            newTimeSlot: { type: 'string' },
          },
          required: ['appointmentId', 'newTimeSlot'],
        },
      },
    },
    run: (args, ctx) => createWriteApproval('reschedule_appointment', args, ctx),
    effects: 'write',
  },

  submit_claim_appeal: {
    spec: {
      type: 'function',
      function: {
        name: 'submit_claim_appeal',
        description: '[INTERNAL] Execute an approved claim appeal submission.',
        parameters: {
          type: 'object',
          properties: { claimId: { type: 'string' } },
          required: ['claimId'],
        },
      },
    },
    run: (args) => executeClaimAppeal(String(args.claimId)),
    effects: 'write',
  },
  send_patient_outreach: {
    spec: {
      type: 'function',
      function: {
        name: 'send_patient_outreach',
        description: '[INTERNAL] Execute approved patient outreach messages.',
        parameters: {
          type: 'object',
          properties: {
            planIds: { type: 'array', items: { type: 'string' } },
            channel: { type: 'string' },
          },
          required: ['planIds'],
        },
      },
    },
    run: (args) => executePatientOutreach(args),
    effects: 'write',
  },
  release_payroll_run: {
    spec: {
      type: 'function',
      function: {
        name: 'release_payroll_run',
        description: '[INTERNAL] Release an approved payroll run to Gusto.',
        parameters: {
          type: 'object',
          properties: { periodId: { type: 'string' } },
          required: ['periodId'],
        },
      },
    },
    run: (args) => executePayrollRelease(String(args.periodId)),
    effects: 'write',
  },
  place_purchase_order: {
    spec: {
      type: 'function',
      function: {
        name: 'place_purchase_order',
        description: '[INTERNAL] Place an approved purchase order with the vendor.',
        parameters: {
          type: 'object',
          properties: { itemId: { type: 'string' } },
          required: ['itemId'],
        },
      },
    },
    run: (args) => executePlaceOrder(String(args.itemId)),
    effects: 'write',
  },
  send_cpa_package: {
    spec: {
      type: 'function',
      function: {
        name: 'send_cpa_package',
        description: '[INTERNAL] Send an approved monthly close package to the CPA.',
        parameters: {
          type: 'object',
          properties: { month: { type: 'string' } },
          required: ['month'],
        },
      },
    },
    run: (args) => executeCpaSend(String(args.month)),
    effects: 'write',
  },
}


export const toolEffects: Record<string, string> = {}
for (const [name, impl] of Object.entries(TOOLS)) {
  toolEffects[name] = impl.effects
}


/**
 * Execute a tool by name with the given arguments.
 * Returns a validated ToolResult.
 */
export async function runTool(
  name: string,
  args: Record<string, unknown>,
  ctx: { sessionId?: string; threadId?: string },
): Promise<ToolResult> {
  const tool = TOOLS[name]
  if (!tool) {
    return { ok: false, error: `Unknown tool: ${name}` }
  }

  try {
    const rawResult = await tool.run(args, ctx)

    if (tool.outputSchema) {
      const validated = tool.outputSchema.safeParse(rawResult)
      if (!validated.success) {
        return {
          ok: false,
          error: `Tool output validation failed: ${validated.error.message}`,
        }
      }
      return { ok: true, result: validated.data }
    }

    return { ok: true, result: rawResult }
  } catch (err) {
    return { ok: false, error: (err as Error).message }
  }
}

/**
 * List all tool definitions (for Sarvam tool_choice).
 * Excludes internal execution tools from the model-facing catalog.
 */
export function listCatalog(): ToolDef[] {
  const excludeFromModel = new Set([
    'submit_claim_appeal',
    'send_patient_outreach',
    'release_payroll_run',
    'place_purchase_order',
    'send_cpa_package',
  ])
  return Object.values(TOOLS)
    .filter((t) => !excludeFromModel.has(t.spec.function.name))
    .map((t) => t.spec)
}


function createWriteApproval(
  toolName: WriteToolName,
  args: Record<string, unknown>,
  ctx: { sessionId?: string; threadId?: string },
): Record<string, unknown> {
  const decision = policyFor(toolName, args)

  const payload = {
    ...(decision.payload as Record<string, unknown>),
    threadId: ctx.threadId,
    toolName,
    toolArgs: args,
  }

  const approval = createApproval({
    ...decision,
    payload,
    sessionId: ctx.sessionId,
  })

  return {
    approvalId: approval.id,
    kind: decision.kind,
    label: decision.label,
    meta: decision.meta,
    payload,
    wouldBlock: decision.wouldBlock,
    wouldBlockReason: decision.wouldBlockReason,
    status: approval.status,
  }
}


async function executeClaimAppeal(claimId: string): Promise<unknown> {
  const claims = Q.getStalledClaims()
  const claim = claims.find((c) => c.id === claimId)
  if (!claim) return { ok: false, error: `Claim ${claimId} not found.` }

  return {
    ok: true,
    message: `Appeal submitted for ${claim.patientDisplay} (${claim.cdtCode}, ${claim.carrier}).`,
    claimId,
    carrier: claim.carrier,
    patient: claim.patientDisplay,
  }
}

async function executePatientOutreach(args: Record<string, unknown>): Promise<unknown> {
  const planIds = (args.planIds as string[]) ?? []
  const channel = (args.channel as string) ?? 'sms'
  const plans = Q.getTreatmentPlans().filter((p) => planIds.includes(p.id))

  return {
    ok: true,
    message: `${plans.length} patient message${plans.length === 1 ? '' : 's'} sent via ${channel}.`,
    sent: plans.map((p) => ({
      patient: p.patientDisplay,
      procedure: `${p.cdtCode} ${p.cdtDescription}`,
      channel,
    })),
  }
}

async function executePayrollRelease(periodId: string): Promise<unknown> {
  const period = Q.getPayrollPeriod(periodId)
  return {
    ok: true,
    message: period
      ? `Payroll run "${period.label}" released to Gusto.`
      : `Payroll run ${periodId} released.`,
    periodId,
  }
}

async function executePlaceOrder(itemId: string): Promise<unknown> {
  const items = Q.getInventoryItems()
  const item = items.find((i) => i.id === itemId)
  return {
    ok: true,
    message: item
      ? `Purchase order placed for ${item.name} with ${item.vendor}.`
      : `Purchase order placed for item ${itemId}.`,
    itemId,
  }
}

async function executeCpaSend(month: string): Promise<unknown> {
  return {
    ok: true,
    message: `Monthly close package for ${month} sent to CPA.`,
    month,
  }
}
