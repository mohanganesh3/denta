import { z } from 'zod'

export const ToolFetchErrorSchema = z.object({
  source: z.enum(['dentrix', 'quickbooks', 'gusto']),
  error_code: z.string().min(1),
  message: z.string().min(1),
  is_retryable: z.boolean()
})

export const DentrixFetchInputSchema = z.object({
  workflow_id: z.string().min(1),
  time_scope: z.string().min(1),
  provider_id: z.string().nullable(),
  patient_ids: z.array(z.string().min(1))
})

export const QuickBooksFetchInputSchema = z.object({
  workflow_id: z.string().min(1),
  time_scope: z.string().min(1),
  account_scope: z.enum(['collections', 'ar', 'production', 'monthly_close', 'payroll'])
})

export const GustoFetchInputSchema = z.object({
  workflow_id: z.string().min(1),
  period_id: z.string().nullable(),
  include_payroll_lines: z.boolean()
})

export const DentrixDataSchema = z.object({
  source: z.literal('dentrix'),
  workflow_id: z.string().min(1),
  records: z.array(z.unknown()),
  fetched_at: z.string().min(1)
})

export const QuickBooksDataSchema = z.object({
  source: z.literal('quickbooks'),
  workflow_id: z.string().min(1),
  records: z.array(z.unknown()),
  fetched_at: z.string().min(1)
})

export const GustoDataSchema = z.object({
  source: z.literal('gusto'),
  workflow_id: z.string().min(1),
  records: z.array(z.unknown()),
  fetched_at: z.string().min(1)
})

export type ToolFetchError = z.infer<typeof ToolFetchErrorSchema>
export type DentrixFetchInput = z.infer<typeof DentrixFetchInputSchema>
export type QuickBooksFetchInput = z.infer<typeof QuickBooksFetchInputSchema>
export type GustoFetchInput = z.infer<typeof GustoFetchInputSchema>
export type DentrixData = z.infer<typeof DentrixDataSchema>
export type QuickBooksData = z.infer<typeof QuickBooksDataSchema>
export type GustoData = z.infer<typeof GustoDataSchema>
