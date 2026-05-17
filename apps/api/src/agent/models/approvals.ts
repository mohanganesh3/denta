import { z } from 'zod'
import { ViewModelUnionSchema } from './viewModels.ts'

const BlockingGuardrailSchema = z.object({
  code: z.string().min(1),
  label: z.string().min(1),
  is_blocking: z.boolean()
})

const ResumePayloadSchema = z.object({
  approved: z.boolean(),
  item_id: z.string().min(1),
  action: z.enum(['release', 'skip'])
})

const ApprovalBaseSchema = z.object({
  item_id: z.string().min(1),
  thread_id: z.string().min(1),
  workflow_id: z.string().min(1),
  status: z.enum([
    'pending',
    'sending',
    'approved-cleared',
    'approved-blocked',
    'skipped',
    'failed'
  ]),
  blocking_guardrails: z.array(BlockingGuardrailSchema),
  display_card: ViewModelUnionSchema,
  resume_payload: ResumePayloadSchema,
  error_message: z.string().nullable()
})

export const OutreachMessageDraftSchema = z.object({
  patient_id: z.string().min(1),
  patient_name: z.string().min(1),
  channel: z.enum(['sms', 'email']),
  message: z.string().min(1)
})

export const OutreachApprovalItemSchema = ApprovalBaseSchema.extend({
  approval_type: z.literal('outreach'),
  patient_ids: z.array(z.string().min(1)),
  slot_label: z.string().min(1),
  message_drafts: z.array(OutreachMessageDraftSchema),
  estimated_production_cents: z.number().int().nonnegative()
})

export const ClaimApprovalItemSchema = ApprovalBaseSchema.extend({
  approval_type: z.literal('claim'),
  claim_id: z.string().min(1),
  patient_name: z.string().min(1),
  procedure_code: z.string().min(1),
  blocking_docs: z.array(z.string().min(1)),
  appeal_draft: z.string().min(1)
})

export const PayrollApprovalItemSchema = ApprovalBaseSchema.extend({
  approval_type: z.literal('payroll'),
  period: z.string().min(1),
  total_amount_cents: z.number().int().nonnegative(),
  line_item_count: z.number().int().nonnegative(),
  flags: z.array(z.string().min(1))
})

export const InventoryOrderItemSchema = ApprovalBaseSchema.extend({
  approval_type: z.literal('inventory_order'),
  supplier: z.string().min(1),
  item_ids: z.array(z.string().min(1)),
  total_cost_cents: z.number().int().nonnegative(),
  urgency: z.enum(['routine', 'tomorrow', 'today'])
})

export const ReportPackageApprovalItemSchema = ApprovalBaseSchema.extend({
  approval_type: z.literal('report_package'),
  month: z.string().min(1),
  recipient_label: z.string().min(1),
  package_sections: z.array(z.string().min(1))
})

export const ApprovalItemUnionSchema = z.discriminatedUnion('approval_type', [
  OutreachApprovalItemSchema,
  ClaimApprovalItemSchema,
  PayrollApprovalItemSchema,
  InventoryOrderItemSchema,
  ReportPackageApprovalItemSchema
])

export const InterruptPayloadSchema = z.object({
  approval_item: ApprovalItemUnionSchema,
  context_card: ViewModelUnionSchema,
  resume_data_required: z.array(z.object({
    field: z.string().min(1),
    type: z.string().min(1)
  }))
})

export type BlockingGuardrail = z.infer<typeof BlockingGuardrailSchema>
export type ResumePayload = z.infer<typeof ResumePayloadSchema>
export type ApprovalItemUnion = z.infer<typeof ApprovalItemUnionSchema>
export type InterruptPayload = z.infer<typeof InterruptPayloadSchema>
