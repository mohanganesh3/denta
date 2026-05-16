/**
 * App.tsx — root.
 *
 * Architecture:
 *   ┌─────────────────────────────────────────────┐
 *   │                 TopBar                       │
 *   ├─────┬───────────────────────────────────────┤
 *   │ Side│  Page content (Overview | Claims)     │  ← ChatPanel
 *   │ Nav │                                       │  slides in here
 *   │     │                                       │  from the right
 *   └─────┴───────────────────────────────────────┘
 *
 * Global concerns:
 *   - ⌘K / Ctrl+K toggles the chat panel
 *   - Escape closes the chat panel
 *   - 20s idle on first visit fires the proactive alert only when the
 *     user has not already started an Ask Denta run.
 */

import { useCallback, useEffect, useRef } from 'react'
import { StoreProvider, useStore } from './lib/store'
import { TopBar } from './components/TopBar'
import { SideNav } from './components/SideNav'
import { DashboardOverview } from './components/dashboard/DashboardOverview'
import { ClaimsPage } from './components/dashboard/ClaimsPage'
import { SchedulePage } from './components/workflows/SchedulePage'
import { PhonePage } from './components/workflows/PhonePage'
import { PayrollPage } from './components/workflows/PayrollPage'
import { InventoryPage } from './components/workflows/InventoryPage'
import { ReportsPage } from './components/workflows/ReportsPage'
import { ChatPanel } from './components/ChatPanel'
import { ProactiveToast } from './components/ProactiveToast'
import { uid } from './lib/util'

function PageRouter() {
  const { page } = useStore()
  switch (page) {
    case 'claims':    return <ClaimsPage />
    case 'schedule':  return <SchedulePage />
    case 'phone':     return <PhonePage />
    case 'payroll':   return <PayrollPage />
    case 'inventory': return <InventoryPage />
    case 'reports':   return <ReportsPage />
    default:          return <DashboardOverview />
  }
}

function GlobalShortcuts() {
  const { toggleChat, closeChat, chatOpen } = useStore()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // ⌘K / Ctrl+K toggles chat
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        toggleChat()
      }
      // Escape closes chat (only if open)
      if (e.key === 'Escape' && chatOpen) {
        closeChat()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleChat, closeChat, chatOpen])

  return null
}

function AppInner() {
  const { chatOpen, chatWidth } = useStore()

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[var(--color-canvas)]">
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <SideNav />
        <main
          className="flex-1 overflow-y-auto transition-[padding] duration-300"
          role="main"
          style={{ paddingRight: chatOpen ? `${chatWidth}px` : 0 }}
        >
          <PageRouter />
        </main>
      </div>
      <ChatPanel />
      <ProactiveToast />
      <GlobalShortcuts />
    </div>
  )
}

/**
 * When the idle timer fires, avoid interrupting an active chat. If the
 * panel is closed, keep the alert available as a toast plus a chat item.
 */
function ProactiveWire({
  fireRef,
}: {
  fireRef: React.MutableRefObject<() => void>
}) {
  const {
    addMessage,
    markProactiveFired,
    proactiveAlertFired,
    chatOpen,
    streamingMessageId,
    messages,
    setToastVisible,
  } = useStore()

  fireRef.current = () => {
    if (proactiveAlertFired) return
    const conversationStarted = messages.some(m => m.kind === 'user' || m.kind === 'agent-text')
    if (chatOpen && (streamingMessageId || conversationStarted)) return
    markProactiveFired()
    addMessage({
      id: uid('msg'),
      ts: Date.now(),
      kind: 'proactive-alert',
    })
    if (!chatOpen) {
      setToastVisible(true)
    }
  }
  return null
}

export default function App() {
  const fireRef = useRef<() => void>(() => {})
  const onIdleExpire = useCallback(() => fireRef.current(), [])

  return (
    <StoreProvider onIdleExpire={onIdleExpire}>
      <ProactiveWire fireRef={fireRef} />
      <AppInner />
    </StoreProvider>
  )
}
