/**
 * dentaAgent.ts — SSE consumer for the dentist-safe agent graph.
 *
 * Posts user text to /api/agent/run and dispatches dentist-safe frames:
 *   - status: compact workflow state
 *   - answer: conversational BLUF text
 *   - card: structured rich card data for rendering
 *   - approval_needed: human-in-the-loop gate triggered
 *   - error: retryable failure state
 *
 * ZERO internal telemetry reaches the UI.
 */

import { api, parseSSE } from './api/client'
import { uid } from './util'
import type {
  ApprovalItem,
  AskWorkflow,
  ChatContext,
  Message,
} from './types'

export interface DentaAgentCallbacks {
  addMessage: (m: Message) => void
  updateMessage: (id: string, patch: Partial<Message>) => void
  addApproval: (item: ApprovalItem) => void
  setStreaming?: (id: string | null) => void
  setPhase?: (phase: string | null, detail?: string) => void
  setThreadId?: (id: string | null) => void
  setPage?: (page: string) => void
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

export async function runDentaAgent(args: RunDentaAgentArgs): Promise<void> {
  const {
    userText,
    workflow,
    context,
    sessionId,
    callbacks: {
      addMessage,
      updateMessage,
      addApproval,
      setStreaming,
      setPhase,
      setPage,
      resetIdleTimer,
    },
    signal,
    pushUserMessage = true,
  } = args

  resetIdleTimer?.()

  const contextWorkflow = context?.id as AskWorkflow | undefined
  const requestWorkflow =
    workflow ??
    (contextWorkflow && contextWorkflow !== 'global' ? contextWorkflow : undefined)
  const runWorkflow: AskWorkflow = requestWorkflow ?? 'global'

  // Add user message
  if (pushUserMessage) {
    addMessage({
      id: uid('msg'),
      ts: Date.now(),
      kind: 'user',
      text: userText,
    })
  }

  // Create agent message placeholder
  const agentId = uid('msg')
  addMessage({
    id: agentId,
    ts: Date.now(),
    kind: 'agent-text',
    text: '',
    streaming: true,
    runTitle: WORKFLOW_LABEL[runWorkflow],
  })
  setStreaming?.(agentId)
  setPhase?.(null)

  const update = (patch: Partial<Message>) => updateMessage(agentId, patch)

  let accumText = ''
  let res: Response

  try {
    res = await api.postStream(
      '/agent/run',
      {
        userText,
        workflow: requestWorkflow,
        sessionId,
      },
      signal,
    )
  } catch (err) {
    update({
      text: `Could not reach the agent service: ${(err as Error).message}.`,
      streaming: false,
    })
    setStreaming?.(null)
    setPhase?.(null)
    return
  }

  try {
    for await (const frame of parseSSE(res.body!)) {
      let payload: Record<string, unknown>
      try {
        payload = JSON.parse(frame.data)
      } catch {
        continue
      }

      switch (frame.event) {
        case 'status': {
          const phase = payload.phase as string | undefined
          if (phase === 'complete') {
            update({
              text: accumText || 'Review complete.',
              streaming: false,
              runTitle: WORKFLOW_LABEL[runWorkflow],
            })
            setStreaming?.(null)
            setPhase?.(null)
          }
          if (phase === 'approval_needed') {
            update({
              text: accumText || 'Prepared for review. Nothing has been sent or changed.',
              streaming: false,
            })
            setStreaming?.(null)
            setPhase?.(null)
          }
          break
        }

        case 'answer': {
          const text = payload.text as string | undefined
          if (text) {
            accumText = text
            update({ text, streaming: false })
            setStreaming?.(null)
          }
          break
        }

        case 'card': {
          const cardKind = payload.card_type as string
          const cardData = payload.data
          // Insert a rich card message after the agent text
          if (cardKind && cardKind !== 'none') {
            addMessage({
              id: uid('msg'),
              ts: Date.now(),
              kind: cardKind as Message['kind'],
              data: cardData ?? undefined,
            } as Message)
          }
          break
        }

        case 'approval_needed': {
          const item = payload.item as Record<string, unknown> | undefined
          const approvalId = (item?.item_id ?? payload.approvalId) as string | undefined
          const kind = (item?.kind ?? payload.approvalKind) as ApprovalItem['kind'] | undefined
          const label = (item?.label ?? payload.approvalLabel) as string | undefined
          const meta = (item?.meta ?? payload.approvalMeta) as string | undefined
          const impact = (item?.impact ?? payload.approvalImpact) as string | undefined
          const threadId = (item?.thread_id ?? payload.threadId) as string | undefined

          if (approvalId) {
            addApproval({
              id: approvalId,
              kind: kind ?? 'outreach-batch',
              label: label ?? 'Action item',
              meta,
              status: 'pending',
              impact,
              threadId: threadId ?? undefined,
            })
          }
          break
        }

        case 'error': {
          setPhase?.(null)
          const msg = payload.message as string | undefined
          update({
            text: msg || 'The workflow could not complete. Please retry.',
            streaming: false,
          })
          setStreaming?.(null)
          break
        }

        case 'navigate': {
          const page = payload.page as string | undefined
          const reason = payload.reason as string | undefined
          if (page) {
            (setPage as ((p: string) => void) | undefined)?.(page)
            setPhase?.('complete', reason || `Navigated to ${page}`)
          }
          break
        }
      }
    }
  } catch (err) {
    setPhase?.(null)
    if ((err as Error).name !== 'AbortError') {
      update({
        text: accumText || `Agent stream interrupted: ${(err as Error).message}.`,
        streaming: false,
      })
    }
    setStreaming?.(null)
  }
}

/**
 * Resume a paused agent graph after human approval/rejection.
 * Posts to /api/agent/resume with the threadId and decision.
 */
export async function resumeDentaAgent(args: {
  threadId: string
  approvalId: string
  decision: 'approved' | 'rejected'
  callbacks: DentaAgentCallbacks
  signal?: AbortSignal
}): Promise<void> {
  const {
    threadId,
    approvalId,
    decision,
    callbacks: {
      addMessage,
      updateMessage,
      setStreaming,
      setPhase,
      resetIdleTimer,
    },
    signal,
  } = args

  resetIdleTimer?.()

  // Create a new agent message for the resumed run
  const agentId = uid('msg')
  addMessage({
    id: agentId,
    ts: Date.now(),
    kind: 'agent-text',
    text: '',
    streaming: true,
    runTitle: decision === 'approved' ? 'Processing approval' : 'Action rejected',
  })
  setStreaming?.(agentId)
  setPhase?.(null)

  const update = (patch: Partial<Message>) => updateMessage(agentId, patch)
  let accumText = ''

  let res: Response
  try {
    res = await api.postStream('/agent/resume', {
      threadId,
      approvalId,
      decision,
    }, signal)
  } catch (err) {
    update({
      text: `Could not resume the workflow: ${(err as Error).message}.`,
      streaming: false,
    })
    setStreaming?.(null)
    setPhase?.(null)
    return
  }

  try {
    for await (const frame of parseSSE(res.body!)) {
      let payload: Record<string, unknown>
      try { payload = JSON.parse(frame.data) } catch { continue }

      switch (frame.event) {
        case 'status': {
          const phase = payload.phase as string | undefined
          if (phase === 'complete') {
            update({
              text: accumText || 'Action completed.',
              streaming: false,
            })
            setStreaming?.(null)
            setPhase?.(null)
          }
          break
        }

        case 'answer': {
          const text = payload.text as string | undefined
          if (text) {
            accumText = text
            update({ text, streaming: false })
            setStreaming?.(null)
          }
          break
        }

        case 'card': {
          const cardKind = payload.card_type as string
          const cardData = payload.data
          if (cardKind && cardKind !== 'none') {
            addMessage({
              id: uid('msg'),
              ts: Date.now(),
              kind: cardKind as Message['kind'],
              data: cardData ?? undefined,
            } as Message)
          }
          break
        }

        case 'error': {
          setPhase?.(null)
          update({
            text: String(payload.message || 'The action could not complete.'),
            streaming: false,
          })
          setStreaming?.(null)
          break
        }
      }
    }
  } catch (err) {
    setPhase?.(null)
    if ((err as Error).name !== 'AbortError') {
      update({
        text: accumText || `Stream interrupted: ${(err as Error).message}.`,
        streaming: false,
      })
    }
    setStreaming?.(null)
  }
}
