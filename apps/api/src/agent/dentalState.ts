import { z } from 'zod'
import { ApprovalItemUnionSchema, InterruptPayloadSchema } from './models/approvals.ts'
import { DentalDataSourceSchema, DentalIntentClassificationSchema } from './models/intent.ts'
import { DentistSafeSseEventSchema } from './models/sseEvents.ts'
import {
  DentrixDataSchema,
  GustoDataSchema,
  QuickBooksDataSchema,
  ToolFetchErrorSchema
} from './models/toolModels.ts'
import { ViewModelUnionSchema } from './models/viewModels.ts'

export const WorkflowStatusSchema = z.enum([
  'idle',
  'running',
  'interrupted',
  'complete',
  'error'
])

export const StructuredErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  recovery_action: z.string().min(1),
  is_retryable: z.boolean()
})

export const DentalPracticeStateSchema = z.object({
  thread_id: z.string().min(1),
  user_id: z.string().min(1),
  session_id: z.string().min(1),
  raw_query: z.string().min(1),
  query_source: z.enum(['text', 'voice', 'button', 'proactive']),
  intent: DentalIntentClassificationSchema.nullable(),
  required_sources: z.array(DentalDataSourceSchema),
  fetched_dentrix: DentrixDataSchema.nullable(),
  fetched_quickbooks: QuickBooksDataSchema.nullable(),
  fetched_gusto: GustoDataSchema.nullable(),
  fetch_errors: z.array(ToolFetchErrorSchema),
  view_models: z.array(ViewModelUnionSchema),
  approval_queue: z.array(ApprovalItemUnionSchema),
  interrupt_payload: InterruptPayloadSchema.nullable(),
  workflow_status: WorkflowStatusSchema,
  answer_text: z.string().nullable(),
  emitted_events: z.array(DentistSafeSseEventSchema),
  error: StructuredErrorSchema.nullable()
})

export type WorkflowStatus = z.infer<typeof WorkflowStatusSchema>
export type StructuredError = z.infer<typeof StructuredErrorSchema>
export type DentalPracticeState = z.infer<typeof DentalPracticeStateSchema>
