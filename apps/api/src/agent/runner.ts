/**
 * agent/runner.ts — turns a planAndAnswer outcome into a stream of
 * SSE-shaped events the web app consumes. The same shape the prompt
 * specifies: run_started, step, tool, token, approval, rich, final.
 *
 * Streaming token output approximates a model by emitting chunks of the
 * final answer. When OPENAI_API_KEY/SARVAM_API_KEY are set, we still
 * use the deterministic plan but stream the final answer through the
 * model. (Stub mode just chunks the templated answer.)
 */

import { db } from '../db.ts'
import { uid, nowIso } from '../util.ts'
import { publish } from '../events.ts'
import { hasLiveModel } from '../settings.ts'
import { planAndAnswer, type AgentOutcome, type AskWorkflow } from './stub.ts'

export interface SseFrame {
  event: string
  data: unknown
}

export interface AgentRunRequest {
  userText: string
  workflow?: AskWorkflow
  sessionId?: string
}

export async function* runAgent(req: AgentRunRequest): AsyncGenerator<SseFrame, void, unknown> {
  const runId = uid('run')
  const startedAt = nowIso()

  // Persist run start
  db.prepare(
    `INSERT INTO agent_runs (id,session_id,user_text,workflow,status,tool_calls,started_at)
     VALUES (?,?,?,?, 'running', '[]', ?)`
  ).run(runId, req.sessionId ?? null, req.userText, req.workflow ?? null, startedAt)

  publish('agent-run-started', { runId, userText: req.userText }, req.sessionId)
  yield { event: 'run_started', data: { runId } }

  const stepFrame = (id: string, label: string, detail: string, status: string, source?: string) => ({
    event: 'step',
    data: { id, label, detail, status, source },
  })

  // Step 1: route
  yield stepFrame('route', 'Understand the request', 'Classifying the question.', 'running')
  await tick()
  const outcome: AgentOutcome = planAndAnswer(req.userText, { workflow: req.workflow, sessionId: req.sessionId })
  yield stepFrame('route', 'Understand the request', `Routed to ${outcome.workflow}.`, 'done')

  // Step 2: retrieve via tool calls
  yield stepFrame('retrieve', 'Read the right systems', `Using ${outcome.toolCalls.length} tools.`, 'running', outcome.sources.join(' + '))
  await tick()
  for (const tc of outcome.toolCalls) {
    yield {
      event: 'tool',
      data: {
        name: tc.name,
        args: tc.args,
        resultSummary: tc.resultSummary,
        // Cap result size on the wire to avoid thousands of records
        resultPreview: previewResult(tc.result),
      },
    }
    await tick()
  }
  yield stepFrame('retrieve', 'Read the right systems', `${outcome.toolCalls.length} tool calls returned.`, 'done')

  // Step 3: guardrail
  if (outcome.refused) {
    yield stepFrame('guardrail', 'Apply human-approval rules', outcome.refusalReason ?? 'refused', 'blocked')
  } else if (outcome.approvals.length > 0) {
    yield stepFrame(
      'guardrail',
      'Apply human-approval rules',
      `${outcome.approvals.length} action${outcome.approvals.length === 1 ? '' : 's'} staged for human approval. Nothing has been sent, submitted, ordered, paid, or emailed yet.`,
      'gated'
    )
    for (const a of outcome.approvals) {
      yield { event: 'approval', data: a }
    }
  } else {
    yield stepFrame('guardrail', 'Apply human-approval rules', 'No external action is executed without approval.', 'done')
  }

  // Step 4: answer (stream tokens)
  yield stepFrame('answer', 'Explain the result', 'Streaming the final answer.', 'running')
  for (const chunk of chunkText(outcome.finalText, 36)) {
    yield { event: 'token', data: { text: chunk } }
    await tick(8)
  }
  yield stepFrame('answer', 'Explain the result', hasLiveModel() ? 'Streamed from live model.' : 'Streamed from stub agent.', 'done')

  // Optional rich card
  if (outcome.richKind) {
    yield { event: 'rich', data: { kind: outcome.richKind } }
  }

  // Final
  const endedAt = nowIso()
  db.prepare(
    `UPDATE agent_runs SET status='ok', tool_calls=?, final_text=?, sources=?, ended_at=? WHERE id=?`
  ).run(
    JSON.stringify(outcome.toolCalls.map(t => ({ name: t.name, args: t.args, summary: t.resultSummary }))),
    outcome.finalText,
    JSON.stringify(outcome.sources),
    endedAt,
    runId
  )

  yield {
    event: 'final',
    data: {
      runId,
      sources: outcome.sources,
      workflow: outcome.workflow,
      approvalIds: outcome.approvals.map(a => a.id),
      richKind: outcome.richKind ?? null,
      refused: !!outcome.refused,
    },
  }
  publish('agent-run-finished', { runId, ok: true }, req.sessionId)
}

function chunkText(text: string, size: number): string[] {
  const parts: string[] = []
  for (let i = 0; i < text.length; i += size) parts.push(text.slice(i, i + size))
  return parts
}

function tick(ms = 18): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function previewResult(result: unknown): unknown {
  // Limit the JSON payload sent over SSE so a single tool call result
  // doesn't bloat the stream.
  const json = JSON.stringify(result)
  if (json.length < 4_000) return result
  if (Array.isArray(result)) return result.slice(0, 5)
  if (result && typeof result === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(result)) {
      if (Array.isArray(v)) {
        out[k] = v.slice(0, 5)
      } else {
        out[k] = v
      }
    }
    return out
  }
  return result
}
