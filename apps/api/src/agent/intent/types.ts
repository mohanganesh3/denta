import { z } from 'zod'

export const AgentDomainSchema = z.enum([
  'global',
  'production',
  'collections',
  'new-patients',
  'moneyball',
  'ar-aging',
  'claims',
  'claims-review',
  'claims-posted',
  'providers',
  'hygiene-recall',
  'schedule',
  'phone',
  'payroll',
  'inventory',
  'reports',
  'refusal',
])

export const AgentGoalSchema = z.enum([
  'summarize',
  'explain_driver',
  'compare',
  'find_opportunity',
  'prepare_action',
  'review_exceptions',
  'answer_general',
  'refuse',
])

export const AgentTimeRangeSchema = z.enum([
  'today',
  'tomorrow',
  'this_week',
  'this_month',
  'current_period',
  'current_close',
  'unspecified',
])

export const RequestedActionSchema = z.enum([
  'none',
  'queue_outreach',
  'draft_claim_appeal',
  'review_and_post_claim',
  'stage_payroll',
  'draft_purchase_order',
  'draft_report_package',
  'unsafe_direct_side_effect',
])

export const RiskLevelSchema = z.enum(['none', 'review_required', 'blocked'])

export const DataNeedSchema = z.enum([
  'practice',
  'kpis',
  'benchmarks',
  'production_breakdown',
  'collections_breakdown',
  'ar_aging',
  'stalled_claims',
  'claims_pipeline',
  'carrier_claim_health',
  'claims_review',
  'claims_posted',
  'providers',
  'hygiene_recall',
  'schedule_today',
  'schedule_tomorrow',
  'schedule_gaps',
  'treatment_plans',
  'phone_calls',
  'payroll',
  'inventory',
  'monthly_close',
  'new_patients',
])

export const EntitySchema = z.object({
  type: z.enum(['provider', 'carrier', 'procedure_code', 'patient', 'metric', 'item', 'claim_id', 'unknown']),
  value: z.string().min(1),
})

export const AgentIntentSchema = z.object({
  domain: AgentDomainSchema,
  goal: AgentGoalSchema,
  entities: z.array(EntitySchema),
  timeRange: AgentTimeRangeSchema,
  requestedAction: RequestedActionSchema,
  riskLevel: RiskLevelSchema,
  dataNeeds: z.array(DataNeedSchema),
  approvalMayBeRequired: z.boolean(),
  confidence: z.number().min(0).max(1),
  routeReason: z.string().min(1),
})

export type AgentDomain = z.infer<typeof AgentDomainSchema>
export type AgentGoal = z.infer<typeof AgentGoalSchema>
export type AgentTimeRange = z.infer<typeof AgentTimeRangeSchema>
export type RequestedAction = z.infer<typeof RequestedActionSchema>
export type RiskLevel = z.infer<typeof RiskLevelSchema>
export type DataNeed = z.infer<typeof DataNeedSchema>
export type AgentEntity = z.infer<typeof EntitySchema>
export type AgentIntent = z.infer<typeof AgentIntentSchema>
