/**
 * agent/state.ts — DentalPracticeState — the single source of truth for
 * every agent run. Strongly-typed, checkpointable, and designed for
 * human-in-the-loop graph interruption.
 *
 * Every field is intentional. No loose `Record<string, unknown>` escapes.
 * This schema is what the checkpointer persists and what the resume
 * Command rehydrates.
 */

import { z } from 'zod'
import { AgentIntentSchema } from './intent/types.ts'


export const SourceNameEnum = z.enum(['Dentrix', 'QuickBooks', 'Gusto'])
export type SourceName = z.infer<typeof SourceNameEnum>

export const AskWorkflowEnum = z.enum([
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
])
export type AskWorkflow = z.infer<typeof AskWorkflowEnum>

export const GraphPhaseEnum = z.enum([
  'classifying',
  'reading',
  'analyzing',
  'drafting',
  'awaiting_approval',   // ← graph INTERRUPTS here
  'executing',
  'synthesizing',
  'complete',
])
export type GraphPhase = z.infer<typeof GraphPhaseEnum>


export const ApprovalQueueItemSchema = z.object({
  approvalId: z.string(),
  kind: z.enum([
    'claim', 'claim-review', 'outreach-batch', 'payroll-run',
    'purchase-order', 'report-package', 'schedule-change', 'inventory-update',
  ]),
  label: z.string(),
  meta: z.string().optional(),
  payload: z.unknown(),
  wouldBlock: z.boolean(),
  wouldBlockReason: z.string().optional(),
  status: z.enum(['pending', 'approved', 'rejected']),
  /** The action to execute when approved. Stored as a tool name + args. */
  executeOnApprove: z.object({
    toolName: z.string(),
    toolArgs: z.record(z.string(), z.unknown()),
  }).optional(),
})
export type ApprovalQueueItem = z.infer<typeof ApprovalQueueItemSchema>


export const ReadCacheEntrySchema = z.object({
  data: z.unknown(),
  fetchedAt: z.string(),
  toolName: z.string(),
})
export type ReadCacheEntry = z.infer<typeof ReadCacheEntrySchema>


export const ToolCallRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  args: z.string(),
  ok: z.boolean(),
  ms: z.number(),
  resultSummary: z.string().optional(),
})
export type ToolCallRecord = z.infer<typeof ToolCallRecordSchema>


export const DentalPracticeStateSchema = z.object({
  threadId: z.string(),
  runId: z.string(),
  sessionId: z.string().optional(),

  userQuestion: z.string(),
  originalWorkflow: AskWorkflowEnum.optional(),

  workflowId: AskWorkflowEnum,
  workflowTitle: z.string(),
  workflowSources: z.array(SourceNameEnum),

  phase: GraphPhaseEnum,
  phaseHistory: z.array(z.object({
    phase: GraphPhaseEnum,
    enteredAt: z.string(),
    detail: z.string(),
  })),

  resolvedIntent: z.enum(['read_only', 'read_then_write', 'write_direct', 'refused']),
  agentIntent: AgentIntentSchema.optional(),
  refusalReason: z.string().optional(),

  readCache: z.record(z.string(), ReadCacheEntrySchema),

  approvalQueue: z.array(ApprovalQueueItemSchema),

  toolCalls: z.array(ToolCallRecordSchema),

  /** The card component kind to render on the frontend. */
  richCardKind: z.string().default('none'),
  /** Validated, render-ready card data. Never raw debug strings. */
  richCardData: z.unknown().default(null),

  finalText: z.string().default(''),
  answerStreamed: z.boolean().default(false),

  /** When the graph was interrupted (ISO timestamp). */
  interruptedAt: z.string().optional(),
  /** The reason the graph is waiting. */
  interruptReason: z.string().optional(),

  errorMessage: z.string().optional(),
  currentPage: z.string().optional(),
})

export type DentalPracticeState = z.infer<typeof DentalPracticeStateSchema>


export function createInitialState(args: {
  threadId: string
  runId: string
  sessionId?: string
  userQuestion: string
  originalWorkflow?: AskWorkflow
  currentPage?: string
}): DentalPracticeState {
  return {
    threadId: args.threadId,
    runId: args.runId,
    sessionId: args.sessionId,
    userQuestion: args.userQuestion,
    originalWorkflow: args.originalWorkflow,
    currentPage: args.currentPage,
    workflowId: 'global',
    workflowTitle: 'Practice command center',
    workflowSources: ['Dentrix', 'QuickBooks', 'Gusto'],
    phase: 'classifying',
    phaseHistory: [{
      phase: 'classifying',
      enteredAt: new Date().toISOString(),
      detail: 'Agent run initialized.',
    }],
    resolvedIntent: 'read_only',
    readCache: {},
    approvalQueue: [],
    toolCalls: [],
    richCardKind: 'none',
    richCardData: null,
    finalText: '',
    answerStreamed: false,
  }
}


export function transitionPhase(
  state: DentalPracticeState,
  phase: GraphPhase,
  detail: string,
): DentalPracticeState {
  return {
    ...state,
    phase,
    phaseHistory: [
      ...state.phaseHistory,
      { phase, enteredAt: new Date().toISOString(), detail },
    ],
  }
}


/**
 * A Command is how the external world (the UI's "Release" button) injects
 * state updates and triggers graph resumption after an interrupt.
 */
export const ResumeCommandSchema = z.object({
  /** Which approval was acted on. */
  approvalId: z.string(),
  /** The human's decision. */
  decision: z.enum(['approved', 'rejected']),
  /** Optional overrides to inject into state. */
  stateOverrides: z.record(z.string(), z.unknown()).optional(),
})

export type ResumeCommand = z.infer<typeof ResumeCommandSchema>


/**
 * These are the ONLY event types that reach the frontend.
 * No raw tool summaries, no iteration counts, no engine internals.
 */
export type DentistSafeEvent =
  | 'status'
  | 'card'
  | 'answer'
  | 'approval_needed'
  | 'error'

export interface DentistSafeFrame {
  event: DentistSafeEvent
  data: DentistSafePayload
}

export interface DentistSafePayload {
  runId?: string
  threadId?: string
  phase?: string
  phaseLabel?: string
  phaseDetail?: string
  cardKind?: string
  cardData?: unknown
  textChunk?: string
  fullText?: string
  approvalId?: string
  approvalLabel?: string
  approvalMeta?: string
  approvalImpact?: string
  sources?: SourceName[]
  workflowId?: string
  workflowTitle?: string
  error?: string
}
