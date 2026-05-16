/**
 * ProactiveToast.tsx — top-right toast that appears when a proactive alert
 * fires while the chat panel is closed. Clicking opens the chat.
 */

import { Bell, X } from 'lucide-react'
import { useStore } from '@/lib/store'
import { cx } from '@/lib/util'

export function ProactiveToast() {
  const { toastVisible, setToastVisible, openChat, chatOpen, setChatContext } = useStore()

  // Hide if chat is open (user can see the alert in the panel directly)
  const show = toastVisible && !chatOpen

  const onOpen = () => {
    setChatContext({
      id: 'schedule',
      title: 'Schedule recovery',
      subtitle: 'Open chair time, accepted treatment plans, outreach drafts, and approval gates.',
      sources: ['Dentrix'],
    })
    openChat()
    setToastVisible(false)
  }

  return (
    <div
      className={cx(
        'fixed top-16 right-5 z-40 max-w-[360px] transition-all duration-300',
        show
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 -translate-y-2 pointer-events-none'
      )}
      role="status"
      aria-live="polite"
    >
      <div
        className="bg-[var(--color-surface)] rounded-[10px] border border-[var(--color-hairline)] p-3 flex items-start gap-2.5"
        style={{ boxShadow: 'var(--shadow-md)' }}
      >
        <div className="w-6 h-6 rounded-[5px] bg-[var(--color-warning-wash)] text-[var(--color-warning)] flex items-center justify-center flex-shrink-0">
          <Bell className="w-3.5 h-3.5" strokeWidth={2} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] uppercase tracking-[0.06em] font-medium text-[var(--color-warning)]">
            Dentrix event · just now
          </p>
          <p className="text-[12.5px] text-[var(--color-ink)] leading-snug mt-0.5">
            Cancellation tomorrow 2:30 PM · Dr. Chen · 3 unscheduled plans match
          </p>
          <button
            onClick={onOpen}
            className="mt-2 text-[11.5px] text-[var(--color-ink)] font-medium underline decoration-[var(--color-hairline-strong)] underline-offset-2 hover:decoration-[var(--color-ink)]"
          >
            Open in Ask Denta →
          </button>
        </div>
        <button
          onClick={() => setToastVisible(false)}
          className="w-5 h-5 flex items-center justify-center text-[var(--color-ink-tertiary)] hover:text-[var(--color-ink)] flex-shrink-0"
          aria-label="Dismiss"
        >
          <X className="w-3 h-3" strokeWidth={2} />
        </button>
      </div>
    </div>
  )
}
