import { z } from 'zod'

export const MoneySchema = z.object({
  cents: z.number().int(),
  display: z.string().min(1)
})

export const BenchmarkSchema = z.object({
  value: z.number().nullable(),
  display: z.string().min(1),
  peer_median: z.number().nullable(),
  peer_median_display: z.string().min(1),
  top_quartile: z.number().nullable(),
  top_quartile_display: z.string().min(1),
  status: z.enum(['healthy', 'watch', 'flagged'])
})

export const SourceBadgeSchema = z.object({
  source: z.enum(['Dentrix', 'QuickBooks', 'Gusto', 'Sarvam', 'Denta']),
  label: z.string().min(1)
})

export const ProductionBreakdownCardSchema = z.object({
  card_type: z.literal('production_breakdown'),
  title: z.string().min(1),
  gross_production: MoneySchema,
  net_production_per_exam: BenchmarkSchema,
  category_rows: z.array(z.object({
    category: z.string().min(1),
    production: MoneySchema,
    share_pct: z.number().min(0).max(100).nullable()
  })),
  action_focus: z.string().min(1),
  sources: z.array(SourceBadgeSchema)
})

export const CollectionsCardSchema = z.object({
  card_type: z.literal('collections_breakdown'),
  title: z.string().min(1),
  collections: MoneySchema,
  collection_rate: BenchmarkSchema,
  by_carrier: z.array(z.object({
    carrier: z.string().min(1),
    collected: MoneySchema,
    rate_pct: z.number().min(0).max(100).nullable()
  })),
  operational_note: z.string().min(1),
  sources: z.array(SourceBadgeSchema)
})

export const ARAgingCardSchema = z.object({
  card_type: z.literal('ar_aging'),
  title: z.string().min(1),
  total_ar: MoneySchema,
  ar_90_plus: MoneySchema,
  ar_90_plus_pct: z.number().min(0).max(100).nullable(),
  peer_median_pct: z.number().min(0).max(100).nullable(),
  top_quartile_pct: z.number().min(0).max(100).nullable(),
  carrier_rows: z.array(z.object({
    carrier: z.string().min(1),
    current: MoneySchema,
    days_31_60: MoneySchema,
    days_61_90: MoneySchema,
    days_90_plus: MoneySchema,
    total: MoneySchema
  })),
  driver: z.string().min(1),
  sources: z.array(SourceBadgeSchema)
})

export const ScheduleRecoveryCardSchema = z.object({
  card_type: z.literal('schedule_recovery'),
  title: z.string().min(1),
  opening: z.object({
    date_label: z.string().min(1),
    start_time: z.string().min(1),
    end_time: z.string().min(1),
    chair_minutes: z.number().int().positive(),
    chair_label: z.string().min(1)
  }),
  accepted_unscheduled_count: z.number().int().nonnegative(),
  candidates: z.array(z.object({
    patient_id: z.string().min(1),
    patient_name: z.string().min(1),
    procedure_code: z.string().min(1),
    procedure_label: z.string().min(1),
    chair_minutes: z.number().int().positive(),
    carrier: z.string().min(1),
    accepted_on: z.string().min(1),
    fee: MoneySchema,
    individually_fits: z.boolean()
  })),
  estimated_pipeline: MoneySchema,
  booking_rule: z.literal('first_acceptance_books'),
  sources: z.array(SourceBadgeSchema)
})

export const MoneyballCardSchema = z.object({
  card_type: z.literal('moneyball_metrics'),
  title: z.string().min(1),
  metrics: z.array(z.object({
    key: z.string().min(1),
    label: z.string().min(1),
    benchmark: BenchmarkSchema,
    why_it_matters: z.string().min(1)
  })),
  priority_metric_key: z.string().min(1),
  recommendation: z.string().min(1),
  sources: z.array(SourceBadgeSchema)
})

export const ProviderScorecardCardSchema = z.object({
  card_type: z.literal('provider_scorecards'),
  title: z.string().min(1),
  providers: z.array(z.object({
    provider_id: z.string().min(1),
    name: z.string().min(1),
    role: z.enum(['Doctor', 'Hygienist']),
    net_production_per_exam: MoneySchema,
    exams: z.number().int().nonnegative(),
    net_production: MoneySchema,
    payroll_ratio_pct: z.number().min(0).max(100).nullable(),
    target_ratio_pct: z.number().min(0).max(100).nullable(),
    interpretation: z.string().min(1)
  })),
  practice_average: MoneySchema,
  sources: z.array(SourceBadgeSchema)
})

export const NewPatientsCardSchema = z.object({
  card_type: z.literal('new_patients'),
  title: z.string().min(1),
  total_new_patients: z.number().int().nonnegative(),
  accepted_treatment_count: z.number().int().nonnegative(),
  referral_sources: z.array(z.object({
    source: z.string().min(1),
    patient_count: z.number().int().nonnegative(),
    accepted_count: z.number().int().nonnegative(),
    average_value: MoneySchema
  })),
  growth_driver: z.string().min(1),
  sources: z.array(SourceBadgeSchema)
})

export const PayrollCardSchema = z.object({
  card_type: z.literal('payroll_review'),
  title: z.string().min(1),
  period: z.string().min(1),
  total_payroll: MoneySchema,
  payroll_pct_of_production: z.number().min(0).max(100).nullable(),
  line_items: z.array(z.object({
    provider_id: z.string().min(1),
    name: z.string().min(1),
    role: z.string().min(1),
    hours: z.number().nonnegative(),
    gross_pay: MoneySchema,
    payroll_ratio_pct: z.number().min(0).max(100).nullable(),
    flag: z.enum(['none', 'watch', 'review'])
  })),
  interpretation: z.string().min(1),
  sources: z.array(SourceBadgeSchema)
})

export const InventoryCardSchema = z.object({
  card_type: z.literal('inventory_review'),
  title: z.string().min(1),
  items: z.array(z.object({
    item_id: z.string().min(1),
    name: z.string().min(1),
    supplier: z.string().min(1),
    on_hand: z.number().nonnegative(),
    unit: z.string().min(1),
    par_level: z.number().nonnegative(),
    reorder_quantity: z.number().nonnegative(),
    estimated_cost: MoneySchema,
    procedure_links: z.array(z.string().min(1))
  })),
  total_estimated_cost: MoneySchema,
  urgency: z.enum(['routine', 'tomorrow', 'today']),
  sources: z.array(SourceBadgeSchema)
})

export const MonthlyCloseCardSchema = z.object({
  card_type: z.literal('monthly_close'),
  title: z.string().min(1),
  month: z.string().min(1),
  gross_production: MoneySchema,
  write_offs: MoneySchema,
  net_collections: MoneySchema,
  ar_shift: MoneySchema,
  pnl_rows: z.array(z.object({
    label: z.string().min(1),
    amount: MoneySchema,
    status: z.enum(['complete', 'needs_review', 'missing'])
  })),
  ready_for_cpa: z.boolean(),
  sources: z.array(SourceBadgeSchema)
})

export const PhoneWorkflowCardSchema = z.object({
  card_type: z.literal('phone_workflow'),
  title: z.string().min(1),
  calls: z.array(z.object({
    call_id: z.string().min(1),
    direction: z.enum(['inbound', 'outbound']),
    outcome: z.enum(['scheduled', 'escalated', 'callback', 'no_answer']),
    topic: z.string().min(1),
    safety_note: z.string().min(1),
    transcript_preview: z.array(z.string().min(1))
  })),
  escalation_policy: z.string().min(1),
  sources: z.array(SourceBadgeSchema)
})

export const ClaimsExceptionCardSchema = z.object({
  card_type: z.literal('claims_exception'),
  title: z.string().min(1),
  claims: z.array(z.object({
    claim_id: z.string().min(1),
    patient_name: z.string().min(1),
    procedure_code: z.string().min(1),
    procedure_label: z.string().min(1),
    carrier: z.string().min(1),
    amount: MoneySchema,
    days_outstanding: z.number().int().nonnegative(),
    missing_documents: z.array(z.string().min(1)),
    appeal_draft: z.string().min(1),
    submission_status: z.enum(['draft_ready', 'blocked_missing_documents', 'submitted'])
  })),
  total_at_risk: MoneySchema,
  sources: z.array(SourceBadgeSchema)
})

export const FallbackCardSchema = z.object({
  card_type: z.literal('fallback'),
  title: z.string().min(1),
  message: z.string().min(1),
  recovery_action: z.string().min(1),
  sources: z.array(SourceBadgeSchema)
})

export const ViewModelUnionSchema = z.discriminatedUnion('card_type', [
  ProductionBreakdownCardSchema,
  CollectionsCardSchema,
  ARAgingCardSchema,
  ScheduleRecoveryCardSchema,
  MoneyballCardSchema,
  ProviderScorecardCardSchema,
  NewPatientsCardSchema,
  PayrollCardSchema,
  InventoryCardSchema,
  MonthlyCloseCardSchema,
  PhoneWorkflowCardSchema,
  ClaimsExceptionCardSchema,
  FallbackCardSchema
])

export type Money = z.infer<typeof MoneySchema>
export type Benchmark = z.infer<typeof BenchmarkSchema>
export type SourceBadge = z.infer<typeof SourceBadgeSchema>
export type ViewModelUnion = z.infer<typeof ViewModelUnionSchema>
