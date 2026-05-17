import { z } from 'zod'
import { ApprovalItemUnionSchema } from './approvals.ts'
import { DentalDataSourceSchema } from './intent.ts'
import { ViewModelUnionSchema } from './viewModels.ts'

export const DataSourceAttributionSchema = z.object({
  source: DentalDataSourceSchema,
  label: z.string().min(1),
  record_count: z.number().int().nonnegative().nullable()
})

export const StatusEventSchema = z.object({
  type: z.literal('status'),
  phase: z.enum(['idle', 'thinking', 'fetching', 'formatting', 'approval_needed', 'complete'])
})

export const CardEventSchema = z.object({
  type: z.literal('card'),
  card_type: z.string().min(1),
  data: ViewModelUnionSchema
})

export const ApprovalEventSchema = z.object({
  type: z.literal('approval_needed'),
  item: ApprovalItemUnionSchema
})

export const AnswerEventSchema = z.object({
  type: z.literal('answer'),
  text: z.string().min(1),
  sources: z.array(DataSourceAttributionSchema)
})

export const ErrorEventSchema = z.object({
  type: z.literal('error'),
  message: z.string().min(1),
  recovery_action: z.string().min(1),
  is_retryable: z.boolean()
})

export const DentistSafeSseEventSchema = z.discriminatedUnion('type', [
  StatusEventSchema,
  CardEventSchema,
  ApprovalEventSchema,
  AnswerEventSchema,
  ErrorEventSchema
])

export type DataSourceAttribution = z.infer<typeof DataSourceAttributionSchema>
export type DentistSafeSseEvent = z.infer<typeof DentistSafeSseEventSchema>
