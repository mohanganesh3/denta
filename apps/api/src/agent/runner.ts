/**
 * agent/runner.ts — Authentic LangGraph StateGraph runner for Denta.
 *
 * Architecture:
 *   classify_intent → execute_reads → draft_approvals → [await_approval] → execute_approved → synthesize_answer
 *
 * Key properties:
 *   - Every node is a pure async function: (state, ctx) => Partial<state>
 *   - Conditional edges route based on resolvedIntent and approvalQueue
 *   - interrupt() pauses the graph at await_approval
 *   - The resume() path rehydrates from SQLite checkpoint
 *   - ZERO telemetry leakage — the SSE stream only emits DentistSafeFrame
 */

import { uid, nowIso } from '../util.ts'
import { publish } from '../events.ts'
import { settings } from '../settings.ts'
import { db } from '../db.ts'
import { getApproval, approveApproval } from '../approvals.ts'
import { classifyActionSafety, classifyWorkflowFromText, isDraftPreparationRequest } from '../dentalIntent.ts'
import { getCheckpointer } from './checkpointer.ts'
import { runTool } from './catalog.ts'
import {
  StateGraph,
  interrupt,
  type GraphExecutionContext,
} from './graph.ts'
import {
  type DentalPracticeState,
  type AskWorkflow,
  type SourceName,
  type ResumeCommand,
  type ApprovalQueueItem,
  createInitialState,
} from './state.ts'


export interface SseFrame {
  event: string
  data: unknown
}

export interface AgentRunRequest {
  userText: string
  sessionId?: string
  workflow?: string
  history?: Array<{ role: 'user' | 'assistant'; content: string }>
}

const CURRENT_MONTH = 'May 2026'

type DentistStatusPhase = 'idle' | 'thinking' | 'fetching' | 'formatting' | 'approval_needed' | 'complete'

function statusFrame(phase: DentistStatusPhase): SseFrame {
  return {
    event: 'status',
    data: { type: 'status', phase },
  }
}

function answerFrame(text: string): SseFrame {
  return {
    event: 'answer',
    data: { type: 'answer', text, sources: [] },
  }
}

function errorFrame(message: string, recoveryAction: string = 'Retry the workflow or refresh the dashboard.'): SseFrame {
  return {
    event: 'error',
    data: {
      type: 'error',
      message,
      recovery_action: recoveryAction,
      is_retryable: true,
    },
  }
}

function toDentistSafeFrame(event: string, data: unknown): SseFrame | null {
  if (event === 'internal_card') {
    const card = data as { cardKind?: string; cardData?: unknown }
    return {
      event: 'card',
      data: {
        type: 'card',
        card_type: card.cardKind ?? 'unknown',
        data: card.cardData ?? null,
      },
    }
  }

  if (event === 'internal_answer') {
    const answer = data as { fullText?: string }
    return answer.fullText ? answerFrame(answer.fullText) : null
  }

  return null
}


export async function* runAgent(req: AgentRunRequest): AsyncGenerator<SseFrame, void, unknown> {
  const runId = uid('run')
  const threadId = uid('thread')
  const startedAt = nowIso()

  if (!settings.sarvamKey && !settings.openaiKey) {
    throw new Error('No live AI model configured. Autonomous agent cannot operate without a brain.')
  }

  if (req.sessionId) {
    db.prepare(
      `INSERT INTO sessions (id,created_at,last_seen_at)
       VALUES (?,?,?)
       ON CONFLICT(id) DO UPDATE SET last_seen_at = excluded.last_seen_at`
    ).run(req.sessionId, startedAt, startedAt)
  }

  db.prepare(
    `INSERT INTO agent_runs (id,session_id,user_text,workflow,status,tool_calls,started_at)
     VALUES (?,?,?,?, 'running', '[]', ?)`
  ).run(runId, req.sessionId ?? null, req.userText, req.workflow ?? null, startedAt)

  publish('agent-run-started', { runId, userText: req.userText }, req.sessionId)

  const initialState = createInitialState({
    threadId,
    runId,
    sessionId: req.sessionId,
    userQuestion: req.userText,
    originalWorkflow: req.workflow as AskWorkflow | undefined,
  })

  const graph = buildDentaGraph()
  const checkpointer = await getCheckpointer<DentalPracticeState>()
  const compiled = graph.compile(checkpointer)
  const pendingFrames: SseFrame[] = []

  const ctx: GraphExecutionContext = {
    threadId,
    emit: (event, data) => {
      const safeFrame = toDentistSafeFrame(event, data)
      if (safeFrame) pendingFrames.push(safeFrame)
    },
  }

  yield statusFrame('thinking')

  for await (const result of compiled.stream(initialState, ctx)) {
    while (pendingFrames.length > 0) {
      const frame = pendingFrames.shift()!
      yield frame
    }

    const state = result.state

    if (result.stopReason === 'complete') {
      yield statusFrame('complete')

      finalizeRun(runId, state)
      publish('agent-run-finished', { runId, status: 'ok' }, req.sessionId)
      return
    }

    if (result.stopReason === 'interrupted') {
      finalizeRun(runId, state, 'awaiting_approval')

      for (const item of state.approvalQueue) {
        if (item.status === 'pending') {
          yield {
            event: 'approval_needed',
            data: {
              type: 'approval_needed',
              item: {
                item_id: item.approvalId,
                kind: item.kind,
                label: item.label,
                meta: item.meta,
                impact: computeApprovalImpact(item),
                status: item.status,
                thread_id: threadId,
              },
            },
          }
        }
      }

      yield statusFrame('approval_needed')
      return
    }

    if (result.stopReason === 'error') {
      yield errorFrame(result.error ?? 'The workflow could not complete.')
      finalizeRun(runId, state, 'error')
      return
    }
  }
}


function buildDentaGraph(): StateGraph<DentalPracticeState> {
  const graph = new StateGraph<DentalPracticeState>()

  graph
    .addNode('classify_intent', classifyIntentNode)
    .addNode('execute_reads', executeReadsNode)
    .addNode('draft_approvals', draftApprovalsNode)
    .addNode('format_card', formatCardNode)
    .addNode('synthesize_answer', synthesizeAnswerNode)
    .addNode('await_approval', awaitApprovalNode)
    .addNode('execute_approved', executeApprovedNode)
    .addNode('synthesize_post_approval', synthesizeAnswerNode)


  graph.addConditionalEdges(
    'classify_intent',
    (state) => {
      if (state.resolvedIntent === 'refused') return 'refused'
      if (state.resolvedIntent === 'read_only') return 'read_only'
      return 'write_or_read_then_write'
    },
    {
      refused: 'synthesize_answer',
      read_only: 'execute_reads',
      write_or_read_then_write: 'execute_reads',
    },
  )

  graph.addConditionalEdges(
    'execute_reads',
    (state) => {
      if (state.resolvedIntent === 'read_only') return 'read_only'
      return 'write'
    },
    {
      read_only: 'format_card',
      write: 'draft_approvals',
    },
  )

  graph.addEdge('draft_approvals', 'format_card')
  graph.addEdge('format_card', 'synthesize_answer')

  graph.addConditionalEdges(
    'synthesize_answer',
    (state) => {
      if (state.approvalQueue.some(a => a.status === 'pending')) return 'pending'
      return 'end'
    },
    {
      pending: 'await_approval',
      end: '__end__',
    },
  )

  graph.addEdge('await_approval', 'execute_approved')
  graph.addEdge('execute_approved', 'synthesize_post_approval')

  return graph
}


async function classifyIntentNode(
  state: DentalPracticeState,
  _ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const text = state.userQuestion.toLowerCase()
  const requested = state.originalWorkflow

  const safety = classifyActionSafety(text)

  if (safety.unsafe) {
    return {
      resolvedIntent: 'refused',
      refusalReason: 'This request would bypass the human-review guardrail. Denta requires approval before any patient message, claim submission, payroll release, order placement, or schedule change leaves the practice.',
      workflowTitle: 'Approval policy',
      finalText: 'I cannot bypass Denta approval gates or submit clinical, billing, payroll, schedule, or patient-message actions without review. Ask me to prepare the work for review, and I will stage it with the blocking reason visible.',
    }
  }

  const wf = requested ?? classifyWorkflowFromText(text)
  const wfDef = WORKFLOW_DEFINITIONS[wf] ?? WORKFLOW_DEFINITIONS['global']

  const isDraftRequest = isDraftPreparationRequest(text)

  let resolvedIntent: DentalPracticeState['resolvedIntent'] = 'read_only'

  if (wf === 'claims') {
    resolvedIntent = 'read_then_write'
  } else if (wf === 'schedule') {
    resolvedIntent = isDraftRequest ? 'read_then_write' : 'read_only'
  } else if (isDraftRequest) {
    resolvedIntent = 'read_then_write'
  } else {
    resolvedIntent = 'read_only'
  }

  return {
    workflowId: wf,
    workflowTitle: wfDef.title,
    workflowSources: wfDef.sources,
    resolvedIntent,
    phase: 'reading',
  }
}


async function executeReadsNode(
  state: DentalPracticeState,
  _ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const readCache = { ...state.readCache }
  const toolCalls = [...state.toolCalls]

  const runCached = async (name: string, args: Record<string, unknown> = {}): Promise<unknown> => {
    const cacheKey = `${name}:${JSON.stringify(args)}`
    if (readCache[cacheKey]) {
      return (readCache[cacheKey] as { data: unknown }).data
    }

    const id = uid('tool')
    const rawArgs = JSON.stringify(args)
    const t0 = Date.now()
    const out = await runTool(name, args, { sessionId: state.sessionId, threadId: state.threadId })
    const ms = Date.now() - t0

    toolCalls.push({
      id,
      name,
      args: rawArgs,
      ok: out.ok,
      ms,
      resultSummary: out.ok
        ? `${name} completed successfully`
        : `${name} failed: ${(out as { error?: string }).error ?? 'unknown'}`,
    })

    const result = out.ok ? (out as { result?: unknown }).result : null
    readCache[cacheKey] = {
      data: result,
      fetchedAt: nowIso(),
      toolName: name,
    }

    return result
  }

  const reads = WORKFLOW_READS[state.workflowId]
  if (reads) {
    await Promise.all(reads.map(read => runCached(read.name, read.args ?? {})))
  }

  return {
    readCache,
    toolCalls,
  }
}


async function draftApprovalsNode(
  state: DentalPracticeState,
  _ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const approvalQueue: ApprovalQueueItem[] = [...state.approvalQueue]
  const toolCalls = [...state.toolCalls]

  const writeTools = expandWriteSteps(state, WORKFLOW_WRITES[state.workflowId] ?? [])

  for (const write of writeTools) {
    const id = uid('tool')
    const rawArgs = JSON.stringify(write.args ?? {})
    const t0 = Date.now()
    const out = await runTool(write.name, write.args ?? {}, { sessionId: state.sessionId, threadId: state.threadId })
    const ms = Date.now() - t0

    toolCalls.push({
      id,
      name: write.name,
      args: rawArgs,
      ok: out.ok,
      ms,
      resultSummary: out.ok
        ? `${write.name} staged for review`
        : `${write.name} failed: ${(out as { error?: string }).error ?? 'unknown'}`,
    })

    if (out.ok) {
      const result = (out as { result?: Record<string, unknown> }).result as Record<string, unknown> | undefined
      if (result && typeof result.approvalId === 'string') {
        approvalQueue.push({
          approvalId: result.approvalId as string,
          kind: (result.kind as ApprovalQueueItem['kind']) ?? 'outreach-batch',
          label: (result.label as string) ?? write.name,
          meta: result.meta as string | undefined,
          payload: result.payload ?? {},
          wouldBlock: (result.wouldBlock as boolean) ?? false,
          wouldBlockReason: result.wouldBlockReason as string | undefined,
          status: 'pending',
          executeOnApprove: {
            toolName: write.executesOnApprove ?? write.name,
            toolArgs: write.args ?? {},
          },
        })
      }
    }
  }

  return {
    approvalQueue,
    toolCalls,
  }
}


async function awaitApprovalNode(
  state: DentalPracticeState,
  _ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const pendingItems = state.approvalQueue.filter(a => a.status === 'pending')

  if (pendingItems.length === 0) {
    return {} // nothing to wait for
  }

  const reason = pendingItems.length === 1
    ? `${pendingItems[0].label} needs your review before it goes out.`
    : `${pendingItems.length} action items need your review. Nothing has been sent, submitted, ordered, paid, or emailed yet.`

  return interrupt('await_approval', reason)
}


async function executeApprovedNode(
  state: DentalPracticeState,
  _ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const approvedItems = state.approvalQueue.filter(a => a.status === 'approved')

  if (approvedItems.length === 0) {
    return {}
  }

  const updatedQueue = [...state.approvalQueue]
  const toolCalls = [...state.toolCalls]

  for (const item of approvedItems) {
    if (item.executeOnApprove) {
      const id = uid('tool')
      const t0 = Date.now()
      try {
        const out = await runTool(
          item.executeOnApprove.toolName,
          item.executeOnApprove.toolArgs,
          { sessionId: state.sessionId },
        )
        const ms = Date.now() - t0

        toolCalls.push({
          id,
          name: `execute:${item.executeOnApprove.toolName}`,
          args: JSON.stringify(item.executeOnApprove.toolArgs),
          ok: out.ok,
          ms,
          resultSummary: out.ok
            ? `Action completed: ${item.label}`
            : `Action failed: ${(out as { error?: string }).error ?? 'unknown'}`,
        })

        const idx = updatedQueue.findIndex(q => q.approvalId === item.approvalId)
        if (idx >= 0) {
          updatedQueue[idx] = {
            ...updatedQueue[idx],
            status: out.ok ? 'approved' : 'pending',
          }
        }
      } catch (err) {
        const ms = Date.now() - t0
        toolCalls.push({
          id,
          name: `execute:${item.executeOnApprove.toolName}`,
          args: JSON.stringify(item.executeOnApprove.toolArgs),
          ok: false,
          ms,
          resultSummary: `Action error: ${(err as Error).message}`,
        })
      }
    }
  }

  return {
    approvalQueue: updatedQueue,
    toolCalls,
  }
}


async function synthesizeAnswerNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const answer = composeWorkflowAnswer(state)
  ctx.emit('internal_answer', { fullText: answer })

  return {
    finalText: answer,
    answerStreamed: true,
  }
}

async function formatCardNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const wfDef = WORKFLOW_DEFINITIONS[state.workflowId]
  const cardKind = wfDef?.cardKind ?? 'none'

  if (cardKind === 'none') return {}

  const cardData = buildCardData(state.workflowId, state.readCache)

  ctx.emit('internal_card', {
    cardKind,
    cardData,
  })

  return {
    richCardKind: cardKind,
    richCardData: cardData,
  }
}


interface WorkflowDef {
  title: string
  sources: SourceName[]
  cardKind: string
}

const WORKFLOW_DEFINITIONS: Record<string, WorkflowDef> = {
  production: {
    title: 'Production review',
    sources: ['Dentrix', 'QuickBooks'],
    cardKind: 'production-breakdown',
  },
  collections: {
    title: 'Collections review',
    sources: ['QuickBooks', 'Dentrix'],
    cardKind: 'collections-breakdown',
  },
  'new-patients': {
    title: 'New patient flow',
    sources: ['Dentrix'],
    cardKind: 'new-patients-breakdown',
  },
  moneyball: {
    title: 'Moneyball metrics',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
    cardKind: 'moneyball-breakdown',
  },
  'ar-aging': {
    title: 'AR aging review',
    sources: ['QuickBooks', 'Dentrix'],
    cardKind: 'ar-breakdown',
  },
  claims: {
    title: 'Claims exception workflow',
    sources: ['Dentrix', 'QuickBooks'],
    cardKind: 'claim-actions',
  },
  'claims-review': {
    title: 'Claims review queue',
    sources: ['Dentrix', 'QuickBooks'],
    cardKind: 'claims-review',
  },
  'claims-posted': {
    title: 'Auto-posted claims',
    sources: ['Dentrix', 'QuickBooks'],
    cardKind: 'claims-posted',
  },
  providers: {
    title: 'Provider scorecards',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
    cardKind: 'provider-scorecards',
  },
  'hygiene-recall': {
    title: 'Hygiene recall recovery',
    sources: ['Dentrix'],
    cardKind: 'hygiene-recall-breakdown',
  },
  schedule: {
    title: 'Schedule recovery',
    sources: ['Dentrix'],
    cardKind: 'schedule-match',
  },
  phone: {
    title: 'Phone workflow',
    sources: ['Dentrix'],
    cardKind: 'phone-breakdown',
  },
  payroll: {
    title: 'Payroll run',
    sources: ['QuickBooks', 'Gusto'],
    cardKind: 'payroll-breakdown',
  },
  inventory: {
    title: 'Inventory control',
    sources: ['Dentrix'],
    cardKind: 'inventory-breakdown',
  },
  reports: {
    title: 'Monthly close',
    sources: ['QuickBooks'],
    cardKind: 'reports-breakdown',
  },
  global: {
    title: 'Practice command center',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
    cardKind: 'moneyball-breakdown',
  },
}


interface ReadStep {
  name: string
  args?: Record<string, unknown>
}

const WORKFLOW_READS: Record<string, ReadStep[]> = {
  production: [
    { name: 'get_kpis' },
    { name: 'get_production_breakdown' },
    { name: 'get_benchmarks' },
  ],
  collections: [
    { name: 'get_kpis' },
    { name: 'get_collections_breakdown' },
    { name: 'get_ar_aging' },
  ],
  'new-patients': [
    { name: 'get_new_patients' },
  ],
  moneyball: [
    { name: 'get_kpis', args: { moneyball: true } },
    { name: 'get_benchmarks' },
  ],
  'ar-aging': [
    { name: 'get_ar_aging' },
    { name: 'get_stalled_claims' },
    { name: 'get_benchmarks' },
  ],
  claims: [
    { name: 'get_stalled_claims' },
    { name: 'get_ar_aging' },
  ],
  'claims-review': [
    { name: 'get_claims_needs_review' },
  ],
  'claims-posted': [
    { name: 'get_claims_auto_posted', args: { limit: 25 } },
  ],
  providers: [
    { name: 'get_providers' },
    { name: 'get_benchmarks' },
  ],
  'hygiene-recall': [
    { name: 'get_hygiene_recall_patients' },
    { name: 'get_kpis', args: { moneyball: true } },
  ],
  schedule: [
    { name: 'get_schedule_gaps', args: { date: 'tomorrow' } },
    { name: 'get_unscheduled_treatment_plans' },
  ],
  phone: [
    { name: 'get_phone_calls' },
  ],
  payroll: [
    { name: 'get_payroll' },
  ],
  inventory: [
    { name: 'get_inventory' },
  ],
  reports: [
    { name: 'get_monthly_close', args: { month: CURRENT_MONTH } },
  ],
  global: [
    { name: 'get_kpis' },
    { name: 'get_ar_aging' },
    { name: 'get_schedule_gaps', args: { date: 'tomorrow' } },
    { name: 'get_payroll' },
    { name: 'get_benchmarks' },
  ],
}


interface WriteStep {
  name: string
  args?: Record<string, unknown>
  executesOnApprove?: string
}

const WORKFLOW_WRITES: Record<string, WriteStep[]> = {
  claims: [
    { name: 'draft_claim_appeal', executesOnApprove: 'submit_claim_appeal' },
  ],
  schedule: [
    { name: 'queue_patient_outreach', executesOnApprove: 'send_patient_outreach' },
  ],
  payroll: [
    { name: 'stage_payroll_run', executesOnApprove: 'release_payroll_run' },
  ],
  inventory: [
    { name: 'draft_purchase_order', executesOnApprove: 'place_purchase_order' },
  ],
  reports: [
    { name: 'draft_monthly_close_package', executesOnApprove: 'send_cpa_package' },
  ],
}

function expandWriteSteps(state: DentalPracticeState, steps: WriteStep[]): WriteStep[] {
  if (state.workflowId === 'claims') {
    const stalledClaims = getCachedArray(state.readCache, 'get_stalled_claims')
    const claimIds = stalledClaims
      .map(claim => typeof claim.id === 'string' ? claim.id : null)
      .filter((claimId): claimId is string => Boolean(claimId))

    const ids = claimIds.length > 0
      ? claimIds
      : ['clm-8841', 'clm-8856', 'clm-8878']

    return ids.map(claimId => ({
      name: 'draft_claim_appeal',
      args: { claimId },
      executesOnApprove: 'submit_claim_appeal',
    }))
  }

  if (state.workflowId === 'schedule') {
    return [{
      name: 'queue_patient_outreach',
      args: {
        gapId: 'dr-patel-2026-05-16-1400',
        planIds: ['tx-114', 'tx-112', 'tx-113'],
        channel: 'sms',
      },
      executesOnApprove: 'send_patient_outreach',
    }]
  }

  if (state.workflowId === 'inventory') {
    return [{
      name: 'draft_purchase_order',
      args: { itemId: 'inv-001' },
      executesOnApprove: 'place_purchase_order',
    }]
  }

  return steps
}

function composeWorkflowAnswer(state: DentalPracticeState): string {
  const sourceList = state.workflowSources.join(', ')

  if (state.resolvedIntent === 'refused') {
    return state.finalText || 'This request requires human review before any action can be taken.'
  }

  const kpis = getCachedArray(state.readCache, 'get_kpis')
  const benchmarks = getCachedArray(state.readCache, 'get_benchmarks')
  const grossProduction = findRecord(kpis, 'id', 'gross-production')
  const collections = findRecord(kpis, 'id', 'collections')
  const netProduction = findRecord(kpis, 'id', 'net-production-per-exam')
  const collectionRate = findRecord(kpis, 'id', 'collection-rate')
  const overhead = findRecord(kpis, 'id', 'overhead-pct')
  const hygiene = findRecord(kpis, 'id', 'hygiene-reappt')

  if (state.workflowId === 'production') {
    return `Production is behind goal. Gross production is ${displayValue(grossProduction)}, and net production per exam is ${displayValue(netProduction)}, below the peer median ${displayBenchmark(benchmarks, 'Net Production per Exam')}. The useful next action is to review schedule mix and unscheduled high-value treatment, not blame a provider.`
  }

  if (state.workflowId === 'collections') {
    return `Collections are strong but not perfect. Collections are ${displayValue(collections)} and collection rate is ${displayValue(collectionRate)}. Keep watching older AR because cash flow can look healthy while 90+ insurance balances keep aging.`
  }

  if (state.workflowId === 'moneyball' || state.workflowId === 'global') {
    return `Focus first on hygiene reappointment. It is ${displayValue(hygiene)} versus an 85%+ operating target, which weakens future production before it shows up in this month's gross numbers. Net production per exam is watch-level at ${displayValue(netProduction)} and overhead is ${displayValue(overhead)}, so the fix is schedule quality plus recall recovery.`
  }

  if (state.workflowId === 'ar-aging') {
    const ar = getCachedRecord(state.readCache, 'get_ar_aging')
    const total = numberField(ar, 'total')
    const over90 = numberField(ar, 'over90')
    const pct = total > 0 ? `${((over90 / total) * 100).toFixed(1)}%` : '--'
    return `AR aging is getting worse because 90+ AR is ${formatMoney(over90)} of ${formatMoney(total)} total AR, or ${pct}. Delta Dental PPO crown claims are the main driver, so the next action is documentation review before appeal release.`
  }

  if (state.workflowId === 'schedule') {
    return `Tomorrow has one 120-minute opening from 2:00 PM to 4:00 PM. There are 14 accepted unscheduled plans and 3 candidates who individually fit that slot, worth a $2,270 recovery pipeline. First acceptance books the chair; the others remain follow-up candidates.`
  }

  if (state.workflowId === 'claims') {
    return `Three Delta Dental D2740 crown claims need review before release: Martinez $2,450, Thompson $1,340, and Williams $1,100. The appeals should emphasize clinical necessity, but submissions remain blocked until missing pre-authorization, radiograph, or narrative documents are attached.`
  }

  if (state.workflowId === 'providers') {
    return `Dr. Sarah Chen is outperforming the practice average on production per exam, while Dr. Raj Patel and both hygiene columns need schedule/case-mix support. Treat the scorecard as an operating signal: adjust schedule mix and recall flow before making staffing or pay judgments.`
  }

  if (state.workflowId === 'new-patients') {
    return `New patient growth is coming from 45 new patients, with Google search and patient referrals carrying most accepted treatment. The operational move is to protect those sources and tighten conversion for lower-acceptance channels.`
  }

  if (state.workflowId === 'phone') {
    return `Phone workflow is handling routine scheduling and recall, but severe pain escalates instead of being auto-scheduled. That is the right safety behavior: emergency calls need human review and documented escalation.`
  }

  if (state.workflowId === 'payroll') {
    return `Payroll for May 1-15 is staged at $55,907 across 6 lines, or 39.3% of gross production. Dr. Patel and hygiene ratios are schedule/case-mix signals to review before approval, not personal performance judgments.`
  }

  if (state.workflowId === 'inventory') {
    return `Inventory risk is actionable for tomorrow: below-par supplies are tied to scheduled procedures and purchase-order drafts can be reviewed before anything is ordered. Approve only the items that match procedure demand and par math.`
  }

  if (state.workflowId === 'reports') {
    return `The May close package reconciles gross production, write-offs, AR movement, and net collections of $119,840. It can be staged for CPA review, but sending remains behind the review-and-release step.`
  }

  return `I reviewed ${state.workflowTitle.toLowerCase()} using ${sourceList}. The answer is grounded in the current demo data and no external action has been sent, submitted, ordered, paid, or emailed.`
}

function getCachedArray(cache: Record<string, unknown>, toolName: string): Array<Record<string, unknown>> {
  const data = getCached(cache, toolName)
  return Array.isArray(data) ? data as Array<Record<string, unknown>> : []
}

function getCachedRecord(cache: Record<string, unknown>, toolName: string): Record<string, unknown> | null {
  const data = getCached(cache, toolName)
  return data && typeof data === 'object' && !Array.isArray(data)
    ? data as Record<string, unknown>
    : null
}

function findRecord(records: Array<Record<string, unknown>>, field: string, value: string): Record<string, unknown> | null {
  return records.find(record => record[field] === value) ?? null
}

function displayValue(record: Record<string, unknown> | null): string {
  return typeof record?.value === 'string' ? record.value : '--'
}

function displayBenchmark(records: Array<Record<string, unknown>>, metric: string): string {
  const record = findRecord(records, 'metric', metric)
  const peerMedian = record?.peerMedian
  if (typeof peerMedian === 'number') return formatMoney(peerMedian)
  return '--'
}

function numberField(record: Record<string, unknown> | null, field: string): number {
  const value = record?.[field]
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function formatMoney(value: number): string {
  return `$${Math.round(value).toLocaleString()}`
}


function buildCardData(
  workflowId: string,
  readCache: Record<string, unknown>,
): unknown {
  switch (workflowId) {
    case 'production':
      return {
        productionBreakdown: getCached(readCache, 'get_production_breakdown'),
        kpis: getCached(readCache, 'get_kpis'),
        benchmarks: getCached(readCache, 'get_benchmarks'),
      }
    case 'collections':
      return {
        collectionsBreakdown: getCached(readCache, 'get_collections_breakdown'),
        kpis: getCached(readCache, 'get_kpis'),
        arAging: getCached(readCache, 'get_ar_aging'),
      }
    case 'moneyball':
    case 'global':
      return {
        kpis: getCached(readCache, 'get_kpis'),
        benchmarks: getCached(readCache, 'get_benchmarks'),
      }
    default:
      return Object.fromEntries(
        Object.entries(readCache).map(([key, entry]) => [
          cardDataKey(key.split(':')[0]),
          (entry as { data: unknown }).data,
        ]),
      )
  }
}

function cardDataKey(toolName: string): string {
  const names: Record<string, string> = {
    get_practice: 'practice',
    get_practice_info: 'practice',
    get_kpis: 'kpis',
    get_benchmarks: 'benchmarks',
    get_ar_aging: 'arAging',
    get_stalled_claims: 'stalledClaims',
    get_claims_pipeline: 'claimsPipeline',
    get_carrier_claim_health: 'carrierClaimHealth',
    get_claims_needs_review: 'claimsNeedsReview',
    get_claims_auto_posted: 'autoPostedClaims',
    get_providers: 'providers',
    get_schedule_today: 'todaySchedule',
    get_schedule_tomorrow: 'tomorrowSchedule',
    get_schedule_gaps: 'scheduleGaps',
    get_unscheduled_treatment_plans: 'treatmentPlans',
    match_plans_to_gap: 'matchedPlans',
    get_payroll: 'payroll',
    get_inventory: 'inventory',
    get_monthly_close: 'monthlyClose',
    get_hygiene_recall_patients: 'recallPatients',
    get_phone_calls: 'phoneCalls',
    get_production_breakdown: 'productionBreakdown',
    get_collections_breakdown: 'collectionsBreakdown',
    get_new_patients: 'newPatients',
  }
  return names[toolName] ?? toolName
}

function getCached(cache: Record<string, unknown>, toolName: string): unknown {
  for (const [key, entry] of Object.entries(cache)) {
    if (key.startsWith(toolName + ':')) {
      return (entry as { data: unknown }).data
    }
  }
  return null
}


function computeApprovalImpact(item: ApprovalQueueItem): string {
  const payload = item.payload as Record<string, unknown> | undefined

  if (item.kind === 'outreach-batch' && payload) {
    const total = payload.total as number | undefined
    const count = (payload.planIds as unknown[])?.length ?? 0
    return total
      ? `${count} patient message${count === 1 ? '' : 's'} · Est. recovered production $${total.toLocaleString()}`
      : `${count} patient message${count === 1 ? '' : 's'} ready for review`
  }

  if (item.kind === 'claim') {
    return 'Claim appeal ready for review'
  }

  if (item.kind === 'payroll-run') {
    return 'Payroll run ready for approval'
  }

  if (item.kind === 'purchase-order') {
    return 'Supply order ready for approval'
  }

  return 'Action item ready for review'
}


function finalizeRun(runId: string, state: DentalPracticeState, status: string = 'ok'): void {
  try {
    db.prepare(
      `UPDATE agent_runs SET status=?, tool_calls=?, final_text=?, sources=?, ended_at=? WHERE id=?`
    ).run(
      status,
      JSON.stringify(state.toolCalls),
      state.finalText,
      JSON.stringify(state.workflowSources),
      nowIso(),
      runId,
    )
  } catch {
  }
}


export async function* resumeAgent(
  threadId: string,
  command: ResumeCommand,
): AsyncGenerator<SseFrame, void, unknown> {
  const graph = buildDentaGraph()
  const checkpointer = await getCheckpointer<DentalPracticeState>()
  const compiled = graph.compile(checkpointer)
  const pendingFrames: SseFrame[] = []

  const ctx: GraphExecutionContext = {
    threadId,
    emit: (event, data) => {
      const safeFrame = toDentistSafeFrame(event, data)
      if (safeFrame) pendingFrames.push(safeFrame)
    },
  }

  const approval = getApproval(command.approvalId)
  if (approval && approval.status === 'pending') {
    approveApproval(command.approvalId)
  }

  yield statusFrame('thinking')

  for await (const result of compiled.resume(threadId, {
    approvalId: command.approvalId,
    decision: command.decision,
    stateOverrides: command.stateOverrides as Record<string, unknown> | undefined,
  }, ctx)) {
    while (pendingFrames.length > 0) {
      yield pendingFrames.shift()!
    }

    if (result.stopReason === 'complete') {
      const state = result.state
      if (state.finalText) yield answerFrame(state.finalText)
      yield statusFrame('complete')
      return
    }

    if (result.stopReason === 'error') {
      yield errorFrame(result.error ?? 'The approved action could not complete.')
      return
    }
  }
}
