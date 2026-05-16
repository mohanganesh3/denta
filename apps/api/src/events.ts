/**
 * events.ts — in-process pub/sub, used by the SSE event stream.
 *
 * Subscribers are simple callbacks. The /api/events route holds a long-
 * lived response open and forwards every published event as an SSE
 * frame. Cancellation event is fired by a session-scoped timer started
 * the first time the chat panel opens (so the toast never fires on a
 * page the user hasn't engaged with).
 */

import { db } from './db.ts'
import { uid } from './util.ts'

export type EventKind =
  | 'cancellation'
  | 'approval'
  | 'audit'
  | 'agent-run-started'
  | 'agent-run-finished'
  | 'sync-tick'

export interface DentaEvent {
  id: string
  kind: EventKind
  payload: unknown
  occurredAt: string
  sessionId?: string
}

type Listener = (e: DentaEvent) => void
const listeners = new Set<Listener>()

export function publish(kind: EventKind, payload: unknown, sessionId?: string): DentaEvent {
  const event: DentaEvent = {
    id: uid('evt'),
    kind,
    payload,
    occurredAt: new Date().toISOString(),
    sessionId,
  }
  // Persist for replay
  db.prepare('INSERT INTO events (kind,payload,occurred_at,session_id) VALUES (?,?,?,?)').run(
    kind,
    JSON.stringify(payload),
    event.occurredAt,
    sessionId ?? null
  )
  for (const fn of listeners) {
    try {
      fn(event)
    } catch {
      /* listener error should not affect publish */
    }
  }
  return event
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const cancellationTimers = new Map<string, NodeJS.Timeout>()
const CANCELLATION_DELAY_MS = 25_000

/**
 * The session has just opened the chat panel for the first time. Schedule
 * a single cancellation event 25 seconds later (per the prompt). Idempotent
 * — repeated calls do not stack timers.
 */
export function scheduleSessionCancellation(sessionId: string, payload: unknown): void {
  if (cancellationTimers.has(sessionId)) return
  const t = setTimeout(() => {
    cancellationTimers.delete(sessionId)
    // Mark the session so we don't schedule again
    db.prepare('UPDATE sessions SET proactive_fired = 1 WHERE id = ?').run(sessionId)
    publish('cancellation', payload, sessionId)
  }, CANCELLATION_DELAY_MS)
  // Allow process to exit if timer is the only thing keeping it alive
  if (typeof t.unref === 'function') t.unref()
  cancellationTimers.set(sessionId, t)
}

export function cancelSessionTimer(sessionId: string): void {
  const t = cancellationTimers.get(sessionId)
  if (t) {
    clearTimeout(t)
    cancellationTimers.delete(sessionId)
  }
}
