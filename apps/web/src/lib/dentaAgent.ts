/**
 * dentaAgent.ts — SSE consumer for the server agent.
 *
 * Posts the user text to /api/agent/run and dispatches each frame
 * (run_started, step, tool, token, approval, rich, final) into the
 * reducer callbacks. The plan, the tool calls, the guardrail decision,
 * and the streamed answer all come from the server. There are no
 * setTimeout-based "live agent" steps in this file.
 */

import { api, parseSSE } from './api/client'
import { uid } from './util'
import type {
  AgentActivity,
  ApprovalItem,
  ApprovalStatus,
  AskWorkflow,
  ChatContext,
  Message,
  SourceName,
} from './types'

export interface DentaAgentCallbacks {
  addMessage: (m: Message) => void
  updateMessage: (id: string, patch: Partial<Message>) => void
  addApproval: (item: ApprovalItem) => void
  setStreaming?: (id: string | null) => void
  resetIdleTimer?: () => void
}

export interface RunDentaAgentArgs {
  userText: string
  history: Message[]
  workflow?: AskWorkflow
  context?: ChatContext
  sessionId?: string
  callbacks: DentaAgentCallbacks
  signal?: AbortSignal
  pushUserMessage?: boolean
}

const WORKFLOW_LABEL: Record<AskWorkflow, string> = {
  global: 'Practice command center',
  production: 'Production review',
  collections: 'Collections review',
  'new-patients': 'New patient flow',
  moneyball: 'Moneyball metrics',
  'ar-aging': 'AR aging review',
  claims: 'Claims exception workflow',
  'claims-review': 'Claims review queue',
  'claims-posted': 'Auto-posted claims',
  providers: 'Provider scorecards',
  'hygiene-recall': 'Hygiene recall recovery',
  schedule: 'Schedule recovery',
  phone: 'Phone workflow',
  payroll: 'Payroll run',
  inventory: 'Inventory control',
  reports: 'Monthly close',
}

interface ApprovalFrame {
  id: string
  kind: ApprovalItem['kind']
  label: string
  meta?: string
  status: ApprovalStatus
  blockedReason?: string
  wouldBlock?: boolean
  wouldBlockReason?: string
}

interface StepFrame {
  id: string
  label: string
  detail: string
  status: AgentActivity['status']
  source?: string
}

interface FinalFrame {
  runId: string
  sources: SourceName[]
  workflow: AskWorkflow
  approvalIds: string[]
  richKind?: string | null
  refused?: boolean
}

export async function runDentaAgent(args: RunDentaAgentArgs): Promise<void> {
  const {
    userText,
    workflow,
    context,
    sessionId,
    callbacks: { addMessage, updateMessage, addApproval, setStreaming, resetIdleTimer },
    signal,
    pushUserMessage = true,
  } = args

  resetIdleTimer?.()

  const runWorkflow: AskWorkflow = workflow ?? (context?.id as AskWorkflow) ?? 'global'

  if (pushUserMessage) {
    addMessage({
      id: uid('msg'),
      ts: Date.now(),
      kind: 'user',
      text: userText,
    })
  }

  const agentId = uid('msg')
  let activity: AgentActivity[] = [
    { id: 'route', label: 'Understand the request', detail: 'Sending to the server.', status: 'running' },
  ]
  addMessage({
    id: agentId,
    ts: Date.now(),
    kind: 'agent-text',
    text: '',
    streaming: true,
    runTitle: WORKFLOW_LABEL[runWorkflow],
    activity,
  })
  setStreaming?.(agentId)

  const update = (patch: Partial<Message>) => updateMessage(agentId, patch)
  const setActivity = (id: string, patch: Partial<AgentActivity>) => {
    const idx = activity.findIndex(a => a.id === id)
    if (idx >= 0) {
      activity = [...activity]
      activity[idx] = { ...activity[idx], ...patch }
    } else {
      activity = [...activity, { id, label: patch.label ?? id, detail: patch.detail ?? '', status: patch.status ?? 'queued', source: patch.source }]
    }
    update({ activity, streaming: true })
  }

  let accumText = ''
  let res: Response

  try {
    res = await api.postStream('/agent/run', {
      userText,
      workflow: runWorkflow,
      sessionId,
    }, signal)
  } catch (err) {
    update({
      text: `Could not reach the agent service: ${(err as Error).message}. The workflow state is unchanged.`,
      streaming: false,
      activity: [{ ...activity[0], status: 'blocked', detail: 'Network error.' }],
    })
    setStreaming?.(null)
    return
  }

  try {
    for await (const frame of parseSSE(res.body!)) {
      let payload: unknown
      try { payload = JSON.parse(frame.data) } catch { continue }

      switch (frame.event) {
        case 'run_started':
          // No-op; the run is already shown.
          break

        case 'step': {
          const s = payload as StepFrame
          setActivity(s.id, {
            label: s.label,
            detail: s.detail,
            status: s.status,
            source: s.source,
          })
          break
        }

        case 'tool': {
          const t = payload as { name: string; resultSummary: string }
          // Append to the existing 'retrieve' activity detail so the user sees
          // each individual tool name flow past.
          setActivity('retrieve', {
            label: 'Read the right systems',
            detail: t.resultSummary ? `${t.name} → ${t.resultSummary}` : `Called ${t.name}.`,
            status: 'running',
          })
          break
        }

        case 'token': {
          const t = payload as { text: string }
          accumText += t.text
          update({ text: accumText, streaming: true })
          break
        }

        case 'approval': {
          const a = payload as ApprovalFrame
          addApproval({
            id: a.id,
            kind: a.kind,
            label: a.label,
            meta: a.meta,
            status: a.status,
            blockedReason: a.blockedReason,
          })
          break
        }

        case 'rich': {
          const r = payload as { kind: string }
          // Insert the rich card after the agent text.
          addMessage({
            id: uid('msg'),
            ts: Date.now(),
            kind: r.kind as Message['kind'],
          } as Message)
          break
        }

        case 'final': {
          const f = payload as FinalFrame
          update({
            text: accumText || 'The agent run completed without text.',
            streaming: false,
            activity,
            sources: f.sources,
          })
          break
        }

        case 'error': {
          const e = payload as { message: string }
          update({
            text: `Agent error: ${e.message}`,
            streaming: false,
          })
          break
        }
      }
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') {
      update({
        text: accumText || `Agent stream interrupted: ${(err as Error).message}.`,
        streaming: false,
      })
    }
  } finally {
    setStreaming?.(null)
    resetIdleTimer?.()
  }
}

export function classifyIntent(_userText: string): AskWorkflow {
  // Server-side classification now; the local helper is retained as a noop
  // for any callers still importing it.
  return 'global'
}
