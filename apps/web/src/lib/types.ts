/**
 * types.ts — discriminated-union message types that render differently
 * in the chat canvas. Agent runs can produce plain streamed text, rich
 * tool-result cards, or approval-queue items.
 */

export type MessageId = string

export interface BaseMessage {
  id: MessageId
  ts: number
}

export interface UserMessage extends BaseMessage {
  kind: 'user'
  text: string
}

export interface AgentTextMessage extends BaseMessage {
  kind: 'agent-text'
  text: string
  streaming?: boolean          // true during live-generation
  sources?: ('Dentrix' | 'QuickBooks' | 'Gusto')[]
  activity?: AgentActivity[]
  runTitle?: string
}

export type SourceName = 'Dentrix' | 'QuickBooks' | 'Gusto'

export type AskWorkflow =
  | 'global'
  | 'production'
  | 'collections'
  | 'new-patients'
  | 'moneyball'
  | 'ar-aging'
  | 'claims'
  | 'claims-review'
  | 'claims-posted'
  | 'providers'
  | 'hygiene-recall'
  | 'schedule'
  | 'phone'
  | 'payroll'
  | 'inventory'
  | 'reports'

export type AgentActivityStatus = 'queued' | 'running' | 'done' | 'gated' | 'blocked'

export interface AgentActivity {
  id: string
  label: string
  detail: string
  source?: string
  status: AgentActivityStatus
}

export interface ChatContext {
  id: string
  title: string
  subtitle: string
  sources: SourceName[]
}

/**
 * Rich card messages render bespoke UI (charts, tables, action lists)
 * but carry an invisible `synopsis` string that the chat-history
 * builder uses as the assistant's prior tool-result turn when sending
 * context to the live model provider.
 */
export interface MorningBriefingMessage extends BaseMessage {
  kind: 'morning-briefing'
  synopsis?: string
  data?: any
}

export interface ARBreakdownMessage extends BaseMessage {
  kind: 'ar-breakdown'
  synopsis?: string
  data?: any
}

export interface ClaimActionsMessage extends BaseMessage {
  kind: 'claim-actions'
  synopsis?: string
  data?: any
}

export interface ProviderScorecardsMessage extends BaseMessage {
  kind: 'provider-scorecards'
  synopsis?: string
  data?: any
}

export interface ScheduleMatchMessage extends BaseMessage {
  kind: 'schedule-match'
  synopsis?: string
  data?: any
}

export interface ProactiveAlertMessage extends BaseMessage {
  kind: 'proactive-alert'
  synopsis?: string
  data?: any
}

export interface ClaimsReviewMessage extends BaseMessage {
  kind: 'claims-review'
  synopsis?: string
  data?: any
}

export interface ClaimsPostedMessage extends BaseMessage {
  kind: 'claims-posted'
  synopsis?: string
  data?: any
}

export interface ProductionBreakdownMessage extends BaseMessage {
  kind: 'production-breakdown'
  synopsis?: string
  data?: any
}

export interface CollectionsBreakdownMessage extends BaseMessage {
  kind: 'collections-breakdown'
  synopsis?: string
  data?: any
}

export interface NewPatientsBreakdownMessage extends BaseMessage {
  kind: 'new-patients-breakdown'
  synopsis?: string
  data?: any
}

export interface MoneyballBreakdownMessage extends BaseMessage {
  kind: 'moneyball-breakdown'
  synopsis?: string
  data?: any
}

export interface HygieneRecallBreakdownMessage extends BaseMessage {
  kind: 'hygiene-recall-breakdown'
  synopsis?: string
  data?: any
}

export interface PhoneBreakdownMessage extends BaseMessage {
  kind: 'phone-breakdown'
  synopsis?: string
  data?: any
}

export interface PayrollBreakdownMessage extends BaseMessage {
  kind: 'payroll-breakdown'
  synopsis?: string
  data?: any
}

export interface InventoryBreakdownMessage extends BaseMessage {
  kind: 'inventory-breakdown'
  synopsis?: string
  data?: any
}

export interface ReportsBreakdownMessage extends BaseMessage {
  kind: 'reports-breakdown'
  synopsis?: string
  data?: any
}

export type Message =
  | UserMessage
  | AgentTextMessage
  | MorningBriefingMessage
  | ARBreakdownMessage
  | ClaimActionsMessage
  | ProviderScorecardsMessage
  | ScheduleMatchMessage
  | ProactiveAlertMessage
  | ClaimsReviewMessage
  | ClaimsPostedMessage
  | ProductionBreakdownMessage
  | CollectionsBreakdownMessage
  | NewPatientsBreakdownMessage
  | MoneyballBreakdownMessage
  | HygieneRecallBreakdownMessage
  | PhoneBreakdownMessage
  | PayrollBreakdownMessage
  | InventoryBreakdownMessage
  | ReportsBreakdownMessage

// ───────────────────────────────────────────────────────────
// Approval-queue items
// ───────────────────────────────────────────────────────────

export type ApprovalStatus = 'pending' | 'approved-blocked' | 'approved-cleared' | 'rejected'

export interface ApprovalItem {
  id: string
  kind: 'claim' | 'claim-review' | 'outreach-batch' | 'payroll-run' | 'purchase-order' | 'report-package' | 'schedule-change' | 'inventory-update'
  label: string
  meta?: string
  status: ApprovalStatus
  blockedReason?: string
  /** The graph thread this approval belongs to (for resume). */
  threadId?: string
  /** Estimated impact string (e.g. "Est. recovered production $2,270"). */
  impact?: string
}

/** Backward-compatible accessor: prefer `id` but accept `approvalId`. */
export function approvalIdOf(item: ApprovalItem | { id?: string; approvalId?: string }): string {
  return (item as { id?: string }).id ?? (item as { approvalId?: string }).approvalId ?? ''
}

// ───────────────────────────────────────────────────────────
// Agent phases (dentist-safe, high-level)
// ───────────────────────────────────────────────────────────

export type AgentPhase =
  | 'classifying'
  | 'reading'
  | 'analyzing'
  | 'drafting'
  | 'awaiting_approval'
  | 'executing'
  | 'synthesizing'
  | 'complete'

// ───────────────────────────────────────────────────────────
// Rich card kinds
// ───────────────────────────────────────────────────────────

export type RichCardKind =
  | 'ar-breakdown'
  | 'claim-actions'
  | 'claims-review'
  | 'claims-posted'
  | 'provider-scorecards'
  | 'schedule-match'
  | 'production-breakdown'
  | 'collections-breakdown'
  | 'new-patients-breakdown'
  | 'moneyball-breakdown'
  | 'hygiene-recall-breakdown'
  | 'phone-breakdown'
  | 'payroll-breakdown'
  | 'inventory-breakdown'
  | 'reports-breakdown'
  | 'situation-briefing'
  | 'none'

// ───────────────────────────────────────────────────────────
// Turn-advance system
// ───────────────────────────────────────────────────────────

export type TurnId = 'turn-1' | 'turn-2' | 'turn-3' | 'turn-4'

export interface SuggestedPrompt {
  id: TurnId
  label: string                // shown on the user button
  userText: string             // what the user "said"
  available: boolean
}

export type NotificationType = 'info' | 'success' | 'warning' | 'error'

export interface Notification {
  id: string
  type: NotificationType
  title: string
  message?: string
  duration?: number // auto-dismiss after ms (0 = no auto-dismiss)
}
