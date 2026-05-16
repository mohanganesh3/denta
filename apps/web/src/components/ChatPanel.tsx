/**
 * ChatPanel.tsx — right-side resizable panel for the Ask Denta experience.
 *
 * Width is controlled by the user: drag the left edge of the panel to
 * resize. Width persists across sessions via localStorage. Min 380 px,
 * max 75% of the viewport.
 *
 * Tables and other wide rich content inside the panel get a horizontal
 * scroll affordance instead of being clipped. The cards themselves
 * never overflow the panel — internal tables get their own scroll
 * container.
 *
 * No "capabilities" footer here anymore. The capabilities live in the
 * about-the-agent docs, not in every chat session.
 */

import { useEffect, useRef, useState, useCallback } from 'react'
import { AlertTriangle, ArrowDown, CheckCircle2, ShieldCheck, X } from 'lucide-react'
import { useStore, CHAT_WIDTH_LIMITS } from '@/lib/store'
import { api } from '@/lib/api/client'
import type { ApprovalStatus } from '@/lib/types'
import { cx } from '@/lib/util'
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
import { SourceBadge } from './primitives'

export function ChatPanel() {
  const {
    messages,
    chatOpen,
    closeChat,
    approvals,
    updateApproval,
    chatWidth,
    setChatWidth,
    chatContext,
  } = useStore()
  const scrollRef = useRef<HTMLDivElement>(null)
  const queueRef = useRef<HTMLDivElement>(null)

  // Auto-scroll on new messages or streaming text updates
  useEffect(() => {
    if (!scrollRef.current || !chatOpen) return
    scrollRef.current.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    })
  }, [
    messages.length,
    chatOpen,
    messages[messages.length - 1]?.kind === 'agent-text'
      ? (messages[messages.length - 1] as { text?: string }).text
      : null,
  ])

  // ── Drag-to-resize ───────────────────────────────────────
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<{ startX: number; startW: number } | null>(null)

  const onMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault()
      setDragging(true)
      dragRef.current = { startX: e.clientX, startW: chatWidth }
    },
    [chatWidth]
  )

  useEffect(() => {
    if (!dragging) return
    const onMove = (e: MouseEvent) => {
      const r = dragRef.current
      if (!r) return
      const delta = r.startX - e.clientX // dragging left = wider
      setChatWidth(r.startW + delta)
    }
    const onUp = () => {
      setDragging(false)
      dragRef.current = null
    }
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [dragging, setChatWidth])

  // Re-clamp width on viewport resize so the panel stays inside the screen
  useEffect(() => {
    const onResize = () => {
      const max = Math.floor(window.innerWidth * CHAT_WIDTH_LIMITS.maxRatio)
      if (chatWidth > max) setChatWidth(max)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [chatWidth, setChatWidth])

  // Double-click handle resets to default
  const onResetWidth = useCallback(() => {
    setChatWidth(CHAT_WIDTH_LIMITS.default)
  }, [setChatWidth])

  const pendingCount = approvals.filter(a => a.status === 'pending').length
  const approvalCount = approvals.length
  const scrollToQueue = useCallback(() => {
    queueRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])
  const onApproveItem = useCallback(
    async (id: string) => {
      try {
        const res = await api.post<{ approval: { status: ApprovalStatus; blockedReason?: string } }>(
          `/approvals/${encodeURIComponent(id)}/approve`
        )
        updateApproval(id, res.approval.status, res.approval.blockedReason)
      } catch {
        // Surface approval blocked state if the network is gone — but don't
        // pretend the work succeeded.
      }
    },
    [updateApproval]
  )

  const actionLabelFor = (kind: (typeof approvals)[number]['kind']) => {
    if (kind === 'claim') return 'Approve'
    if (kind === 'outreach-batch') return 'Release'
    if (kind === 'payroll-run') return 'Approve'
    if (kind === 'purchase-order') return 'Approve'
    return 'Send'
  }

  const actionNounFor = (kind: (typeof approvals)[number]['kind']) => {
    if (kind === 'claim') return 'insurance claim appeal'
    if (kind === 'outreach-batch') return 'patient message batch'
    if (kind === 'payroll-run') return 'payroll run'
    if (kind === 'purchase-order') return 'supply order'
    return 'CPA report package'
  }

  return (
    <>
      {/* Backdrop (subtle, dismissible) */}
      <div
        className={cx(
          'fixed inset-0 z-40 bg-[var(--color-ink)] transition-opacity pointer-events-none',
          chatOpen ? 'opacity-[0.06]' : 'opacity-0'
        )}
        aria-hidden="true"
      />

      <aside
        className={cx(
          'fixed top-0 right-0 h-full bg-[var(--color-canvas)] hairline-l z-50 flex flex-col',
          'transition-transform duration-300',
          chatOpen ? 'translate-x-0' : 'translate-x-full'
        )}
        style={{
          width: `${chatWidth}px`,
          maxWidth: '92vw',
          boxShadow: chatOpen
            ? '0 0 0 1px var(--color-hairline-strong), -8px 0 32px rgba(14,17,22,0.08)'
            : 'none',
          transition: dragging
            ? 'none'
            : 'transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
        aria-label="Ask Denta"
        aria-hidden={!chatOpen}
      >
        {/* Resize handle — sits on the left edge of the panel */}
        <div
          role="separator"
          aria-label="Resize Ask Denta panel"
          aria-orientation="vertical"
          aria-valuemin={CHAT_WIDTH_LIMITS.min}
          aria-valuenow={chatWidth}
          tabIndex={0}
          onMouseDown={onMouseDown}
          onDoubleClick={onResetWidth}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault()
              setChatWidth(chatWidth + 24)
            } else if (e.key === 'ArrowRight') {
              e.preventDefault()
              setChatWidth(chatWidth - 24)
            }
          }}
          className={cx(
            'absolute top-0 bottom-0 left-0 w-[6px] -translate-x-[3px] z-10 cursor-col-resize group',
            'flex items-center justify-center'
          )}
          style={{ touchAction: 'none' }}
        >
          <span
            className={cx(
              'block w-[2px] h-12 rounded-full transition-colors',
              dragging
                ? 'bg-[var(--color-ink)]'
                : 'bg-[var(--color-hairline-strong)] group-hover:bg-[var(--color-ink)]'
            )}
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 min-h-[68px] py-2 hairline-b flex-shrink-0 bg-[var(--color-surface)]">
          <div className="flex items-start gap-2 min-w-0">
            <DentaMark variant="agent" size={14} className="text-[var(--color-ink)]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[13px] font-semibold text-[var(--color-ink)] truncate">
                  {chatContext.title}
                </span>
                {pendingCount > 0 && (
                  <span className="text-[10.5px] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-warning-wash)] text-[var(--color-warning)] font-medium tabular flex-shrink-0">
                    {pendingCount} pending
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--color-ink-tertiary)] leading-snug truncate mt-0.5">
                {chatContext.subtitle}
              </p>
              <div className="flex items-center gap-1 mt-1 flex-wrap">
                {chatContext.sources.map(source => (
                  <SourceBadge key={source} source={source} />
                ))}
              </div>
            </div>
          </div>
          <button
            onClick={closeChat}
            className="w-7 h-7 rounded-[5px] flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
            aria-label="Close Ask Denta"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>

        {approvalCount > 0 && (
          <button
            onClick={scrollToQueue}
            className="mx-4 mt-3 mb-0 rounded-[8px] border border-[color:rgb(182_118_29_/_0.24)] bg-[var(--color-warning-wash)] px-3 py-2 text-left flex items-center gap-2 hover:border-[color:rgb(182_118_29_/_0.5)] transition-colors flex-shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-warning)] flex-shrink-0" strokeWidth={2.2} />
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-semibold text-[var(--color-ink)]">
                {pendingCount > 0
                  ? `${pendingCount} action${pendingCount === 1 ? '' : 's'} waiting for human approval`
                  : `${approvalCount} reviewed action${approvalCount === 1 ? '' : 's'} in the queue`}
              </span>
              <span className="block text-[11px] text-[var(--color-ink-muted)] leading-snug">
                Nothing has been sent, submitted, ordered, paid, or emailed yet.
              </span>
            </span>
            <ArrowDown className="w-3.5 h-3.5 text-[var(--color-ink-muted)] flex-shrink-0" strokeWidth={2.2} />
          </button>
        )}

        {/* Message timeline */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="px-4 py-4 space-y-4">
            {messages.map(m => {
              switch (m.kind) {
                case 'user':
                  return <UserBubble key={m.id}>{m.text}</UserBubble>
                case 'agent-text':
                  return <AgentText key={m.id} message={m} />
                case 'morning-briefing':
                  return <MorningBriefing key={m.id} />
                case 'ar-breakdown':
                  return <ARBreakdown key={m.id} />
                case 'claim-actions':
                  return <ClaimActions key={m.id} />
                case 'provider-scorecards':
                  return <ProviderScorecards key={m.id} />
                case 'schedule-match':
                  return <ScheduleMatch key={m.id} />
                case 'proactive-alert':
                  return <ProactiveAlert key={m.id} />
                case 'claims-review':
                  return <ClaimsReview key={m.id} />
                case 'claims-posted':
                  return <ClaimsPosted key={m.id} />
                case 'production-breakdown':
                  return <ProductionBreakdown key={m.id} />
                case 'collections-breakdown':
                  return <CollectionsBreakdown key={m.id} />
                case 'new-patients-breakdown':
                  return <NewPatientsBreakdown key={m.id} />
                case 'moneyball-breakdown':
                  return <MoneyballBreakdown key={m.id} />
                case 'hygiene-recall-breakdown':
                  return <HygieneRecallBreakdown key={m.id} />
                case 'phone-breakdown':
                  return <PhoneBreakdown key={m.id} />
                case 'payroll-breakdown':
                  return <PayrollBreakdown key={m.id} />
                case 'inventory-breakdown':
                  return <InventoryBreakdown key={m.id} />
                case 'reports-breakdown':
                  return <ReportsBreakdown key={m.id} />
                default:
                  return null
              }
            })}
          </div>

          {/* Approval queue — shown below the conversation when items exist */}
          {approvals.length > 0 && (
            <div ref={queueRef} className="px-4 pb-4 hairline-t mt-4 pt-4 bg-[var(--color-surface)]">
              <div className="mb-3 rounded-[8px] border border-[color:rgb(182_118_29_/_0.22)] bg-[var(--color-warning-wash)] p-3">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-warning)] mt-0.5 flex-shrink-0" strokeWidth={2.2} />
                  <div>
                    <h3 className="text-[11px] uppercase tracking-[0.08em] text-[var(--color-warning)] font-semibold">
                      Human approval queue
                    </h3>
                    <p className="text-[12px] text-[var(--color-ink)] leading-snug mt-1">
                      Ask Denta prepared these actions, but nothing has been sent, submitted,
                      ordered, paid, or emailed yet. Review each item, then approve it only
                      when the required documents and context are correct.
                    </p>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-[var(--color-hairline)]">
                {approvals.map(a => (
                  <div key={a.id} className="py-2.5 text-[12px]">
                    <div className="flex items-start gap-2">
                      <span
                        className={cx(
                          'inline-flex w-5 h-5 rounded-full mt-[1px] flex-shrink-0 items-center justify-center',
                          a.status === 'approved-cleared'
                            ? 'bg-[var(--color-positive-wash)] text-[var(--color-positive)]'
                            : 'bg-[var(--color-warning-wash)] text-[var(--color-warning)]'
                        )}
                      >
                        {a.status === 'approved-cleared' ? (
                          <CheckCircle2 className="w-3 h-3" strokeWidth={2.4} />
                        ) : (
                          <AlertTriangle className="w-3 h-3" strokeWidth={2.4} />
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-[0.07em] text-[var(--color-ink-tertiary)] font-medium mb-0.5">
                              Prepared {actionNounFor(a.kind)}
                            </p>
                            <p className="text-[var(--color-ink)] leading-snug">{a.label}</p>
                            {a.meta && (
                              <p className="text-[11px] text-[var(--color-ink-tertiary)] tabular mt-0.5">
                                {a.meta}
                              </p>
                            )}
                          </div>
                          {a.status === 'pending' ? (
                            <button
                              onClick={() => onApproveItem(a.id)}
                              className="h-6 px-2 rounded-[5px] bg-[var(--color-ink)] text-white text-[11px] font-medium hover:bg-black flex-shrink-0"
                            >
                              {actionLabelFor(a.kind)}
                            </button>
                          ) : (
                            <span className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] font-medium flex-shrink-0">
                              {a.status === 'approved-cleared' ? 'Approved' : 'Holding'}
                            </span>
                          )}
                        </div>
                        {a.status === 'approved-blocked' && a.blockedReason && (
                          <p className="text-[11px] text-[var(--color-warning)] mt-1">
                            You approved review, but Denta is still holding it because {a.blockedReason}.
                          </p>
                        )}
                        {a.status === 'approved-cleared' && (
                          <p className="text-[11px] text-[var(--color-positive)] mt-1">
                            Cleared by human review. In production, this is the point where the connected system would release the action.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div className="px-4 pt-3 pb-3 hairline-t bg-[var(--color-canvas)] flex-shrink-0">
          <SuggestedPrompts />
          <ChatInput />
        </div>
      </aside>
    </>
  )
}
