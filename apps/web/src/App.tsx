/**
 * App.tsx — root.
 *
 * Architecture:
 *   ┌─────────────────────────────────────────────┐
 *   │                 TopBar                       │
 *   ├─────┬───────────────────────────────────────┤
 *   │ Side│  Page content (Overview | Claims)     │  ← SlideOutDrawer
 *   │ Nav │                                       │  overlays here
 *   │     │                                       │  from the right
 *   └─────┴───────────────────────────────────────┘
 *
 * Global concerns:
 *   - ⌘K / Ctrl+K toggles the drawer
 *   - Escape closes the drawer
 *   - 20s idle on first visit fires the proactive alert only when the
 *     user has not already started an Ask Denta run.
 */

import { useCallback, useEffect, useRef } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
import { SlideOutDrawer } from './components/SlideOutDrawer'
import { VoiceOverlay } from './components/VoiceOverlay'
import { AmbientNotificationDock } from './components/AmbientNotificationDock'
import { ProactiveToast } from './components/ProactiveToast'
import { ErrorBoundary } from './components/primitives'
import { uid } from './lib/util'

function PageRouter() {
  const { page } = useStore()
  const content = (() => {
    switch (page) {
      case 'claims':    return <ClaimsPage />
      case 'schedule':  return <SchedulePage />
      case 'phone':     return <PhonePage />
      case 'payroll':   return <PayrollPage />
      case 'inventory': return <InventoryPage />
      case 'reports':   return <ReportsPage />
      default:          return <DashboardOverview />
    }
  })()
  return <ErrorBoundary>{content}</ErrorBoundary>
}

function GlobalShortcuts() {
  const { toggleDrawer, closeDrawer, drawerOpen } = useStore()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // ⌘K / Ctrl+K toggles drawer
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        toggleDrawer()
      }
      // Escape closes drawer (only if open)
      if (e.key === 'Escape' && drawerOpen) {
        closeDrawer()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleDrawer, closeDrawer, drawerOpen])

  return null
}

import { AuditDrawer } from './components/AuditDrawer'
import { StatusBar } from './components/StatusBar'

function AppInner() {
  const { voiceState, voiceError, notifications, setVoiceState, dismissNotification } = useStore()

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[var(--color-canvas)]">
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <SideNav />
        <main
          className="flex-1 overflow-y-auto"
          role="main"
        >
          <PageRouter />
        </main>
      </div>
      <SlideOutDrawer />
      <ProactiveToast />
      <AuditDrawer />
      <VoiceOverlay
        state={voiceState}
        errorMessage={voiceError || undefined}
        onClose={() => setVoiceState('idle')}
      />
      <AmbientNotificationDock
        notifications={notifications}
        onDismiss={dismissNotification}
      />
      <GlobalShortcuts />
      <StatusBar />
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
    drawerOpen,
    streamingMessageId,
    messages,
    setToastVisible,
  } = useStore()

  fireRef.current = () => {
    if (proactiveAlertFired) return
    const conversationStarted = messages.some(m => m.kind === 'user' || m.kind === 'agent-text')
    if (drawerOpen && (streamingMessageId || conversationStarted)) return
    markProactiveFired()
    addMessage({
      id: uid('msg'),
      ts: Date.now(),
      kind: 'proactive-alert',
    })
    if (!drawerOpen) {
      setToastVisible(true)
    }
  }
  return null
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      refetchOnWindowFocus: false,
    },
  },
})

export default function App() {
  const fireRef = useRef<() => void>(() => () => {})
  const onIdleExpire = useCallback(() => fireRef.current(), [])

  return (
    <QueryClientProvider client={queryClient}>
      <StoreProvider onIdleExpire={onIdleExpire}>
        <ProactiveWire fireRef={fireRef} />
        <AppInner />
      </StoreProvider>
    </QueryClientProvider>
  )
}
