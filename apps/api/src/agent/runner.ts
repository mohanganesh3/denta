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

import { db } from '../db.ts'
import { getApproval, approveApproval } from '../approvals.ts'
import { getCheckpointer } from './checkpointer.ts'
import { runTool } from './catalog.ts'
import { planApprovalSteps } from './approvals/approvalPlanner.ts'
import { buildEvidenceBundle } from './dataAccess/evidence.ts'
import {
  StateGraph,
  interrupt,
  type GraphExecutionContext,
} from './graph.ts'
import { classifyIntent } from './intent/classifier.ts'
import type { AgentDomain } from './intent/types.ts'
import { planReadSteps } from './planner/readPlanner.ts'
import { composeAnswerText, reasonOverEvidence } from './reasoning/reasoner.ts'
import {
  type DentalPracticeState,
  type AskWorkflow,
  type SourceName,
  type ResumeCommand,
  type ApprovalQueueItem,
  createInitialState,
} from './state.ts'
import { createAgentCard } from './viewModels/cardFactory.ts'
export interface SseFrame {
  event: string
  data: unknown
}

export interface AgentRunRequest {
  userText: string
  sessionId?: string
  currentPage?: string
  workflow?: string
  history?: Array<{ role: 'user' | 'assistant'; content: string }>
}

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

  // Local mode: deterministic intent classifier + data-backed answers — no LLM required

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
  ).run(runId, req.sessionId ?? null, req.userText, null, startedAt)

  publish('agent-run-started', { runId, userText: req.userText }, req.sessionId)

  const initialState = createInitialState({
    threadId,
    runId,
    sessionId: req.sessionId,
    userQuestion: req.userText,
    currentPage: req.currentPage,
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

  // Persist user message for history reload
  if (req.sessionId) {
    db.prepare(
      'INSERT INTO session_messages (id,session_id,ts,kind,payload) VALUES (?,?,?,?,?)'
    ).run(uid('msg'), req.sessionId, startedAt, 'user', JSON.stringify({ text: req.userText }))
  }

  yield statusFrame('thinking')

  for await (const result of compiled.stream(initialState, ctx)) {
    while (pendingFrames.length > 0) {
      const frame = pendingFrames.shift()!
      yield frame
    }

    const state = result.state

    if (result.stopReason === 'complete') {
      // Stream answer text progressively for natural feel
      if (state.finalText) {
        const words = state.finalText.split(/(\s+)/)
        let accumulated = ''
        for (let i = 0; i < words.length; i++) {
          accumulated += words[i]
          if (i % 3 === 2 || i === words.length - 1) {
            yield answerFrame(accumulated)
            await new Promise(r => setTimeout(r, 18))
          }
        }
      }

      yield statusFrame('complete')

      // Persist agent answer for history reload
      if (req.sessionId && state.finalText) {
        db.prepare(
          'INSERT INTO session_messages (id,session_id,ts,kind,payload) VALUES (?,?,?,?,?)'
        ).run(uid('msg'), req.sessionId, nowIso(), 'agent-text', JSON.stringify({ text: state.finalText }))
      }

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
  const agentIntent = classifyIntent({
    text: state.userQuestion,
    currentPage: state.currentPage,
  })

  if (agentIntent.riskLevel === 'blocked') {
    return {
      agentIntent,
      resolvedIntent: 'refused',
      refusalReason: 'This request would bypass the human-review guardrail. Denta requires approval before any patient message, claim submission, payroll release, order placement, or schedule change leaves the practice.',
      workflowTitle: 'Approval policy',
      finalText: 'I cannot bypass Denta approval gates or submit clinical, billing, payroll, schedule, or patient-message actions without review. Ask me to prepare the work for review, and I will stage it with the blocking reason visible.',
    }
  }

  const wf = workflowFromDomain(agentIntent.domain)
  const wfDef = WORKFLOW_DEFINITIONS[wf] ?? WORKFLOW_DEFINITIONS['global']

  const resolvedIntent: DentalPracticeState['resolvedIntent'] = agentIntent.requestedAction === 'none'
    ? 'read_only'
    : 'read_then_write'

  return {
    agentIntent,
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
  const intent = state.agentIntent ?? classifyIntent({
    text: state.userQuestion,
  })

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

  const reads = planReadSteps(intent)
  await Promise.all(reads.map(read => runCached(read.name, read.args ?? {})))

  return {
    readCache,
    toolCalls,
    agentIntent: intent,
  }
}


async function draftApprovalsNode(
  state: DentalPracticeState,
  _ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const approvalQueue: ApprovalQueueItem[] = [...state.approvalQueue]
  const toolCalls = [...state.toolCalls]
  const intent = state.agentIntent ?? classifyIntent({
    text: state.userQuestion,
  })
  const evidence = buildEvidenceBundle(intent, state)
  const writeTools = planApprovalSteps(state, intent, evidence)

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
    agentIntent: intent,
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
  const intent = state.agentIntent ?? classifyIntent({
    text: state.userQuestion,
  })
  const answer = state.resolvedIntent === 'refused' && state.finalText
    ? state.finalText
    : composeAnswerText(intent, reasonOverEvidence(intent, buildEvidenceBundle(intent, state)))

  ctx.emit('internal_answer', { fullText: answer })

  return {
    agentIntent: intent,
    finalText: answer,
    answerStreamed: true,
  }
}

async function formatCardNode(
  state: DentalPracticeState,
  ctx: GraphExecutionContext,
): Promise<Partial<DentalPracticeState>> {
  const intent = state.agentIntent ?? classifyIntent({
    text: state.userQuestion,
  })
  const evidence = buildEvidenceBundle(intent, state)
  const { cardKind, cardData } = createAgentCard(intent, evidence)

  if (cardKind === 'none') return {}

  ctx.emit('internal_card', {
    cardKind,
    cardData,
  })

  return {
    agentIntent: intent,
    richCardKind: cardKind,
    richCardData: cardData,
  }
}


interface WorkflowDef {
  title: string
  sources: SourceName[]
}

const WORKFLOW_DEFINITIONS: Record<string, WorkflowDef> = {
  production: {
    title: 'Production review',
    sources: ['Dentrix', 'QuickBooks'],
  },
  collections: {
    title: 'Collections review',
    sources: ['QuickBooks', 'Dentrix'],
  },
  'new-patients': {
    title: 'New patient flow',
    sources: ['Dentrix'],
  },
  moneyball: {
    title: 'Moneyball metrics',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
  'ar-aging': {
    title: 'AR aging review',
    sources: ['QuickBooks', 'Dentrix'],
  },
  claims: {
    title: 'Claims exception workflow',
    sources: ['Dentrix', 'QuickBooks'],
  },
  'claims-review': {
    title: 'Claims review queue',
    sources: ['Dentrix', 'QuickBooks'],
  },
  'claims-posted': {
    title: 'Auto-posted claims',
    sources: ['Dentrix', 'QuickBooks'],
  },
  providers: {
    title: 'Provider scorecards',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
  'hygiene-recall': {
    title: 'Hygiene recall recovery',
    sources: ['Dentrix'],
  },
  schedule: {
    title: 'Schedule recovery',
    sources: ['Dentrix'],
  },
  phone: {
    title: 'Phone workflow',
    sources: ['Dentrix'],
  },
  payroll: {
    title: 'Payroll run',
    sources: ['QuickBooks', 'Gusto'],
  },
  inventory: {
    title: 'Inventory control',
    sources: ['Dentrix'],
  },
  reports: {
    title: 'Monthly close',
    sources: ['QuickBooks'],
  },
  global: {
    title: 'Practice command center',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
}

function workflowFromDomain(domain: AgentDomain): AskWorkflow {
  const mapping: Record<AgentDomain, AskWorkflow> = {
    global: 'global',
    production: 'production',
    collections: 'collections',
    'new-patients': 'new-patients',
    moneyball: 'moneyball',
    'ar-aging': 'ar-aging',
    claims: 'claims',
    'claims-review': 'claims-review',
    'claims-posted': 'claims-posted',
    providers: 'providers',
    'hygiene-recall': 'hygiene-recall',
    schedule: 'schedule',
    phone: 'phone',
    payroll: 'payroll',
    inventory: 'inventory',
    reports: 'reports',
    refusal: 'global',
  }
  return mapping[domain]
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
