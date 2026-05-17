import { z } from 'zod'

export const DentalWorkflowIntentSchema = z.enum([
  'production_review',
  'collections_review',
  'new_patients',
  'moneyball_metrics',
  'provider_scorecards',
  'ar_aging',
  'schedule_recovery',
  'claims_exception',
  'phone_workflow',
  'payroll_review',
  'inventory_review',
  'monthly_close',
  'chitchat',
  'clarification_needed'
])

export const DentalDataSourceSchema = z.enum(['dentrix', 'quickbooks', 'gusto'])

export const TimeScopeSchema = z.enum([
  'today',
  'tomorrow',
  'this_week',
  'this_month',
  'custom',
  'unspecified'
])

export const DentalIntentClassificationSchema = z.object({
  intent: DentalWorkflowIntentSchema,
  confidence: z.number().min(0).max(1),
  required_sources: z.array(DentalDataSourceSchema),
  requires_approval: z.boolean(),
  time_scope: TimeScopeSchema,
  clarification_question: z.string().min(1).nullable()
})

export type DentalWorkflowIntent = z.infer<typeof DentalWorkflowIntentSchema>
export type DentalDataSource = z.infer<typeof DentalDataSourceSchema>
export type TimeScope = z.infer<typeof TimeScopeSchema>
export type DentalIntentClassification = z.infer<typeof DentalIntentClassificationSchema>
