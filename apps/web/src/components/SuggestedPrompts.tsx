/**
 * SuggestedPrompts.tsx — starter questions for the chat panel.
 *
 * Shows all four prompts at once. Each invokes the same Ask Denta agent
 * runner used by typed chat and workflow buttons. Once a prompt has been
 * used, it stays in place but greys out — so the demo never feels like a
 * scripted rail.
 */

import { useRef, useState } from 'react'
import { useStore } from '@/lib/store'
import { runDentaAgent } from '@/lib/dentaAgent'
import { makeAskContext } from '@/lib/useAskDenta'
import type { AskWorkflow, TurnId } from '@/lib/types'
import { cx } from '@/lib/util'

const WORKFLOW_FOR_TURN: Record<TurnId, AskWorkflow> = {
  'turn-1': 'ar-aging',
  'turn-2': 'claims',
  'turn-3': 'providers',
  'turn-4': 'schedule',
}

export function SuggestedPrompts() {
  const {
    prompts,
    messages,
    addMessage,
    updateMessage,
    completeSuggestedTurn,
    addApproval,
    setStreaming,
    setPhase,
    setThreadId,
    setPage,
    setChatContext,
    resetIdleTimer,
    sessionId,
  } = useStore()

  const [running, setRunning] = useState<TurnId | null>(null)
  const messagesRef = useRef(messages)
  messagesRef.current = messages

  const runTurn = async (turnId: TurnId, userText: string) => {
    if (running) return
    setRunning(turnId)
    const workflow = WORKFLOW_FOR_TURN[turnId]
    const context = makeAskContext({ workflow })
    setChatContext(context)

    try {
      await runDentaAgent({
        userText,
        history: messagesRef.current,
        workflow,
        context,
        sessionId: sessionId ?? undefined,
        callbacks: { addMessage, updateMessage, addApproval, setStreaming, setPhase, setThreadId, setPage: setPage as (p: string) => void, resetIdleTimer },
      })
      completeSuggestedTurn(turnId)
    } finally {
      setRunning(null)
    }
  }

  // All four turns are visible from the start. Used ones grey out instead
  // of disappearing.
  if (prompts.every(p => !p.available && p.id !== running)) return null

  return (
    <div className="flex items-center gap-1.5 mb-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
      <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--color-ink-tertiary)] font-medium mr-1 flex-shrink-0">
        Quick asks
      </span>
      {prompts.map(p => {
        const used = !p.available
        const isRunning = running === p.id
        return (
          <button
            key={p.id}
            onClick={() => runTurn(p.id, p.userText)}
            disabled={running !== null || used}
            aria-label={used ? `Already asked: ${p.label}` : p.label}
            aria-pressed={used}
            className={cx(
              'px-2.5 h-6 rounded-full border text-[11px] transition-colors whitespace-nowrap flex-shrink-0',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ink)] focus-visible:ring-offset-1',
              used
                ? 'bg-[var(--color-canvas)] border-[var(--color-hairline)] text-[var(--color-ink-tertiary)] line-through decoration-[var(--color-hairline-strong)]'
                : 'bg-[var(--color-surface)] border-[var(--color-hairline)] text-[var(--color-ink)] hover:border-[var(--color-ink)]',
              running !== null && !isRunning && 'opacity-50 cursor-not-allowed',
              isRunning && 'border-[var(--color-ink)] cursor-wait'
            )}
          >
            {p.label}
          </button>
        )
      })}
    </div>
  )
}
