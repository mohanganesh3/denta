export type DentalDataSource = 'dentrix' | 'quickbooks' | 'gusto'

export type Money = {
  cents: number
  display: string
}

export type Benchmark = {
  value: number | null
  display: string
  peer_median: number | null
  peer_median_display: string
  top_quartile: number | null
  top_quartile_display: string
  status: 'healthy' | 'watch' | 'flagged'
}

export type SourceBadge = {
  source: 'Dentrix' | 'QuickBooks' | 'Gusto' | 'Sarvam' | 'Denta'
  label: string
}

export type ProductionBreakdownCard = {
  card_type: 'production_breakdown'
  title: string
  gross_production: Money
  net_production_per_exam: Benchmark
  category_rows: Array<{
    category: string
    production: Money
    share_pct: number | null
  }>
  action_focus: string
  sources: SourceBadge[]
}

export type CollectionsCard = {
  card_type: 'collections_breakdown'
  title: string
  collections: Money
  collection_rate: Benchmark
  by_carrier: Array<{
    carrier: string
    collected: Money
    rate_pct: number | null
  }>
  operational_note: string
  sources: SourceBadge[]
}

export type ARAgingCard = {
  card_type: 'ar_aging'
  title: string
  total_ar: Money
  ar_90_plus: Money
  ar_90_plus_pct: number | null
  peer_median_pct: number | null
  top_quartile_pct: number | null
  carrier_rows: Array<{
    carrier: string
    current: Money
    days_31_60: Money
    days_61_90: Money
    days_90_plus: Money
    total: Money
  }>
  driver: string
  sources: SourceBadge[]
}

export type ScheduleRecoveryCard = {
  card_type: 'schedule_recovery'
  title: string
  opening: {
    date_label: string
    start_time: string
    end_time: string
    chair_minutes: number
    chair_label: string
  }
  accepted_unscheduled_count: number
  candidates: Array<{
    patient_id: string
    patient_name: string
    procedure_code: string
    procedure_label: string
    chair_minutes: number
    carrier: string
    accepted_on: string
    fee: Money
    individually_fits: boolean
  }>
  estimated_pipeline: Money
  booking_rule: 'first_acceptance_books'
  sources: SourceBadge[]
}

export type MoneyballCard = {
  card_type: 'moneyball_metrics'
  title: string
  metrics: Array<{
    key: string
    label: string
    benchmark: Benchmark
    why_it_matters: string
  }>
  priority_metric_key: string
  recommendation: string
  sources: SourceBadge[]
}

export type ProviderScorecardCard = {
  card_type: 'provider_scorecards'
  title: string
  providers: Array<{
    provider_id: string
    name: string
    role: 'Doctor' | 'Hygienist'
    net_production_per_exam: Money
    exams: number
    net_production: Money
    payroll_ratio_pct: number | null
    target_ratio_pct: number | null
    interpretation: string
  }>
  practice_average: Money
  sources: SourceBadge[]
}

export type NewPatientsCard = {
  card_type: 'new_patients'
  title: string
  total_new_patients: number
  accepted_treatment_count: number
  referral_sources: Array<{
    source: string
    patient_count: number
    accepted_count: number
    average_value: Money
  }>
  growth_driver: string
  sources: SourceBadge[]
}

export type PayrollCard = {
  card_type: 'payroll_review'
  title: string
  period: string
  total_payroll: Money
  payroll_pct_of_production: number | null
  line_items: Array<{
    provider_id: string
    name: string
    role: string
    hours: number
    gross_pay: Money
    payroll_ratio_pct: number | null
    flag: 'none' | 'watch' | 'review'
  }>
  interpretation: string
  sources: SourceBadge[]
}

export type InventoryCard = {
  card_type: 'inventory_review'
  title: string
  items: Array<{
    item_id: string
    name: string
    supplier: string
    on_hand: number
    unit: string
    par_level: number
    reorder_quantity: number
    estimated_cost: Money
    procedure_links: string[]
  }>
  total_estimated_cost: Money
  urgency: 'routine' | 'tomorrow' | 'today'
  sources: SourceBadge[]
}

export type MonthlyCloseCard = {
  card_type: 'monthly_close'
  title: string
  month: string
  gross_production: Money
  write_offs: Money
  net_collections: Money
  ar_shift: Money
  pnl_rows: Array<{
    label: string
    amount: Money
    status: 'complete' | 'needs_review' | 'missing'
  }>
  ready_for_cpa: boolean
  sources: SourceBadge[]
}

export type PhoneWorkflowCard = {
  card_type: 'phone_workflow'
  title: string
  calls: Array<{
    call_id: string
    direction: 'inbound' | 'outbound'
    outcome: 'scheduled' | 'escalated' | 'callback' | 'no_answer'
    topic: string
    safety_note: string
    transcript_preview: string[]
  }>
  escalation_policy: string
  sources: SourceBadge[]
}

export type ClaimsExceptionCard = {
  card_type: 'claims_exception'
  title: string
  claims: Array<{
    claim_id: string
    patient_name: string
    procedure_code: string
    procedure_label: string
    carrier: string
    amount: Money
    days_outstanding: number
    missing_documents: string[]
    appeal_draft: string
    submission_status: 'draft_ready' | 'blocked_missing_documents' | 'submitted'
  }>
  total_at_risk: Money
  sources: SourceBadge[]
}

export type FallbackCard = {
  card_type: 'fallback'
  title: string
  message: string
  recovery_action: string
  sources: SourceBadge[]
}

export type ViewModelUnion =
  | ProductionBreakdownCard
  | CollectionsCard
  | ARAgingCard
  | ScheduleRecoveryCard
  | MoneyballCard
  | ProviderScorecardCard
  | NewPatientsCard
  | PayrollCard
  | InventoryCard
  | MonthlyCloseCard
  | PhoneWorkflowCard
  | ClaimsExceptionCard
  | FallbackCard

export type ApprovalStatus =
  | 'pending'
  | 'sending'
  | 'approved-cleared'
  | 'approved-blocked'
  | 'skipped'
  | 'failed'

export type ApprovalBase = {
  item_id: string
  thread_id: string
  workflow_id: string
  status: ApprovalStatus
  blocking_guardrails: Array<{
    code: string
    label: string
    is_blocking: boolean
  }>
  display_card: ViewModelUnion
  resume_payload: {
    approved: boolean
    item_id: string
    action: 'release' | 'skip'
  }
  error_message: string | null
}

export type ApprovalItem =
  | (ApprovalBase & {
      approval_type: 'outreach'
      patient_ids: string[]
      slot_label: string
      message_drafts: Array<{
        patient_id: string
        patient_name: string
        channel: 'sms' | 'email'
        message: string
      }>
      estimated_production_cents: number
    })
  | (ApprovalBase & {
      approval_type: 'claim'
      claim_id: string
      patient_name: string
      procedure_code: string
      blocking_docs: string[]
      appeal_draft: string
    })
  | (ApprovalBase & {
      approval_type: 'payroll'
      period: string
      total_amount_cents: number
      line_item_count: number
      flags: string[]
    })
  | (ApprovalBase & {
      approval_type: 'inventory_order'
      supplier: string
      item_ids: string[]
      total_cost_cents: number
      urgency: 'routine' | 'tomorrow' | 'today'
    })
  | (ApprovalBase & {
      approval_type: 'report_package'
      month: string
      recipient_label: string
      package_sections: string[]
    })

export type DataSourceAttribution = {
  source: DentalDataSource
  label: string
  record_count: number | null
}

export type DentistSafeSseEvent =
  | { type: 'status'; phase: 'idle' | 'thinking' | 'fetching' | 'formatting' | 'approval_needed' | 'complete' }
  | { type: 'card'; card_type: string; data: ViewModelUnion }
  | { type: 'approval_needed'; item: ApprovalItem }
  | { type: 'answer'; text: string; sources: DataSourceAttribution[] }
  | { type: 'error'; message: string; recovery_action: string; is_retryable: boolean }
