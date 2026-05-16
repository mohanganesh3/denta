/**
 * store.tsx — minimal app state via useReducer + Context.
 * Tracks: chat messages, approval-queue items, suggested-question availability,
 * live-streaming state, the idle timer that fires the proactive alert,
 * chat-panel open/closed, and the current nav page.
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
} from './types'
import { uid } from './util'
import { api } from './api/client'

// ───────────────────────────────────────────────────────────
// Nav pages
// ───────────────────────────────────────────────────────────

export type PageId =
  | 'overview'
  | 'claims'
  | 'schedule'
  | 'phone'
  | 'payroll'
  | 'inventory'
  | 'reports'

// ───────────────────────────────────────────────────────────
// Suggested question catalog
// ───────────────────────────────────────────────────────────

const INITIAL_PROMPTS: SuggestedPrompt[] = [
  {
    id: 'turn-1',
    label: 'Why is AR aging getting worse?',
    userText: 'Why is AR aging getting worse?',
    available: true,
  },
  {
    id: 'turn-2',
    label: 'Can you draft fixes for the stalled Delta claims?',
    userText: 'Can you draft fixes for the stalled Delta Dental claims?',
    available: true,
  },
  {
    id: 'turn-3',
    label: 'How are my providers doing this month?',
    userText: 'How are my providers doing this month?',
    available: true,
  },
  {
    id: 'turn-4',
    label: 'Any schedule gaps I should fill tomorrow?',
    userText: 'Any schedule gaps I should fill tomorrow?',
    available: true,
  },
]

// ───────────────────────────────────────────────────────────
// State
// ───────────────────────────────────────────────────────────

interface State {
  messages: Message[]
  approvals: ApprovalItem[]
  prompts: SuggestedPrompt[]
  streamingMessageId: string | null
  proactiveAlertFired: boolean
  chatOpen: boolean
  chatContext: ChatContext
  chatWidth: number
  toastVisible: boolean
  page: PageId
  sessionId: string | null
}

type Action =
  | { type: 'add-message'; message: Message }
  | { type: 'update-message'; id: string; patch: Partial<Message> }
  | { type: 'complete-suggested-turn'; id: TurnId; nextAvailable?: TurnId }
  | { type: 'add-approval'; item: ApprovalItem }
  | { type: 'update-approval'; id: string; status: ApprovalStatus; blockedReason?: string }
  | { type: 'set-streaming'; id: string | null }
  | { type: 'mark-proactive-fired' }
  | { type: 'set-chat-open'; open: boolean }
  | { type: 'toggle-chat' }
  | { type: 'set-chat-context'; context: ChatContext }
  | { type: 'set-chat-width'; width: number }
  | { type: 'set-toast-visible'; visible: boolean }
  | { type: 'set-page'; page: PageId }
  | { type: 'set-session-id'; id: string | null }
  | { type: 'replace-approvals'; items: ApprovalItem[] }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'add-message':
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
      if (state.approvals.some(a => a.kind === action.item.kind && a.label === action.item.label)) {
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

    case 'mark-proactive-fired':
      return { ...state, proactiveAlertFired: true }

    case 'set-chat-open':
      return { ...state, chatOpen: action.open, toastVisible: action.open ? false : state.toastVisible }

    case 'toggle-chat':
      return { ...state, chatOpen: !state.chatOpen, toastVisible: !state.chatOpen ? false : state.toastVisible }

    case 'set-chat-context':
      return { ...state, chatContext: action.context }

    case 'set-chat-width':
      return { ...state, chatWidth: action.width }

    case 'set-toast-visible':
      return { ...state, toastVisible: action.visible }

    case 'set-page':
      return { ...state, page: action.page }

    case 'set-session-id':
      return { ...state, sessionId: action.id }

    case 'replace-approvals':
      return { ...state, approvals: action.items }
  }
}

const CHAT_WIDTH_KEY = 'denta.chatWidth'
const DEFAULT_CHAT_WIDTH = 520
const MIN_CHAT_WIDTH = 380
const MAX_CHAT_WIDTH_RATIO = 0.75 // of viewport

function readSavedChatWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_CHAT_WIDTH
  const raw = window.localStorage.getItem(CHAT_WIDTH_KEY)
  const n = raw ? parseInt(raw, 10) : NaN
  if (!Number.isFinite(n)) return DEFAULT_CHAT_WIDTH
  return Math.max(MIN_CHAT_WIDTH, Math.min(n, Math.floor(window.innerWidth * MAX_CHAT_WIDTH_RATIO)))
}

const initialState: State = {
  messages: [{ id: uid('msg'), ts: Date.now(), kind: 'morning-briefing' }],
  approvals: [],
  prompts: INITIAL_PROMPTS,
  streamingMessageId: null,
  proactiveAlertFired: false,
  chatOpen: false,
  chatContext: {
    id: 'global',
    title: 'Practice command center',
    subtitle: 'Ask about KPIs, claims, schedule, providers, payroll, inventory, or close.',
    sources: ['Dentrix', 'QuickBooks', 'Gusto'],
  },
  chatWidth: typeof window !== 'undefined' ? readSavedChatWidth() : DEFAULT_CHAT_WIDTH,
  toastVisible: false,
  page: 'overview',
  sessionId: null,
}

export const CHAT_WIDTH_LIMITS = {
  min: MIN_CHAT_WIDTH,
  maxRatio: MAX_CHAT_WIDTH_RATIO,
  default: DEFAULT_CHAT_WIDTH,
}

// ───────────────────────────────────────────────────────────
// Context
// ───────────────────────────────────────────────────────────

interface StoreValue extends State {
  addMessage: (m: Message) => void
  updateMessage: (id: string, patch: Partial<Message>) => void
  completeSuggestedTurn: (id: TurnId, nextAvailable?: TurnId) => void
  addApproval: (item: ApprovalItem) => void
  updateApproval: (id: string, status: ApprovalStatus, blockedReason?: string) => void
  setStreaming: (id: string | null) => void
  markProactiveFired: () => void
  resetIdleTimer: () => void
  openChat: () => void
  setChatContext: (context: ChatContext) => void
  closeChat: () => void
  toggleChat: () => void
  setChatWidth: (w: number) => void
  setToastVisible: (v: boolean) => void
  setPage: (p: PageId) => void
}

const StoreCtx = createContext<StoreValue | null>(null)

export function StoreProvider({
  children,
  onIdleExpire,
}: {
  children: ReactNode
  onIdleExpire: () => void
}) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const timerRef = useRef<number | null>(null)

  // ── callbacks ─────────────────────────────────────────────
  const addMessage = useCallback((m: Message) => dispatch({ type: 'add-message', message: m }), [])
  const updateMessage = useCallback(
    (id: string, patch: Partial<Message>) => dispatch({ type: 'update-message', id, patch }),
    []
  )
  const completeSuggestedTurn = useCallback(
    (id: TurnId, nextAvailable?: TurnId) =>
      dispatch({ type: 'complete-suggested-turn', id, nextAvailable }),
    []
  )
  const addApproval = useCallback(
    (item: ApprovalItem) => dispatch({ type: 'add-approval', item }),
    []
  )
  const updateApproval = useCallback(
    (id: string, status: ApprovalStatus, blockedReason?: string) =>
      dispatch({ type: 'update-approval', id, status, blockedReason }),
    []
  )
  const setStreaming = useCallback(
    (id: string | null) => dispatch({ type: 'set-streaming', id }),
    []
  )
  const markProactiveFired = useCallback(() => dispatch({ type: 'mark-proactive-fired' }), [])
  const openChat = useCallback(() => {
    dispatch({ type: 'set-chat-open', open: true })
    // Tell the server this session has engaged with the chat. The server
    // schedules the proactive cancellation event 25 s after the first
    // chat-opened call.
    const id = window.localStorage.getItem('denta.sessionId')
    if (id) {
      void api.post(`/sessions/${encodeURIComponent(id)}/chat-opened`).catch(() => { /* */ })
    }
  }, [])
  const setChatContext = useCallback(
    (context: ChatContext) => dispatch({ type: 'set-chat-context', context }),
    []
  )
  const closeChat = useCallback(() => dispatch({ type: 'set-chat-open', open: false }), [])
  const toggleChat = useCallback(() => {
    dispatch({ type: 'toggle-chat' })
    // Same chat-opened trigger when toggled open
    const id = window.localStorage.getItem('denta.sessionId')
    if (id) {
      void api.post(`/sessions/${encodeURIComponent(id)}/chat-opened`).catch(() => { /* */ })
    }
  }, [])
  const setChatWidth = useCallback((w: number) => {
    if (typeof window === 'undefined') return
    const max = Math.floor(window.innerWidth * MAX_CHAT_WIDTH_RATIO)
    const clamped = Math.max(MIN_CHAT_WIDTH, Math.min(w, max))
    dispatch({ type: 'set-chat-width', width: clamped })
    try {
      window.localStorage.setItem(CHAT_WIDTH_KEY, String(clamped))
    } catch {
      /* ignore storage errors (private mode) */
    }
  }, [])
  const setToastVisible = useCallback(
    (v: boolean) => dispatch({ type: 'set-toast-visible', visible: v }),
    []
  )
  const setPage = useCallback((p: PageId) => dispatch({ type: 'set-page', page: p }), [])

  // ── server-driven proactive alert ─────────────────────────
  // No client-side setTimeout anymore. The cancellation SSE event is
  // pushed by the server 25 s after the first chat-opened POST. We
  // subscribe to /api/events here. resetIdleTimer is preserved as a
  // no-op so callers don't need to know.
  const resetIdleTimer = useCallback(() => {
    /* no-op — timing is now server-side */
  }, [])

  // Bootstrap: create or rehydrate session, fetch approvals, subscribe
  // to live events. All of this runs once on mount.
  useEffect(() => {
    let aborted = false
    let es: EventSource | null = null

    ;(async () => {
      try {
        // Get or create session
        let id = window.localStorage.getItem('denta.sessionId')
        if (id) {
          // Try to rehydrate
          try {
            const data = await api.get<{ id: string; approvals: ApprovalItem[] }>(
              `/sessions/${encodeURIComponent(id)}`
            )
            if (!aborted) {
              dispatch({ type: 'set-session-id', id: data.id })
              dispatch({ type: 'replace-approvals', items: data.approvals })
            }
          } catch {
            id = null // treat as new session
          }
        }
        if (!id) {
          const created = await api.post<{ id: string }>('/sessions')
          if (!aborted) {
            window.localStorage.setItem('denta.sessionId', created.id)
            dispatch({ type: 'set-session-id', id: created.id })
          }
          id = created.id
        }

        // Subscribe to events
        if (!aborted && id) {
          const url = api.ssePath('/events')
          es = new EventSource(url)
          es.addEventListener('cancellation', e => {
            try {
              const payload = JSON.parse((e as MessageEvent).data) as {
                payload?: { providerId?: string }
              }
              // The same trigger as before: insert a proactive-alert message
              // and (if chat is closed) flash the toast.
              dispatch({ type: 'mark-proactive-fired' })
              dispatch({
                type: 'add-message',
                message: { id: uid('msg'), ts: Date.now(), kind: 'proactive-alert' },
              })
              dispatch({ type: 'set-toast-visible', visible: true })
              onIdleExpire()
              void payload // capture for future drill-in
            } catch {
              /* swallow malformed events */
            }
          })
          es.addEventListener('approval', e => {
            try {
              const data = JSON.parse((e as MessageEvent).data) as {
                payload: ApprovalItem
              }
              // Server is the source of truth. Replace any matching
              // approval, append if new.
              const item = data.payload
              dispatch({
                type: 'add-approval',
                item: { ...item, id: item.id },
              })
              if (item.status !== 'pending') {
                dispatch({
                  type: 'update-approval',
                  id: item.id,
                  status: item.status,
                  blockedReason: item.blockedReason,
                })
              }
            } catch {
              /* swallow */
            }
          })
        }
      } catch {
        /* boot-strap errors are non-fatal: chat still works */
      }
    })()

    return () => {
      aborted = true
      es?.close()
      if (timerRef.current != null) window.clearTimeout(timerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const value = useMemo<StoreValue>(
    () => ({
      ...state,
      addMessage,
      updateMessage,
      completeSuggestedTurn,
      addApproval,
      updateApproval,
      setStreaming,
      markProactiveFired,
      resetIdleTimer,
      openChat,
      setChatContext,
      closeChat,
      toggleChat,
      setChatWidth,
      setToastVisible,
      setPage,
    }),
    [
      state,
      addMessage,
      updateMessage,
      completeSuggestedTurn,
      addApproval,
      updateApproval,
      setStreaming,
      markProactiveFired,
      resetIdleTimer,
      openChat,
      setChatContext,
      closeChat,
      toggleChat,
      setChatWidth,
      setToastVisible,
      setPage,
    ]
  )

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore(): StoreValue {
  const v = useContext(StoreCtx)
  if (!v) throw new Error('useStore must be used inside <StoreProvider>')
  return v
}
