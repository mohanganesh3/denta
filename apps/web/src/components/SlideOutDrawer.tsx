/**
 * SlideOutDrawer.tsx — right-side slide-out drawer for the Ask Denta experience.
 *
 * Slides in from the right edge when activated. Fixed width (600px), full height.
 * Contains the compact Ask Denta response, approval cards, and follow-up input.
 * No resize handle - simpler, cleaner interaction model.
 *
 * Replaces the old ChatPanel with a more modern slide-out pattern that doesn't
 * reserve layout space when closed.
 */

import { useEffect, useRef, useState, useCallback } from 'react'
import { CheckCircle2, Loader2, ShieldCheck, X, ChevronRight } from 'lucide-react'

import { useStore } from '@/lib/store'
import { api } from '@/lib/api/client'
import type { ApprovalStatus, ApprovalItem } from '@/lib/types'
import { cx, uid } from '@/lib/util'
import { DentaMark } from './DentaMark'
import { MorningBriefing } from './messages/MorningBriefing'
import { ARBreakdown } from './messages/ARBreakdown'
import { ClaimActions } from './messages/ClaimActions'
import { ProviderScorecards } from './messages/ProviderScorecards'
import { ScheduleMatch } from './messages/ScheduleMatch'
import { ProactiveAlert } from './messages/ProactiveAlert'
import { ClaimsReview } from './messages/ClaimsReview'
import { ClaimsPosted } from './messages/ClaimsPosted'
import { ProductionBreakdown } from './messages/ProductionBreakdown'
import { CollectionsBreakdown } from './messages/CollectionsBreakdown'
import { NewPatientsBreakdown } from './messages/NewPatientsBreakdown'
import { MoneyballBreakdown } from './messages/MoneyballBreakdown'
import { HygieneRecallBreakdown } from './messages/HygieneRecallBreakdown'
import { PhoneBreakdown } from './messages/PhoneBreakdown'
import { PayrollBreakdown } from './messages/PayrollBreakdown'
import { InventoryBreakdown } from './messages/InventoryBreakdown'
import { ReportsBreakdown } from './messages/ReportsBreakdown'
import { AgentText } from './messages/AgentText'
import { UserBubble } from './messages/Bubble'
import { SuggestedPrompts } from './SuggestedPrompts'
import { ChatInput } from './ChatInput'

// Approval card component
function ApprovalCard({
  item,
  onApprove,
  onReject,
  isApproving
}: {
  item: ApprovalItem
  onApprove: (item: ApprovalItem) => void
  onReject: (item: ApprovalItem) => void
  isApproving: boolean
}) {
  const actionLabel = {
    claim: 'Review docs',
    'claim-review': 'Review claim',
    'outreach-batch': 'Release',
    'payroll-run': 'Approve payroll',
    'purchase-order': 'Approve PO',
    'report-package': 'Send report',
    'schedule-change': 'Confirm schedule',
    'inventory-update': 'Update inventory',
  }[item.kind] || 'Send'

  const terminalLabel =
    item.status === 'approved-blocked'
      ? 'Holding'
      : item.status === 'approved-cleared'
        ? 'Sent ✓'
        : item.status === 'rejected'
          ? 'Skipped'
          : null

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 mb-3 shadow-sm">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-amber-500" />
          <span className="font-medium text-gray-900">{item.label}</span>
        </div>
        {item.impact && (
          <span className="text-xs text-gray-500">{item.impact}</span>
        )}
      </div>

      {item.meta && (
        <p className="text-sm text-gray-600 mb-3">{item.meta}</p>
      )}

      {item.status === 'pending' ? (
        <div className="flex gap-2">
          <button
            onClick={() => onApprove(item)}
            disabled={isApproving}
            aria-label={item.kind === 'claim' ? 'Review claim documents' : actionLabel}
            className={cx(
              "flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
              isApproving
                ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                : "bg-blue-600 text-white hover:bg-blue-700"
            )}
          >
            {isApproving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            {isApproving ? 'Working' : actionLabel}
          </button>
          <button
            onClick={() => onReject(item)}
            className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
          >
            Dismiss
          </button>
        </div>
      ) : (
        <div className={cx(
          "rounded-lg px-3 py-2 text-sm font-medium",
          item.status === 'approved-blocked'
            ? "bg-amber-50 text-amber-800 border border-amber-200"
            : "bg-emerald-50 text-emerald-800 border border-emerald-200"
        )}>
          {terminalLabel}
          {item.status === 'approved-blocked' && item.blockedReason && (
            <span className="block mt-1 text-xs font-normal">
              Missing context: {item.blockedReason}. Nothing was submitted.
            </span>
          )}
          {item.status === 'approved-cleared' && (
            <span className="block mt-1 text-xs font-normal">
              Cleared in the demo review queue. No real external system was changed.
            </span>
          )}
        </div>
      )}
    </div>
  )
}

// Card renderer component
function CardRenderer({ message }: { message: any }) {
  switch (message.kind) {
    case 'morning-briefing':
      return <MorningBriefing data={message.data} />
    case 'ar-breakdown':
      return <ARBreakdown data={message.data} />
    case 'claim-actions':
      return <ClaimActions data={message.data} />
    case 'provider-scorecards':
      return <ProviderScorecards data={message.data} />
    case 'schedule-match':
      return <ScheduleMatch data={message.data} />
    case 'proactive-alert':
      return <ProactiveAlert data={message.data} />
    case 'claims-review':
      return <ClaimsReview data={message.data} />
    case 'claims-posted':
      return <ClaimsPosted data={message.data} />
    case 'production-breakdown':
      return <ProductionBreakdown data={message.data} />
    case 'collections-breakdown':
      return <CollectionsBreakdown data={message.data} />
    case 'new-patients-breakdown':
      return <NewPatientsBreakdown data={message.data} />
    case 'moneyball-breakdown':
      return <MoneyballBreakdown data={message.data} />
    case 'hygiene-recall-breakdown':
      return <HygieneRecallBreakdown data={message.data} />
    case 'phone-breakdown':
      return <PhoneBreakdown data={message.data} />
    case 'payroll-breakdown':
      return <PayrollBreakdown data={message.data} />
    case 'inventory-breakdown':
      return <InventoryBreakdown data={message.data} />
    case 'reports-breakdown':
      return <ReportsBreakdown data={message.data} />
    case 'agent-text':
      return <AgentText message={message} />
    default:
      return null
  }
}

export function SlideOutDrawer() {
  const {
    messages,
    drawerOpen,
    closeDrawer,
    approvals,
    addMessage,
    updateApproval,
  } = useStore()

  const scrollRef = useRef<HTMLDivElement>(null)
  const queueRef = useRef<HTMLDivElement>(null)
  const [approvingIds, setApprovingIds] = useState<Set<string>>(() => new Set())

  // Auto-scroll on new messages or streaming text updates
  useEffect(() => {
    if (!scrollRef.current || !drawerOpen) return
    scrollRef.current.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    })
  }, [
    messages.length,
    drawerOpen,
    messages[messages.length - 1]?.kind === 'agent-text'
      ? (messages[messages.length - 1] as { text?: string }).text
      : null,
  ])

  const pendingCount = approvals.filter(a => a.status === 'pending').length
  const scrollToQueue = useCallback(() => {
    queueRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const onApproveItem = useCallback(
    async (item: ApprovalItem) => {
      setApprovingIds(prev => new Set(prev).add(item.id))
      try {
        const res = await api.post<{ approval: { status: ApprovalStatus; blockedReason?: string } }>(
          `/approvals/${encodeURIComponent(item.id)}/approve`
        )
        updateApproval(item.id, res.approval.status, res.approval.blockedReason)
      } catch (err) {
        addMessage({
          id: uid('msg'),
          ts: Date.now(),
          kind: 'agent-text',
          text: `Release failed: ${(err as Error).message}. Nothing was sent or changed.`,
          sources: ['Dentrix', 'QuickBooks', 'Gusto'],
        })
      } finally {
        setApprovingIds(prev => {
          const next = new Set(prev)
          next.delete(item.id)
          return next
        })
      }
    },
    [addMessage, updateApproval]
  )

  const onRejectItem = useCallback(
    async (item: ApprovalItem) => {
      try {
        const res = await api.post<{ approval: { status: ApprovalStatus } }>(
          `/approvals/${encodeURIComponent(item.id)}/reject`
        )
        updateApproval(item.id, res.approval.status)
      } catch (err) {
        addMessage({
          id: uid('msg'),
          ts: Date.now(),
          kind: 'agent-text',
          text: `Dismiss failed: ${(err as Error).message}.`,
          sources: ['Dentrix', 'QuickBooks', 'Gusto'],
        })
      }
    },
    [addMessage, updateApproval]
  )

  if (!drawerOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/20 backdrop-blur-sm"
        onClick={closeDrawer}
      />

      {/* Drawer */}
      <div className="relative w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <DentaMark className="w-6 h-6" />
            <span className="font-semibold text-gray-900">Ask Denta</span>
          </div>
          <button
            onClick={closeDrawer}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Messages Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
          <>
            {messages.map((message) => (
              <div key={message.id} className="mb-4">
                {message.kind === 'user' ? (
                  <UserBubble>{(message as { text: string }).text}</UserBubble>
                ) : (
                  <CardRenderer message={message} />
                )}
              </div>
            ))}

              {/* Approval Queue */}
              {approvals.length > 0 && (
                <div ref={queueRef} className="mt-6 pt-4 border-t border-gray-200">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-medium text-gray-900">
                      Review & release ({pendingCount} pending)
                    </h3>
                    {pendingCount > 0 && (
                      <button
                        onClick={scrollToQueue}
                        className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                      >
                        <span>View all</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {approvals
                    .map(item => (
                      <ApprovalCard
                        key={item.id}
                        item={item}
                        onApprove={onApproveItem}
                        onReject={onRejectItem}
                        isApproving={approvingIds.has(item.id)}
                      />
                    ))}
                </div>
              )}
          </>
        </div>

        {/* Input Area */}
        <div className="border-t border-gray-200 p-4">
          {messages.length === 0 ? (
            <SuggestedPrompts />
          ) : (
            <ChatInput />
          )}
        </div>
      </div>
    </div>
  )
}
