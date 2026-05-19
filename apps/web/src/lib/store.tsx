/**
 * store.tsx — Denta frontend state via useReducer + Context.
 *
 * Architecture (May 2026):
 *   - Messages: discriminated union of user text, agent text, rich cards
 *   - Approvals: queue items with threadId for resume
 *   - Drawer: slide-out contextual panel (replaces fixed chat panel)
 *   - Notifications: ambient dock for approvals and proactive alerts
 *   - Phase: high-level agent progress (classifying → reading → ... → complete)
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react'
import type {
  Message,
  ApprovalItem,
  ApprovalStatus,
  TurnId,
  SuggestedPrompt,
  ChatContext,
  Notification,
} from './types'
import { uid } from './util'
import { api } from './api/client'

// ── Nav Pages ───────────────────────────────────────────────

export type PageId =
  | 'overview'
  | 'claims'
  | 'schedule'
  | 'phone'
  | 'payroll'
  | 'inventory'
  | 'reports'

// ── Suggested Questions ─────────────────────────────────────

const INITIAL_PROMPTS: SuggestedPrompt[] = [
  {
    id: 'turn-1',
    label: 'Why is AR aging getting worse?',
    userText: 'Why is AR aging getting worse, and what is driving the 90+ bucket?',
    available: true,
  },
  {
    id: 'turn-2',
    label: 'Draft fixes for stalled Delta claims?',
    userText: 'Draft fixes for the stalled Delta Dental D2740 claims. What documentation is missing?',
    available: true,
  },
  {
    id: 'turn-3',
    label: 'How are my providers doing?',
    userText: 'How are my providers performing this month versus peers?',
    available: true,
  },
  {
    id: 'turn-4',
    label: 'Schedule gaps to fill tomorrow?',
    userText: 'Any schedule gaps I should fill tomorrow, and which unscheduled treatment plans match?',
    available: true,
  },
]

// ── State ───────────────────────────────────────────────────

interface State {
  messages: Message[]
  approvals: ApprovalItem[]
  prompts: SuggestedPrompt[]
  streamingMessageId: string | null
  /** Current agent phase (high-level, dentist-safe). */
  currentPhase: string | null
  /** Phase detail text. */
  phaseDetail: string
  isSpeaking: boolean
  proactiveAlertFired: boolean
  drawerOpen: boolean
  chatContext: ChatContext
  drawerWidth: number
  toastVisible: boolean
  page: PageId
  sessionId: string | null
  /** Current thread ID (set when agent run starts). */
  threadId: string | null
  /** Notification dock visible. */
  notificationDockOpen: boolean
  /** Active voice overlay. */
  voiceOverlayOpen: boolean
  /** Ambient notifications. */
  notifications: Notification[]
  /** Voice state for overlay. */
  voiceState: 'idle' | 'recording' | 'processing' | 'speaking' | 'error'
  /** Voice error message. */
  voiceError: string | null
}

type Action =
  | { type: 'add-message'; message: Message }
  | { type: 'update-message'; id: string; patch: Partial<Message> }
  | { type: 'complete-suggested-turn'; id: TurnId; nextAvailable?: TurnId }
  | { type: 'add-approval'; item: ApprovalItem }
  | { type: 'update-approval'; id: string; status: ApprovalStatus; blockedReason?: string }
  | { type: 'set-streaming'; id: string | null }
  | { type: 'set-phase'; phase: string | null; detail?: string }
  | { type: 'set-speaking'; speaking: boolean }
  | { type: 'mark-proactive-fired' }
  | { type: 'set-drawer-open'; open: boolean }
  | { type: 'toggle-drawer' }
  | { type: 'set-chat-context'; context: ChatContext }
  | { type: 'set-drawer-width'; width: number }
  | { type: 'set-toast-visible'; visible: boolean }
  | { type: 'set-page'; page: PageId }
  | { type: 'set-session-id'; id: string | null }
  | { type: 'set-thread-id'; id: string | null }
  | { type: 'replace-approvals'; items: ApprovalItem[] }
  | { type: 'set-notification-dock'; open: boolean }
  | { type: 'set-voice-overlay'; open: boolean }
  | { type: 'add-notification'; notification: Notification }
  | { type: 'dismiss-notification'; id: string }
  | { type: 'set-voice-state'; state: 'idle' | 'recording' | 'processing' | 'speaking' | 'error'; error?: string }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'add-message':
      if (
        action.message.kind === 'proactive-alert' &&
        state.messages.some(m => m.kind === 'proactive-alert')
      ) {
        return { ...state, toastVisible: true, proactiveAlertFired: true }
      }
      return { ...state, messages: [...state.messages, action.message] }

    case 'update-message':
      return {
        ...state,
        messages: state.messages.map(m =>
          m.id === action.id ? ({ ...m, ...action.patch } as Message) : m
        ),
      }

    case 'complete-suggested-turn':
      return {
        ...state,
        prompts: state.prompts.map(p => {
          if (p.id === action.id) return { ...p, available: false }
          if (action.nextAvailable && p.id === action.nextAvailable) {
            return { ...p, available: true }
          }
          return p
        }),
      }

    case 'add-approval':
      if (state.approvals.some(a => a.id === action.item.id)) {
        return state
      }
      return { ...state, approvals: [...state.approvals, action.item] }

    case 'update-approval':
      return {
        ...state,
        approvals: state.approvals.map(a =>
          a.id === action.id
            ? { ...a, status: action.status, blockedReason: action.blockedReason }
            : a
        ),
      }

    case 'set-streaming':
      return { ...state, streamingMessageId: action.id }

    case 'set-phase':
      return {
        ...state,
        currentPhase: action.phase,
        phaseDetail: action.detail ?? state.phaseDetail,
      }

    case 'set-speaking':
      return { ...state, isSpeaking: action.speaking }

    case 'mark-proactive-fired':
      return { ...state, proactiveAlertFired: true }

    case 'set-drawer-open':
      return {
        ...state,
        drawerOpen: action.open,
        toastVisible: action.open ? false : state.toastVisible,
      }

    case 'toggle-drawer':
      return {
        ...state,
        drawerOpen: !state.drawerOpen,
        toastVisible: !state.drawerOpen ? false : state.toastVisible,
      }

    case 'set-chat-context':
      return { ...state, chatContext: action.context }

    case 'set-drawer-width':
      return { ...state, drawerWidth: action.width }

    case 'set-toast-visible':
      return { ...state, toastVisible: action.visible }

    case 'set-page':
      return { ...state, page: action.page }

    case 'set-session-id':
      return { ...state, sessionId: action.id }

    case 'set-thread-id':
      return { ...state, threadId: action.id }

    case 'replace-approvals':
      return { ...state, approvals: action.items }

    case 'set-notification-dock':
      return { ...state, notificationDockOpen: action.open }

    case 'set-voice-overlay':
      return { ...state, voiceOverlayOpen: action.open }

    case 'add-notification':
      return {
        ...state,
        notifications: [...state.notifications, action.notification],
        notificationDockOpen: true,
      }

    case 'dismiss-notification':
      return {
        ...state,
        notifications: state.notifications.filter(n => n.id !== action.id),
        notificationDockOpen: state.notifications.length > 1,
      }

    case 'set-voice-state':
      return {
        ...state,
        voiceState: action.state,
        voiceError: action.error ?? null,
        voiceOverlayOpen: action.state !== 'idle',
      }
  }
}

const DRAWER_WIDTH_KEY = 'denta.drawerWidth'
const SESSION_ID_KEY = 'denta.sessionId'
const SESSION_VERSION_KEY = 'denta.sessionVersion'
const SESSION_VERSION = '2026-05-17-safe-events-v3'
const DEFAULT_DRAWER_WIDTH = 460
const MIN_DRAWER_WIDTH = 360
const MAX_DRAWER_WIDTH_RATIO = 0.55

function readSavedDrawerWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_DRAWER_WIDTH
  const raw = window.localStorage.getItem(DRAWER_WIDTH_KEY)
  const n = raw ? parseInt(raw, 10) : NaN
  if (!Number.isFinite(n)) return DEFAULT_DRAWER_WIDTH
  return Math.max(MIN_DRAWER_WIDTH, Math.min(n, Math.floor(window.innerWidth * MAX_DRAWER_WIDTH_RATIO)))
}

const initialState: State = {
  messages: [{ id: uid('msg'), ts: Date.now(), kind: 'morning-briefing' }],
  approvals: [],
  prompts: INITIAL_PROMPTS,
  streamingMessageId: null,
  currentPhase: null,
  phaseDetail: '',
  isSpeaking: false,
  proactiveAlertFired: false,
  drawerOpen: false,
  chatContext: {
    id: 'global',
    title: 'Practice command center',
    subtitle: 'Ask about KPIs, claims, schedule, providers, payroll, inventory, or close.',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
  drawerWidth: typeof window !== 'undefined' ? readSavedDrawerWidth() : DEFAULT_DRAWER_WIDTH,
  toastVisible: false,
  page: 'overview',
  sessionId: null,
  threadId: null,
  notificationDockOpen: false,
  voiceOverlayOpen: false,
  notifications: [],
  voiceState: 'idle',
  voiceError: null,
}

export const DRAWER_WIDTH_LIMITS = {
  min: MIN_DRAWER_WIDTH,
  maxRatio: MAX_DRAWER_WIDTH_RATIO,
  default: DEFAULT_DRAWER_WIDTH,
}

/** Backward-compatible alias for components still using the old name. */
export const CHAT_WIDTH_LIMITS = DRAWER_WIDTH_LIMITS

// ── Context ─────────────────────────────────────────────────

interface StoreValue extends State {
  // Aliases for backward compatibility
  chatOpen: boolean
  chatWidth: number
  thinkingText: string | null

  addMessage: (m: Message) => void
  updateMessage: (id: string, patch: Partial<Message>) => void
  completeSuggestedTurn: (id: TurnId, nextAvailable?: TurnId) => void
  addApproval: (item: ApprovalItem) => void
  updateApproval: (id: string, status: ApprovalStatus, blockedReason?: string) => void
  setStreaming: (id: string | null) => void
  setPhase: (phase: string | null, detail?: string) => void
  setThinkingText: (text: string | null) => void
  setIsSpeaking: (speaking: boolean) => void
  markProactiveFired: () => void
  openDrawer: () => void
  closeDrawer: () => void
  toggleDrawer: () => void
  // Aliases
  openChat: () => void
  closeChat: () => void
  toggleChat: () => void
  setChatContext: (context: ChatContext) => void
  setDrawerWidth: (width: number) => void
  setChatWidth: (width: number) => void
  setToastVisible: (visible: boolean) => void
  setPage: (page: PageId) => void
  setSessionId: (id: string | null) => void
  setThreadId: (id: string | null) => void
  setNotificationDock: (open: boolean) => void
  setVoiceOverlay: (open: boolean) => void
  addNotification: (notification: Notification) => void
  dismissNotification: (id: string) => void
  setVoiceState: (state: 'idle' | 'recording' | 'processing' | 'speaking' | 'error', error?: string) => void
  resetIdleTimer: () => void
}

const StoreContext = createContext<StoreValue>(null!)

export function useStore(): StoreValue {
  return useContext(StoreContext)
}

// ── Provider ────────────────────────────────────────────────

interface StoreProviderProps {
  children: ReactNode
  onIdleExpire: () => void
}

export function StoreProvider({ children, onIdleExpire }: StoreProviderProps) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const idleRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const IDLE_MS = 20_000

  const resetIdleTimer = useCallback(() => {
    if (idleRef.current) clearTimeout(idleRef.current)
    idleRef.current = setTimeout(onIdleExpire, IDLE_MS)
  }, [onIdleExpire])

  // Initialize session
  useEffect(() => {
    const existingVersion = window.localStorage.getItem(SESSION_VERSION_KEY)
    let existingId = window.localStorage.getItem(SESSION_ID_KEY)

    if (existingVersion !== SESSION_VERSION || !existingId) {
      existingId = null
      window.localStorage.setItem(SESSION_VERSION_KEY, SESSION_VERSION)
      window.localStorage.removeItem(SESSION_ID_KEY)
    }

    if (existingId) {
      dispatch({ type: 'set-session-id', id: existingId })
      // Load persisted approvals and messages
      api.get<{ approvals: ApprovalItem[]; messages: Array<{ id: string; ts: string; kind: string; payload: unknown }> }>(`/sessions/${encodeURIComponent(existingId)}`)
        .then(data => {
          const usableApprovals = (data.approvals ?? []).filter(isUsableApproval)
          if (usableApprovals.length) {
            dispatch({ type: 'replace-approvals', items: usableApprovals })
          }
          // Restore conversation messages from previous session
          const persisted = (data.messages ?? [])
            .map(m => {
              const payload = m.payload as Record<string, unknown>
              return { id: m.id, ts: new Date(m.ts).getTime(), kind: m.kind, ...payload } as Message
            })
            .filter(m => m.kind === 'user' || m.kind === 'agent-text')
          if (persisted.length > 0) {
            for (const msg of persisted) {
              dispatch({ type: 'add-message', message: msg })
            }
          }
        })
        .catch(() => {})
    } else {
      api.post<{ id: string }>('/sessions')
        .then(data => {
          window.localStorage.setItem(SESSION_ID_KEY, data.id)
          dispatch({ type: 'set-session-id', id: data.id })
        })
        .catch(() => {})
    }

    resetIdleTimer()
    return () => { if (idleRef.current) clearTimeout(idleRef.current) }
  }, [])

  // Persist drawer width
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DRAWER_WIDTH_KEY, String(state.drawerWidth))
    }
  }, [state.drawerWidth])

  const value = useMemo<StoreValue>(() => ({
    ...state,
    // Aliases for backward compatibility
    chatOpen: state.drawerOpen,
    chatWidth: state.drawerWidth,
    thinkingText: state.phaseDetail || null,

    addMessage: (m) => dispatch({ type: 'add-message', message: m }),
    updateMessage: (id, patch) => dispatch({ type: 'update-message', id, patch }),
    completeSuggestedTurn: (id, next) => dispatch({ type: 'complete-suggested-turn', id, nextAvailable: next }),
    addApproval: (item) => dispatch({ type: 'add-approval', item }),
    updateApproval: (id, status, reason) => dispatch({ type: 'update-approval', id, status, blockedReason: reason }),
    setStreaming: (id) => dispatch({ type: 'set-streaming', id }),
    setPhase: (phase, detail) => dispatch({ type: 'set-phase', phase, detail }),
    setThinkingText: (text) => dispatch({ type: 'set-phase', phase: text ? 'thinking' : null, detail: text ?? '' }),
    setIsSpeaking: (speaking) => dispatch({ type: 'set-speaking', speaking }),
    markProactiveFired: () => dispatch({ type: 'mark-proactive-fired' }),
    openDrawer: () => dispatch({ type: 'set-drawer-open', open: true }),
    closeDrawer: () => dispatch({ type: 'set-drawer-open', open: false }),
    toggleDrawer: () => dispatch({ type: 'toggle-drawer' }),
    // Aliases for backward compat
    openChat: () => dispatch({ type: 'set-drawer-open', open: true }),
    closeChat: () => dispatch({ type: 'set-drawer-open', open: false }),
    toggleChat: () => dispatch({ type: 'toggle-drawer' }),
    setChatContext: (ctx) => dispatch({ type: 'set-chat-context', context: ctx }),
    setDrawerWidth: (w) => dispatch({ type: 'set-drawer-width', width: w }),
    setChatWidth: (w) => dispatch({ type: 'set-drawer-width', width: w }),
    setToastVisible: (v) => dispatch({ type: 'set-toast-visible', visible: v }),
    setPage: (p) => dispatch({ type: 'set-page', page: p }),
    setSessionId: (id) => dispatch({ type: 'set-session-id', id }),
    setThreadId: (id) => dispatch({ type: 'set-thread-id', id }),
    setNotificationDock: (open) => dispatch({ type: 'set-notification-dock', open }),
    setVoiceOverlay: (open) => dispatch({ type: 'set-voice-overlay', open }),
    addNotification: (notification) => dispatch({ type: 'add-notification', notification }),
    dismissNotification: (id) => dispatch({ type: 'dismiss-notification', id }),
    setVoiceState: (state, error) => dispatch({ type: 'set-voice-state', state, error }),
    resetIdleTimer,
  }), [state, resetIdleTimer])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

function isUsableApproval(item: ApprovalItem): boolean {
  return Boolean(item.id && item.kind && item.label && !item.label.toLowerCase().includes('undefined'))
}
