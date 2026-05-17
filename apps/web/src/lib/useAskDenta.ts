/**
 * useAskDenta — convenience hook for components that want to ask
 * Denta a question directly (e.g. dashboard "Ask" buttons).
 *
 * Opens the chat panel, sets a busy flag, and runs the shared agent
 * execution layer. Dashboard buttons and workflow buttons must not
 * bypass the agent with fixed answers.
 */

import { useCallback, useRef, useState } from 'react'
import { useStore } from './store'
import { runDentaAgent } from './dentaAgent'
import type { AskWorkflow, ChatContext, SourceName } from './types'

interface AskOptions {
  workflow?: AskWorkflow
  title?: string
  subtitle?: string
  sources?: SourceName[]
}

const CONTEXT_BY_WORKFLOW: Record<AskWorkflow, ChatContext> = {
  global: {
    id: 'global',
    title: 'Practice command center',
    subtitle: 'Ask about KPIs, claims, schedule, providers, payroll, inventory, or close.',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
  production: {
    id: 'production',
    title: 'Production review',
    subtitle: 'Goal pace, open chair time, and recoverable treatment plans.',
    sources: ['Dentrix', 'QuickBooks'],
  },
  collections: {
    id: 'collections',
    title: 'Collections review',
    subtitle: 'Collection rate, AR pressure, carrier exceptions, and cash risk.',
    sources: ['QuickBooks', 'Dentrix'],
  },
  'new-patients': {
    id: 'new-patients',
    title: 'New patient flow',
    subtitle: 'Lead volume, conversion, source mix, and first-visit production.',
    sources: ['Dentrix'],
  },
  moneyball: {
    id: 'moneyball',
    title: 'Moneyball metrics',
    subtitle: 'The four operating metrics most tied to practice profitability.',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
  'ar-aging': {
    id: 'ar-aging',
    title: 'AR aging review',
    subtitle: 'Carrier patterns, 90+ risk, and claim-level next actions.',
    sources: ['QuickBooks', 'Dentrix'],
  },
  claims: {
    id: 'claims',
    title: 'Claims exception workflow',
    subtitle: 'Flagged D2740 claims, missing documentation, appeal drafts, and release gates.',
    sources: ['Dentrix', 'QuickBooks'],
  },
  'claims-review': {
    id: 'claims-review',
    title: 'Claims review queue',
    subtitle: 'PPO adjustments, patient responsibility, downcodes, and missing documentation.',
    sources: ['Dentrix', 'QuickBooks'],
  },
  'claims-posted': {
    id: 'claims-posted',
    title: 'Auto-posted claims',
    subtitle: 'Clean claims that posted straight through to Dentrix and QuickBooks.',
    sources: ['Dentrix', 'QuickBooks'],
  },
  providers: {
    id: 'providers',
    title: 'Provider scorecards',
    subtitle: 'Net production per exam, schedule utilization, payroll ratio, and peer benchmarks.',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
  'hygiene-recall': {
    id: 'hygiene-recall',
    title: 'Hygiene recall recovery',
    subtitle: 'Reappointment gap, provider pattern, and patient outreach queue.',
    sources: ['Dentrix', 'QuickBooks'],
  },
  schedule: {
    id: 'schedule',
    title: 'Schedule recovery',
    subtitle: 'Open chair time, accepted treatment plans, outreach drafts, and approval gates.',
    sources: ['Dentrix'],
  },
  phone: {
    id: 'phone',
    title: 'Phone workflow',
    subtitle: 'Recall calls, inbound booking, escalations, transcripts, and write-back rules.',
    sources: ['Dentrix', 'QuickBooks'],
  },
  payroll: {
    id: 'payroll',
    title: 'Payroll run',
    subtitle: 'Cross-source provider pay, contract math, anomalies, and approval staging.',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
  inventory: {
    id: 'inventory',
    title: 'Inventory control',
    subtitle: 'Schedule-driven consumption, below-par SKUs, purchase approvals, and expiry rotation.',
    sources: ['Dentrix', 'QuickBooks'],
  },
  reports: {
    id: 'reports',
    title: 'Monthly close',
    subtitle: 'Dental P&L, AR split, write-offs, payroll summary, and CPA package approval.',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
}

export function makeAskContext(options?: AskOptions): ChatContext {
  const base = CONTEXT_BY_WORKFLOW[options?.workflow ?? 'global']
  return {
    ...base,
    title: options?.title ?? base.title,
    subtitle: options?.subtitle ?? base.subtitle,
    sources: options?.sources ?? base.sources,
  }
}

export function useAskDenta() {
  const { messages, addMessage, updateMessage, resetIdleTimer, openChat, setChatContext, addApproval, setStreaming, setPage, setPhase, setThreadId, sessionId } = useStore()
  const [busy, setBusy] = useState(false)
  const messagesRef = useRef(messages)
  messagesRef.current = messages

  const ask = useCallback(
    async (question: string, options?: AskOptions) => {
      if (busy) return
      const context = makeAskContext(options)
      setChatContext(context)
      openChat()

      setBusy(true)
      try {
        await runDentaAgent({
          userText: question,
          history: messagesRef.current,
          workflow: options?.workflow,
          context,
          sessionId: sessionId ?? undefined,
          callbacks: { addMessage, updateMessage, addApproval, setStreaming, setPage: setPage as (p: string) => void, setPhase, setThreadId, resetIdleTimer },
        })
      } finally {
        setBusy(false)
      }
    },
    [busy, setChatContext, openChat, resetIdleTimer, addMessage, updateMessage, addApproval, setStreaming, setPage, setPhase, setThreadId, sessionId]
  )

  return { ask, busy }
}
