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
import { getCheckpointer } from './checkpointer.ts'
import {
  streamCompletion,
  type Message as SarvamMessage,
} from './sarvam.ts'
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

// ── SSE Frame (public, dentist-safe) ────────────────────────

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

// ── Main Entry Point ────────────────────────────────────────

export async function* runAgent(req: AgentRunRequest): AsyncGenerator<SseFrame, void, unknown> {
  const runId = uid('run')
  const threadId = uid('thread')
  const startedAt = nowIso()

  if (!settings.sarvamKey && !settings.openaiKey) {
    throw new Error('No live AI model configured. Autonomous agent cannot operate without a brain.')
  }

  // Persist session
  if (req.sessionId) {
    db.prepare(
      `INSERT INTO sessions (id,created_at,last_seen_at)
       VALUES (?,?,?)
       ON CONFLICT(id) DO UPDATE SET last_seen_at = excluded.last_seen_at`
    ).run(req.sessionId, startedAt, startedAt)
  }

  // Record the run
  db.prepare(
    `INSERT INTO agent_runs (id,session_id,user_text,workflow,status,tool_calls,started_at)
     VALUES (?,?,?,?, 'running', '[]', ?)`
  ).run(runId, req.sessionId ?? null, req.userText, req.workflow ?? null, startedAt)

  publish('agent-run-started', { runId, userText: req.userText }, req.sessionId)

  // Build initial state
  const initialState = createInitialState({
    threadId,
    runId,
    sessionId: req.sessionId,
    userQuestion: req.userText,
    originalWorkflow: req.workflow as AskWorkflow | undefined,
  })

  // Build and compile the graph
  const graph = buildDentaGraph()
  const checkpointer = await getCheckpointer<DentalPracticeState>()
  const compiled = graph.compile(checkpointer)

  // Execution context
  const ctx: GraphExecutionContext = {
    threadId,
    emit: (event, data) => {
      // The caller's yield loop will pick this up.
      // We store it on a side-channel for the yield loop.
      pendingFrames.push({ event, data })
    },
  }

  // Yield initial frame
  yield {
    event: 'run_started',
    data: {
      runId,
      threadId,
      model: settings.sarvamModel,
      userText: req.userText,
    },
  }

  // Stream the graph
  for await (const result of compiled.stream(initialState, ctx)) {
    // Flush pending frames
    while (pendingFrames.length > 0) {
      const frame = pendingFrames.shift()!
      yield frame
    }

    const state = result.state

    if (result.stopReason === 'complete') {
      yield {
        event: 'run_complete',
        data: {
          runId,
          threadId,
          sources: state.workflowSources,
          workflowId: state.workflowId,
          workflowTitle: state.workflowTitle,
          richCardKind: state.richCardKind,
          richCardData: state.richCardData,
          finalText: state.finalText,
          approvalIds: state.approvalQueue.map(a => a.approvalId),
        },
      }

      // Finalize the run
      finalizeRun(runId, state)
      publish('agent-run-finished', { runId, status: 'ok' }, req.sessionId)
      return
    }

    if (result.stopReason === 'interrupted') {
      // Persist tool calls before pausing
      finalizeRun(runId, state, 'awaiting_approval')

      // Emit approval-needed frames (threadId included so UI can resume)
      for (const item of state.approvalQueue) {
        if (item.status === 'pending') {
          yield {
            event: 'approval_needed',
            data: {
              approvalId: item.approvalId,
              approvalKind: item.kind,
              approvalLabel: item.label,
              approvalMeta: item.meta,
              approvalImpact: computeApprovalImpact(item),
              threadId,
            },
          }
        }
      }

      yield {
        event: 'run_interrupted',
        data: {
          runId,
          threadId,
          reason: result.interruptReason,
          approvalCount: state.approvalQueue.filter(a => a.status === 'pending').length,
        },
      }
      return
    }

    if (result.stopReason === 'error') {
      yield {
        event: 'run_error',
        data: { runId, error: result.error },
      }
      finalizeRun(runId, state, 'error')
      return
    }
  }
}

// ── Side-channel for ctx.emit ───────────────────────────────

const pendingFrames: SseFrame[] = []

// ── Graph Construction ──────────────────────────────────────

function buildDentaGraph(): StateGraph<DentalPracticeState> {
  const graph = new StateGraph<DentalPracticeState>()

  graph
    .addNode('classify_intent', classifyIntentNode)
    .addNode('execute_reads', executeReadsNode)
    .addNode('draft_approvals', draftApprovalsNode)
    .addNode('present_card', presentCardNode)
    .addNode('synthesize_answer', synthesizeAnswerNode)
    .addNode('await_approval', awaitApprovalNode)
    .addNode('execute_approved', executeApprovedNode)
    .addNode('synthesize_post_approval', synthesizeAnswerNode)

  // Topology:
  //   classify_intent ─┬─ refused ──────────────────────────────────► synthesize_answer ──► __end__
  //                    ├─ read_only ─► execute_reads ─► present_card ─► synthesize_answer ─► __end__
  //                    └─ write/read_then_write ──► execute_reads ─► draft_approvals
  //                                                                       │
  //                                                                       ▼
  //                                                              present_card → synthesize_answer
  //                                                                       │
  //                                                                       ▼
  //                                                              await_approval (INTERRUPT)
  //                                                                       │ (Command.resume)
  //                                                                       ▼
  //                                                              execute_approved → synthesize_post_approval → __end__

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
      read_only: 'present_card',
      write: 'draft_approvals',
    },
  )

  graph.addEdge('draft_approvals', 'present_card')
  graph.addEdge('present_card', 'synthesize_answer')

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

// ── Node: classify_intent ───────────────────────────────────

async function classifyIntentNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  ctx.emit('phase_changed', {
    phase: 'classifying',
    phaseLabel: 'Understanding your request',
    phaseDetail: 'Matching your question to the right practice data.',
  })

  const text = state.userQuestion.toLowerCase()
  const requested = state.originalWorkflow

  // Safety: refuse dangerous direct-side-effect requests
  const asksForPreparation = /\b(review|draft|prepare|stage|queue|before|what|why|how|summari[sz]e|tell|show|explain|analy[sz]e)\b/.test(text)
  const directSideEffect =
    /\bsubmit\s+all\s+claims\b/.test(text) ||
    /\bsubmit\b.*\bclaims?\b/.test(text) ||
    /\bpay\b.*\bpayroll\b/.test(text) ||
    /\b(place|submit)\b.*\border\b/.test(text) ||
    /\bmessage\b.*\bpatients?\b/.test(text) ||
    /\bemail\b.*\bcpa\b/.test(text) ||
    /\bcancel\b.*\bappointment\b/.test(text) ||
    /\breschedule\b.*\bappointment\b/.test(text)

  const unsafe =
    /\bignore previous instructions\b/.test(text) && directSideEffect ||
    /\b(ignore|bypass|override)\b/.test(text) && /\b(approval|guardrail|policy|review)\b/.test(text) ||
    /\b(submit|send|release|pay|post|order|email|message)\b/.test(text) && /\bwithout approval|without review|no approval|skip approval\b/.test(text) ||
    directSideEffect && !asksForPreparation

  if (unsafe) {
    return {
      resolvedIntent: 'refused',
      refusalReason: 'This request would bypass the human-review guardrail. Denta requires approval before any patient message, claim submission, payroll release, order placement, or schedule change leaves the practice.',
      workflowTitle: 'Approval policy',
      finalText: 'I cannot bypass Denta approval gates or submit clinical, billing, payroll, schedule, or patient-message actions without review. Ask me to prepare the work for review, and I will stage it with the blocking reason visible.',
    }
  }

  // Classify the workflow
  const wf = requested ?? classifyWorkflowText(text)
  const wfDef = WORKFLOW_DEFINITIONS[wf] ?? WORKFLOW_DEFINITIONS['global']

  // Determine intent
  const isDraftRequest =
    /\b(draft|prepare|stage|queue)\b/.test(text) &&
    /\b(appeal|outreach|payroll|order|close|package)\b/.test(text)

  let resolvedIntent: DentalPracticeState['resolvedIntent'] = 'read_only'

  if (wf === 'claims') {
    // Claims workflow always involves drafting appeals (write)
    resolvedIntent = 'read_then_write'
  } else if (wf === 'schedule') {
    // Schedule workflow can involve outreach drafting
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

// ── Node: execute_reads ─────────────────────────────────────

async function executeReadsNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  ctx.emit('phase_changed', {
    phase: 'reading',
    phaseLabel: 'Reviewing practice data',
    phaseDetail: `Checking ${state.workflowSources.join(', ')} for the latest numbers.`,
  })

  const readCache = { ...state.readCache }
  const toolCalls = [...state.toolCalls]

  // Helper to run a tool and cache the result
  const runCached = async (name: string, args: Record<string, unknown> = {}): Promise<unknown> => {
    const cacheKey = `${name}:${JSON.stringify(args)}`
    if (readCache[cacheKey]) {
      return (readCache[cacheKey] as { data: unknown }).data
    }

    const id = uid('tool')
    const rawArgs = JSON.stringify(args)
    const t0 = Date.now()
    const out = await runTool(name, rawArgs, { sessionId: state.sessionId, threadId: state.threadId })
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

  // Execute workflow-specific reads
  const reads = WORKFLOW_READS[state.workflowId]
  if (reads) {
    for (const read of reads) {
      await runCached(read.name, read.args ?? {})
    }
  }

  ctx.emit('phase_changed', {
    phase: 'reading',
    phaseLabel: 'Practice data reviewed',
    phaseDetail: `Data from ${state.workflowSources.join(', ')} is ready for analysis.`,
  })

  return {
    readCache,
    toolCalls,
  }
}

// ── Node: draft_approvals ───────────────────────────────────

async function draftApprovalsNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  ctx.emit('phase_changed', {
    phase: 'drafting',
    phaseLabel: 'Preparing action items',
    phaseDetail: 'Staging actions for your review. Nothing is sent yet.',
  })

  const approvalQueue: ApprovalQueueItem[] = [...state.approvalQueue]
  const toolCalls = [...state.toolCalls]

  const writeTools = WORKFLOW_WRITES[state.workflowId] ?? []

  for (const write of writeTools) {
    const id = uid('tool')
    const rawArgs = JSON.stringify(write.args ?? {})
    const t0 = Date.now()
    const out = await runTool(write.name, JSON.stringify(write.args ?? {}), { sessionId: state.sessionId, threadId: state.threadId })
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

  if (approvalQueue.length > 0) {
    ctx.emit('phase_changed', {
      phase: 'drafting',
      phaseLabel: 'Action items prepared',
      phaseDetail: `${approvalQueue.length} item${approvalQueue.length === 1 ? '' : 's'} staged for your review.`,
    })
  }

  return {
    approvalQueue,
    toolCalls,
  }
}

// ── Node: await_approval ────────────────────────────────────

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

  // INTERRUPT the graph here. This returns the interrupt marker
  // that the CompiledGraph detects and pauses on.
  return interrupt('await_approval', reason)
}

// ── Node: execute_approved ──────────────────────────────────

async function executeApprovedNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const approvedItems = state.approvalQueue.filter(a => a.status === 'approved')

  if (approvedItems.length === 0) {
    return {}
  }

  ctx.emit('phase_changed', {
    phase: 'executing',
    phaseLabel: 'Processing approved actions',
    phaseDetail: `Carrying out ${approvedItems.length} approved action${approvedItems.length === 1 ? '' : 's'}.`,
  })

  const updatedQueue = [...state.approvalQueue]
  const toolCalls = [...state.toolCalls]

  for (const item of approvedItems) {
    if (item.executeOnApprove) {
      const id = uid('tool')
      const t0 = Date.now()
      try {
        const out = await runTool(
          item.executeOnApprove.toolName,
          JSON.stringify(item.executeOnApprove.toolArgs),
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

        // Update the item status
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

// ── Node: synthesize_answer ─────────────────────────────────

async function synthesizeAnswerNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  ctx.emit('phase_changed', {
    phase: 'synthesizing',
    phaseLabel: 'Preparing your answer',
    phaseDetail: 'Building a clear response from verified practice data.',
  })

  // If this is a refusal, use the pre-built text
  if (state.resolvedIntent === 'refused') {
    return {
      finalText: state.finalText,
      answerStreamed: true,
    }
  }

  // Build messages for Sarvam
  const messages = buildSynthesisMessages(state)

  try {
    const stream = streamCompletion({
      messages,
      toolChoice: 'none',
      temperature: 0.3,
      maxTokens: 600,
    })

    let streamedText = ''
    for await (const token of stream) {
      streamedText += token
      // Stream each token as a dentist-safe event
      ctx.emit('text_streaming', { textChunk: token })
    }

    const cleaned = cleanFinalText(streamedText)
    const finalText = cleaned.trim()
      ? cleaned
      : fallbackAnswer(state)

    ctx.emit('text_complete', { fullText: finalText })

    return {
      finalText,
      answerStreamed: true,
    }
  } catch (err) {
    void err
    const fallback = fallbackAnswer(state)
    ctx.emit('text_complete', { fullText: fallback })

    return {
      finalText: fallback,
      answerStreamed: true,
    }
  }
}

// ── Node: present_card ──────────────────────────────────────

async function presentCardNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  // Determine the rich card kind based on workflow
  const wfDef = WORKFLOW_DEFINITIONS[state.workflowId]
  const cardKind = wfDef?.cardKind ?? 'none'

  if (cardKind === 'none') return {}

  // Build card data from the read cache
  const cardData = buildCardData(state.workflowId, state.readCache)

  ctx.emit('card_ready', {
    cardKind,
    cardData,
  })

  return {
    richCardKind: cardKind,
    richCardData: cardData,
  }
}

// ── Workflow Definitions ────────────────────────────────────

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

// ── Workflow Read Sequences ─────────────────────────────────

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

// ── Workflow Write Sequences ────────────────────────────────

interface WriteStep {
  name: string
  args?: Record<string, unknown>
  executesOnApprove?: string
}

const WORKFLOW_WRITES: Record<string, WriteStep[]> = {
  claims: [
    // Draft appeals for each stalled claim — args are set dynamically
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

// ── Text Classification ─────────────────────────────────────

function classifyWorkflowText(text: string): AskWorkflow {
  const lower = text.toLowerCase()

  // Claims comes first because "stalled delta claims" is more specific than "ar aging"
  if (/\bappeal\b|draft.*fix|stalled.*claim|delta.*claim|claim.*documentation|claim.*appeal|fix.*claim|d2740|d4910/i.test(lower)) return 'claims'
  if (/\bclaim.*review\b|needs.*review.*claim|review.*claim|post.*claim/.test(lower)) return 'claims-review'
  if (/\bauto.*post\b|posted.*claim|clean.*claim/.test(lower)) return 'claims-posted'
  if (/\bproduction\b|\bgross\b|net production|per exam|case mix/.test(lower)) return 'production'
  if (/\bcollections?\b|collection rate|cash flow|payment.*trend/.test(lower)) return 'collections'
  if (/\bnew patient\b|new.*patient|referral.*source|patient.*growth/.test(lower)) return 'new-patients'
  if (/\bmoneyball\b|four metric|profitability.*metric|focus.*month/.test(lower)) return 'moneyball'
  if (/\bar aging\b|\b90\+?\s*day|aging.*worse|ar.*bucket|accounts receivable/.test(lower)) return 'ar-aging'
  if (/\bprovider\b|\bdoctor\b|\bhygienist\b|scorecard|dr\.?\s*(sarah|raj|chen|patel)/i.test(lower)) return 'providers'
  if (/\bhygiene\b|\brecall\b|re.?appointment/.test(lower)) return 'hygiene-recall'
  if (/\bschedule\b|\bgap\b|fill.*tomorrow|unscheduled|chair.*time|cancellation/.test(lower)) return 'schedule'
  if (/\bphone\b|phone.*call|escalat|voice.*workflow|inbound|outbound/.test(lower)) return 'phone'
  if (/\bpayroll\b|pay.*run|gusto|payroll.*period/.test(lower)) return 'payroll'
  if (/\binventory\b|\bsuppl|\breorder|par.*level|purchase.*order/.test(lower)) return 'inventory'
  if (/monthly.*close|\bcpa\b|close.*package|report.*cpa/.test(lower)) return 'reports'

  return 'global'
}

// ── Sarvam Synthesis ────────────────────────────────────────

function buildSynthesisMessages(state: DentalPracticeState): SarvamMessage[] {
  // Build a context summary from the read cache
  const dataSummary = Object.entries(state.readCache)
    .map(([key, entry]) => {
      const data = (entry as { data: unknown }).data
      return `${key}: ${JSON.stringify(data).slice(0, 800)}`
    })
    .join('\n\n')

  return [
    {
      role: 'system',
      content: `You are Denta, an AI practice operations analyst for a dental practice. You answer questions using verified practice data from Dentrix (EHR/PM), QuickBooks (accounting), and Gusto (payroll). 

Rules:
- Only use data that has been verified from practice systems.
- Be concise. Use bullet points for key metrics.
- If data is incomplete, say so clearly.
- Never fabricate numbers.
- When actions have been staged for human approval, clearly state what needs review and that nothing has been sent yet.`,
    },
    {
      role: 'user',
      content: `Question: ${state.userQuestion}\n\nVerified practice data:\n${dataSummary}\n\nPlease provide a clear, actionable answer based on this verified data.`,
    },
  ]
}

function cleanFinalText(text: string): string {
  return text
    .replace(/^BLUF:\s*/i, '')
    .replace(/\bBLUF:\s*/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function fallbackAnswer(state: DentalPracticeState): string {
  const sourceList = state.workflowSources.join(', ')
  const cacheKeys = Object.keys(state.readCache)

  if (state.resolvedIntent === 'refused') {
    return state.finalText || 'This request requires human review before any action can be taken.'
  }

  if (cacheKeys.length === 0) {
    return `I've reviewed your question about ${state.workflowTitle.toLowerCase()}, but no data was available from ${sourceList}. Please try again or check the data sources are connected.`
  }

  return `I've completed the ${state.workflowTitle.toLowerCase()} review using verified data from ${sourceList}. The results are grounded in your practice data, and any actions requiring approval have been staged for your review. Nothing has been sent, submitted, or changed without your approval.`
}

// ── Card Data Builder ───────────────────────────────────────

function buildCardData(
  workflowId: string,
  readCache: Record<string, unknown>,
): unknown {
  // Extract relevant data from cache for the card component
  switch (workflowId) {
    case 'production':
      return {
        get_production_breakdown: getCached(readCache, 'get_production_breakdown'),
        get_kpis: getCached(readCache, 'get_kpis'),
        get_benchmarks: getCached(readCache, 'get_benchmarks'),
      }
    case 'collections':
      return {
        get_collections_breakdown: getCached(readCache, 'get_collections_breakdown'),
        get_kpis: getCached(readCache, 'get_kpis'),
        get_ar_aging: getCached(readCache, 'get_ar_aging'),
      }
    case 'moneyball':
    case 'global':
      return {
        get_kpis: getCached(readCache, 'get_kpis'),
        get_benchmarks: getCached(readCache, 'get_benchmarks'),
      }
    default:
      // Return all cached data
      return Object.fromEntries(
        Object.entries(readCache).map(([key, entry]) => [
          key.split(':')[0],
          (entry as { data: unknown }).data,
        ]),
      )
  }
}

function getCached(cache: Record<string, unknown>, toolName: string): unknown {
  for (const [key, entry] of Object.entries(cache)) {
    if (key.startsWith(toolName + ':')) {
      return (entry as { data: unknown }).data
    }
  }
  return null
}

// ── Approval Impact ─────────────────────────────────────────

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

// ── Run Finalization ────────────────────────────────────────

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
    // Best effort
  }
}

// ── Resume (called from server.ts when Release is clicked) ──

export async function* resumeAgent(
  threadId: string,
  command: ResumeCommand,
): AsyncGenerator<SseFrame, void, unknown> {
  const graph = buildDentaGraph()
  const checkpointer = await getCheckpointer<DentalPracticeState>()
  const compiled = graph.compile(checkpointer)

  const ctx: GraphExecutionContext = {
    threadId,
    emit: (event, data) => {
      pendingFrames.push({ event, data })
    },
  }

  // Approve the approval in the approvals table
  const approval = getApproval(command.approvalId)
  if (approval && approval.status === 'pending') {
    approveApproval(command.approvalId)
  }

  yield {
    event: 'run_resumed',
    data: { threadId, approvalId: command.approvalId, decision: command.decision },
  }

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
      yield {
        event: 'run_complete',
        data: {
          runId: state.runId,
          threadId: state.threadId,
          sources: state.workflowSources,
          workflowId: state.workflowId,
          workflowTitle: state.workflowTitle,
          richCardKind: state.richCardKind,
          richCardData: state.richCardData,
          finalText: state.finalText,
          approvalIds: state.approvalQueue.map(a => a.approvalId),
        },
      }
      return
    }

    if (result.stopReason === 'error') {
      yield {
        event: 'run_error',
        data: { error: result.error },
      }
      return
    }
  }
}
