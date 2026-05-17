/**
 * approvals.ts — approval state machine and audit log writes.
 *
 *   pending → approve()
 *           ↓
 *   if would_block:  approved-blocked   (terminal)
 *   else:            approved-cleared   ─ writes a simulated PMS audit row
 *
 *   pending → reject()
 *           ↓        rejected           (terminal)
 *
 * The web UI never decides next state. It POSTs the transition and
 * renders whatever the server returns.
 *
 * Thread-aware resume: approvals created by the agent graph carry
 * a threadId in their payload, enabling the resume() path to
 * rehydrate the correct graph checkpoint.
 */

import { db } from './db.ts'
import { publish } from './events.ts'
import { uid, nowIso } from './util.ts'

export type ApprovalKind =
  | 'claim'
  | 'claim-review'
  | 'outreach-batch'
  | 'payroll-run'
  | 'purchase-order'
  | 'report-package'
  | 'schedule-change'
  | 'inventory-update'

export type ApprovalStatus =
  | 'pending'
  | 'approved-blocked'
  | 'approved-cleared'
  | 'rejected'

export interface ApprovalRow {
  id: string
  sessionId?: string
  kind: ApprovalKind
  label: string
  meta?: string
  status: ApprovalStatus
  blockedReason?: string
  payload: unknown
  wouldBlock: boolean
  wouldBlockReason?: string
  createdAt: string
  decidedAt?: string
  decidedBy?: string
}

interface DBRow {
  id: string; session_id: string | null; kind: ApprovalKind; label: string; meta: string | null;
  status: ApprovalStatus; blocked_reason: string | null; payload: string;
  would_block: number; would_block_reason: string | null;
  created_at: string; decided_at: string | null; decided_by: string | null;
}

function shape(r: DBRow): ApprovalRow {
  return {
    id: r.id,
    sessionId: r.session_id ?? undefined,
    kind: r.kind,
    label: r.label,
    meta: r.meta ?? undefined,
    status: r.status,
    blockedReason: r.blocked_reason ?? undefined,
    payload: JSON.parse(r.payload),
    wouldBlock: r.would_block === 1,
    wouldBlockReason: r.would_block_reason ?? undefined,
    createdAt: r.created_at,
    decidedAt: r.decided_at ?? undefined,
    decidedBy: r.decided_by ?? undefined,
  }
}

export function createApproval(args: {
  sessionId?: string
  kind: ApprovalKind
  label: string
  meta?: string
  payload: unknown
  wouldBlock?: boolean
  wouldBlockReason?: string
}): ApprovalRow {
  const id = uid('apr')
  const now = nowIso()
  if (args.sessionId) {
    db.prepare(
      `INSERT INTO sessions (id,created_at,last_seen_at)
       VALUES (?,?,?)
       ON CONFLICT(id) DO UPDATE SET last_seen_at = excluded.last_seen_at`
    ).run(args.sessionId, now, now)
  }
  db.prepare(
    `INSERT INTO approvals (id,session_id,kind,label,meta,status,payload,would_block,would_block_reason,created_at)
     VALUES (?,?,?,?,?, 'pending', ?, ?, ?, ?)`
  ).run(
    id,
    args.sessionId ?? null,
    args.kind,
    args.label,
    args.meta ?? null,
    JSON.stringify(args.payload),
    args.wouldBlock ? 1 : 0,
    args.wouldBlockReason ?? null,
    now
  )
  const row = getApproval(id)!
  publish('approval', row, args.sessionId)
  return row
}

export function getApproval(id: string): ApprovalRow | null {
  const r = db.prepare<DBRow>('SELECT * FROM approvals WHERE id = ?').get(id)
  return r ? shape(r) : null
}

export function listApprovals(sessionId?: string): ApprovalRow[] {
  let sql = 'SELECT * FROM approvals'
  const args: string[] = []
  if (sessionId) { sql += ' WHERE session_id = ?'; args.push(sessionId) }
  sql += ' ORDER BY created_at DESC'
  const rows = db.prepare<DBRow>(sql).all(...args)
  return rows.map(shape)
}

interface AuditRow { ts: string; actor: string; action: string; targetKind: string; targetId: string; before?: unknown; after?: unknown; simulated?: boolean }

export function writeAudit(row: AuditRow): { id: number } {
  const r = db.prepare(
    `INSERT INTO audit_log (ts,actor,action,target_kind,target_id,before,after,simulated)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(
    row.ts,
    row.actor,
    row.action,
    row.targetKind,
    row.targetId,
    row.before == null ? null : JSON.stringify(row.before),
    row.after == null ? null : JSON.stringify(row.after),
    row.simulated === false ? 0 : 1
  )
  publish('audit', { id: Number(r.lastInsertRowid), ...row })
  return { id: Number(r.lastInsertRowid) }
}

export function listAudit(opts?: { limit?: number; sinceIso?: string }) {
  let sql = 'SELECT * FROM audit_log'
  const args: (string | number)[] = []
  if (opts?.sinceIso) { sql += ' WHERE ts >= ?'; args.push(opts.sinceIso) }
  sql += ' ORDER BY ts DESC'
  if (opts?.limit) { sql += ' LIMIT ?'; args.push(opts.limit) }
  const rows = db.prepare<{
    id: number; ts: string; actor: string; action: string;
    target_kind: string; target_id: string;
    before: string | null; after: string | null; simulated: number;
  }>(sql).all(...args)
  return rows.map(r => ({
    id: r.id, ts: r.ts, actor: r.actor, action: r.action,
    targetKind: r.target_kind, targetId: r.target_id,
    before: r.before ? JSON.parse(r.before) : null,
    after: r.after ? JSON.parse(r.after) : null,
    simulated: r.simulated === 1,
  }))
}

/**
 * Approve transition. The state-machine logic runs entirely on the server.
 *   - claim with would_block flag → approved-blocked (terminal)
 *   - any other → approved-cleared, plus simulated PMS-write audit row
 */
export function approveApproval(id: string, decidedBy = 'demo-user'): {
  approval: ApprovalRow
  auditId: number
} | null {
  const row = getApproval(id)
  if (!row) return null
  if (row.status !== 'pending') {
    // idempotent — return current state
    const existing = listAudit({ limit: 1 })
    return { approval: row, auditId: existing[0]?.id ?? -1 }
  }

  const now = nowIso()
  const before = { ...row }

  if (row.wouldBlock) {
    db.prepare(
      `UPDATE approvals SET status='approved-blocked', blocked_reason=?, decided_at=?, decided_by=?
       WHERE id = ?`
    ).run(row.wouldBlockReason ?? 'blocked', now, decidedBy, id)
  } else {
    db.prepare(
      `UPDATE approvals SET status='approved-cleared', decided_at=?, decided_by=?
       WHERE id = ?`
    ).run(now, decidedBy, id)
  }

  const after = getApproval(id)!
  const auditAction =
    after.status === 'approved-blocked'
      ? 'approval.approve.blocked'
      : 'approval.approve.cleared'
  const audit = writeAudit({
    ts: now,
    actor: decidedBy,
    action: auditAction,
    targetKind: 'approval',
    targetId: id,
    before, after,
    simulated: true,
  })

  // If cleared, also write a "simulated PMS write" audit row to make the
  // honesty story explicit.
  if (after.status === 'approved-cleared') {
    writeAudit({
      ts: now,
      actor: 'denta-bot',
      action: 'dentrix.write.simulated',
      targetKind: after.kind,
      targetId: id,
      before: null, after: { kind: after.kind, label: after.label },
      simulated: true,
    })
  }

  publish('approval', after, after.sessionId)
  return { approval: after, auditId: audit.id }
}

export function rejectApproval(id: string, decidedBy = 'demo-user'): ApprovalRow | null {
  const row = getApproval(id)
  if (!row) return null
  if (row.status !== 'pending') return row
  const now = nowIso()
  const before = { ...row }
  db.prepare(
    `UPDATE approvals SET status='rejected', decided_at=?, decided_by=? WHERE id = ?`
  ).run(now, decidedBy, id)
  const after = getApproval(id)!
  writeAudit({
    ts: now, actor: decidedBy, action: 'approval.reject',
    targetKind: 'approval', targetId: id,
    before, after, simulated: true,
  })
  publish('approval', after, after.sessionId)
  return after
}

// ── Thread-aware helpers ────────────────────────────────────

/**
 * Retrieve the thread_id from an approval's payload. The agent graph
 * stores the threadId inside the payload when creating approvals via
 * the write tools.
 */
export function getApprovalThreadId(approvalId: string): string | null {
  const row = getApproval(approvalId)
  if (!row) return null
  const payload = row.payload as Record<string, unknown> | undefined
  return typeof payload?.threadId === 'string' ? (payload.threadId as string) : null
}

/**
 * Check whether an approval belongs to an interrupted graph thread
 * that is waiting for human action.
 */
export function isApprovalPendingResume(approvalId: string): boolean {
  const threadId = getApprovalThreadId(approvalId)
  if (!threadId) return false
  // Check if there's an interrupted checkpoint
  const cp = db.prepare<{ interrupted: number }>(
    'SELECT interrupted FROM graph_checkpoints WHERE thread_id = ?'
  ).get(threadId)
  return cp ? cp.interrupted === 1 : false
}
