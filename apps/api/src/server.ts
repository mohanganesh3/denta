/**
 * server.ts — Hono-based API. Single file because the route surface is
 * mostly thin selects.
 */

import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serve } from '@hono/node-server'
import { z } from 'zod'

import { settings } from './settings.ts'
import { tableRowCounts } from './db.ts'
import { db } from './db.ts'
import { requireDemoToken } from './auth.ts'
import { uid, nowIso } from './util.ts'
import { seed } from './seed/run.ts'
import * as Q from './queries.ts'
import {
  createApproval,
  approveApproval,
  rejectApproval,
  listApprovals,
  listAudit,
  writeAudit,
} from './approvals.ts'
import { policyFor } from './agent/policy.ts'
import { listCatalog } from './agent/catalog.ts'
import { runAgent, resumeAgent, type AgentRunRequest } from './agent/runner.ts'
import type { ResumeCommand } from './agent/state.ts'
import { subscribe, publish, scheduleSessionCancellation } from './events.ts'

// Always seed on boot so the DB is ready. Idempotent.
seed()

const app = new Hono()

app.use('*', cors({
  origin: '*',
  allowHeaders: ['Content-Type', 'X-Denta-Demo-Token'],
  allowMethods: ['GET', 'POST', 'OPTIONS'],
}))

// ── Health (no auth) ──────────────────────────────────────
app.get('/api/health', c => {
  const counts = tableRowCounts()
  const sources = Q.getSources()
  return c.json({
    ok: true,
    buildSha: settings.buildSha,
    startedAt: settings.startedAt,
    db: {
      path: settings.dbPath,
      tables: counts,
      totalRows: Object.values(counts).reduce((s, n) => s + n, 0),
    },
    sources,
    agent: {
      mode: settings.sarvamKey ? 'live' : 'no-key',
      provider: 'sarvam',
      model: settings.sarvamModel,
    },
  })
})

// ── Authed scope ──────────────────────────────────────────
const api = new Hono().use('*', requireDemoToken)

api.get('/practice', c => c.json(Q.getPractice()))
api.get('/sources', c => c.json(Q.getSources()))

api.get('/kpis', c => {
  const moneyball = c.req.query('moneyball') === 'true'
  return c.json(Q.getKpis({ moneyball }))
})

api.get('/production-trend', c => c.json(Q.getProductionTrend()))
api.get('/ar-aging', c => c.json(Q.getArAging()))

api.get('/claims/pipeline', c => c.json(Q.getClaimsPipeline()))
api.get('/claims/daily', c => c.json(Q.getClaimsDaily()))
api.get('/claims/by-carrier', c => c.json(Q.getCarrierClaimHealth()))
api.get('/claims/needs-review', c => {
  const reason = c.req.query('reason') ?? undefined
  const action = c.req.query('action') ?? undefined
  return c.json(Q.getNeedsReviewClaims({ reason, action }))
})
api.get('/claims/auto-posted', c => {
  const carrier = c.req.query('carrier') ?? undefined
  const limit = parseIntQ(c.req.query('limit'), 50)
  const offset = parseIntQ(c.req.query('offset'), 0)
  return c.json(Q.getAutoPostedClaims({ carrier, limit, offset }))
})
api.get('/claims/flagged', c => c.json(Q.getStalledClaims()))

api.get('/providers', c => c.json(Q.getProviders()))
api.get('/providers/payroll-ratio', c => {
  const data = Q.getProviders().map(p => ({
    providerId: p.id,
    providerName: p.name,
    payrollPctOfProduction: p.payrollPctOfProduction,
    payrollPctTarget: p.payrollPctTarget,
    delta: Math.round((p.payrollPctOfProduction - p.payrollPctTarget) * 10) / 10,
  }))
  return c.json(data)
})

api.get('/schedule/today', c => c.json(Q.getTodaySchedule()))
api.get('/schedule/tomorrow', c => c.json(Q.getTomorrowSchedule()))
api.get('/schedule/gaps', c => {
  const date = c.req.query('date') ?? undefined
  return c.json(Q.getScheduleGaps({ date }))
})
api.get('/schedule/unscheduled-plans', c => {
  const carrier = c.req.query('carrier') ?? undefined
  const minChair = parseIntQ(c.req.query('minChair'))
  const maxChair = parseIntQ(c.req.query('maxChair'))
  return c.json(Q.getTreatmentPlans({ carrier, minChair, maxChair }))
})

api.get('/payroll/current', c => c.json(Q.getPayrollPeriod()))
api.get('/payroll/:id', c => c.json(Q.getPayrollPeriod(c.req.param('id'))))

api.get('/inventory', c => {
  const items = Q.getInventoryItems()
  const suggestions = Q.computeReorderSuggestions()
  return c.json({ items, suggestions })
})
api.get('/inventory/tomorrow-consumption', c => c.json(Q.getTomorrowProcedureConsumption()))

api.get('/reports/monthly-close/:month', c => {
  const month = decodeURIComponent(c.req.param('month'))
  const close = Q.getMonthlyClose(month)
  return close ? c.json(close) : c.json({ error: 'not_found' }, 404)
})

api.get('/phone/calls/today', c => c.json(Q.getPhoneCalls()))
api.get('/hygiene-recall', c => {
  const status = c.req.query('status') ?? undefined
  return c.json(Q.getHygieneRecallPatients(status))
})

api.get('/benchmarks', c => c.json(Q.getBenchmarks()))
api.get('/production-breakdown', c => c.json({
  byProvider: Q.getProductionByProvider(),
  byCategory: Q.getProductionByCategory(),
}))
api.get('/collections-breakdown', c => c.json({
  bySource: Q.getCollectionsBySource(),
  byCarrier: Q.getCollectionsByCarrier(),
}))
api.get('/new-patients', c => c.json(Q.getNewPatientRecords()))

// ── Convenience aliases for card component fallback queries ──
api.get('/schedule/plans', c => {
  const carrier = c.req.query('carrier') ?? undefined
  const minChair = parseIntQ(c.req.query('minChair'))
  const maxChair = parseIntQ(c.req.query('maxChair'))
  return c.json(Q.getTreatmentPlans({ carrier, minChair, maxChair }))
})
api.get('/phone/calls', c => c.json(Q.getPhoneCalls()))
api.get('/payroll', c => c.json(Q.getPayrollPeriod()))
api.get('/reports/close', c => {
  const month = c.req.query('month') ?? 'May 2026'
  const close = Q.getMonthlyClose(decodeURIComponent(month))
  return close ? c.json(close) : c.json({ error: 'not_found' }, 404)
})
api.get('/production/breakdown', c => c.json({
  byProvider: Q.getProductionByProvider(),
  byCategory: Q.getProductionByCategory(),
}))
api.get('/collections/breakdown', c => c.json({
  bySource: Q.getCollectionsBySource(),
  byCarrier: Q.getCollectionsByCarrier(),
}))

api.get('/agent/tool-catalog', c => c.json(listCatalog()))

// ── Approvals & audit ─────────────────────────────────────
api.get('/approvals', c => {
  const sessionId = c.req.query('sessionId') ?? undefined
  return c.json(listApprovals(sessionId))
})

const approvalIdParam = z.object({ id: z.string() })

api.post('/approvals/:id/approve', async c => {
  const parsed = approvalIdParam.safeParse({ id: c.req.param('id') })
  if (!parsed.success) return c.json({ error: 'bad_request' }, 400)

  // Check if this approval is part of an interrupted graph thread
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const threadId = typeof body.threadId === 'string' ? body.threadId : undefined

  // If we have a threadId, resume the graph instead of just approving in isolation
  if (threadId) {
    const command: ResumeCommand = {
      approvalId: parsed.data.id,
      decision: 'approved',
      stateOverrides: body.stateOverrides as Record<string, unknown> | undefined,
    }

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        try {
          for await (const frame of resumeAgent(threadId, command)) {
            controller.enqueue(encoder.encode(`event: ${frame.event}\ndata: ${JSON.stringify(frame.data)}\n\n`))
          }
        } catch (err) {
          controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ message: (err as Error).message })}\n\n`))
        } finally {
          try { controller.close() } catch { /* */ }
        }
      },
    })
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  }

  // Legacy: just approve without resuming
  const result = approveApproval(parsed.data.id)
  if (!result) return c.json({ error: 'not_found' }, 404)
  return c.json(result)
})
api.post('/approvals/:id/reject', async c => {
  const parsed = approvalIdParam.safeParse({ id: c.req.param('id') })
  if (!parsed.success) return c.json({ error: 'bad_request' }, 400)
  const row = rejectApproval(parsed.data.id)
  if (!row) return c.json({ error: 'not_found' }, 404)
  return c.json(row)
})

api.get('/audit-log', c => {
  const limit = parseIntQ(c.req.query('limit'), 200)
  return c.json(listAudit({ limit }))
})

// ── Write tools (each creates an approvals row) ───────────
const writeBody = z.object({
  sessionId: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
})

api.post('/claims/:id/draft-appeal', async c => {
  const claimId = c.req.param('id')
  const body = writeBody.safeParse(await c.req.json().catch(() => ({})))
  const sessionId = body.success ? body.data.sessionId : undefined
  const decision = policyFor('draft_claim_appeal', { claimId })
  const approval = createApproval({ ...decision, sessionId })
  return c.json(approval)
})

api.post('/outreach/queue', async c => {
  const body = writeBody.safeParse(await c.req.json().catch(() => ({})))
  if (!body.success) return c.json({ error: 'bad_request' }, 400)
  const decision = policyFor('queue_patient_outreach', body.data.args ?? {})
  const approval = createApproval({ ...decision, sessionId: body.data.sessionId })
  return c.json(approval)
})

api.post('/payroll/:id/submit-for-approval', async c => {
  const periodId = c.req.param('id')
  const body = writeBody.safeParse(await c.req.json().catch(() => ({})))
  const sessionId = body.success ? body.data.sessionId : undefined
  const decision = policyFor('stage_payroll_run', { periodId })
  const approval = createApproval({ ...decision, sessionId })
  return c.json(approval)
})

api.post('/inventory/:id/draft-po', async c => {
  const itemId = c.req.param('id')
  const body = writeBody.safeParse(await c.req.json().catch(() => ({})))
  const sessionId = body.success ? body.data.sessionId : undefined
  const decision = policyFor('draft_purchase_order', { itemId })
  const approval = createApproval({ ...decision, sessionId })
  return c.json(approval)
})

api.post('/reports/:month/send-to-cpa', async c => {
  const month = decodeURIComponent(c.req.param('month'))
  const body = writeBody.safeParse(await c.req.json().catch(() => ({})))
  const sessionId = body.success ? body.data.sessionId : undefined
  const decision = policyFor('draft_monthly_close_package', { month })
  const approval = createApproval({ ...decision, sessionId })
  return c.json(approval)
})

api.post('/claims/:id/post', async c => {
  const claimId = c.req.param('id')
  const body = writeBody.safeParse(await c.req.json().catch(() => ({})))
  const sessionId = body.success ? body.data.sessionId : undefined
  const decision = policyFor('review_and_post_claim', { claimId })
  const approval = createApproval({ ...decision, sessionId })
  return c.json(approval)
})

// ── Sessions ──────────────────────────────────────────────
api.post('/sessions', async c => {
  const id = uid('sess')
  const now = nowIso()
  db.prepare('INSERT INTO sessions (id,created_at,last_seen_at) VALUES (?,?,?)').run(id, now, now)
  return c.json({ id, createdAt: now })
})

api.get('/sessions/:id', c => {
  const id = c.req.param('id')
  const row = db.prepare<{
    id: string; created_at: string; last_seen_at: string; chat_opened_at: string | null; proactive_fired: number;
  }>('SELECT * FROM sessions WHERE id = ?').get(id)
  if (!row) return c.json({ error: 'not_found' }, 404)
  const messages = db.prepare<{
    id: string; ts: string; kind: string; payload: string;
  }>('SELECT id,ts,kind,payload FROM session_messages WHERE session_id = ? ORDER BY ts').all(id)
  const approvals = listApprovals(id)
  return c.json({
    id: row.id,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    chatOpenedAt: row.chat_opened_at,
    proactiveFired: row.proactive_fired === 1,
    messages: messages.map(m => ({ id: m.id, ts: m.ts, kind: m.kind, payload: JSON.parse(m.payload) })),
    approvals,
  })
})

api.post('/sessions/:id/messages', async c => {
  const sessionId = c.req.param('id')
  const body = z.object({ kind: z.string(), payload: z.unknown() }).safeParse(await c.req.json().catch(() => ({})))
  if (!body.success) return c.json({ error: 'bad_request' }, 400)
  const id = uid('msg')
  const now = nowIso()
  db.prepare(
    'INSERT INTO session_messages (id,session_id,ts,kind,payload) VALUES (?,?,?,?,?)'
  ).run(id, sessionId, now, body.data.kind, JSON.stringify(body.data.payload))
  db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(now, sessionId)
  return c.json({ id, ts: now })
})

api.post('/sessions/:id/chat-opened', async c => {
  const sessionId = c.req.param('id')
  const now = nowIso()
  // Idempotent: only sets chat_opened_at if NULL
  const r = db.prepare<{ chat_opened_at: string | null; proactive_fired: number }>(
    'SELECT chat_opened_at, proactive_fired FROM sessions WHERE id = ?'
  ).get(sessionId)
  if (!r) return c.json({ error: 'not_found' }, 404)
  if (r.chat_opened_at === null) {
    db.prepare('UPDATE sessions SET chat_opened_at = ? WHERE id = ?').run(now, sessionId)
  }
  // Schedule the proactive cancellation if not already fired
  if (r.proactive_fired === 0) {
    scheduleSessionCancellation(sessionId, {
      providerId: 'dr-patel',
      date: 'May 16, 2026 (tomorrow)',
      startTime: '2:00 PM',
      endTime: '4:00 PM',
      chairMinutes: 120,
      reason: 'Two restorative slots opened — earlier cancellations',
      matchedPlanIds: ['tx-114', 'tx-112', 'tx-113'],
    })
  }
  return c.json({ ok: true })
})

// ── Events SSE ────────────────────────────────────────────
api.get('/events', c => {
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder()
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      }
      send('hello', { ts: nowIso() })
      const unsubscribe = subscribe(ev => {
        send(ev.kind, ev)
      })
      // Heartbeat every 15s
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`event: ping\ndata: {"ts":"${nowIso()}"}\n\n`))
        } catch {
          /* connection closed */
        }
      }, 15_000)
      heartbeat.unref?.()
      const onClose = () => {
        clearInterval(heartbeat)
        unsubscribe()
        try { controller.close() } catch { /* */ }
      }
      // Hono closes the controller via req signal
      c.req.raw.signal.addEventListener('abort', onClose)
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    },
  })
})

// Trigger a cancellation event manually (useful for the e2e test)
api.post('/events/cancellation', async c => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const event = publish('cancellation', body)
  return c.json(event)
})

// ── Agent run SSE ─────────────────────────────────────────
const runBody = z.object({
  userText: z.string().min(1).max(4000),
  sessionId: z.string().optional(),
  currentPage: z.string().optional(),
})

api.post('/agent/run', async c => {
  const parsed = runBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'bad_request', issues: parsed.error.issues }, 400)
  const req: AgentRunRequest = {
    userText: parsed.data.userText,
    sessionId: parsed.data.sessionId,
    currentPage: parsed.data.currentPage,
  }
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      try {
        for await (const frame of runAgent(req)) {
          controller.enqueue(encoder.encode(`event: ${frame.event}\ndata: ${JSON.stringify(frame.data)}\n\n`))
        }
      } catch (err) {
        controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ message: (err as Error).message })}\n\n`))
      } finally {
        try { controller.close() } catch { /* */ }
      }
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
})

// ── Agent resume SSE ─────────────────────────────────────
const resumeBody = z.object({
  threadId: z.string().min(1),
  approvalId: z.string().min(1),
  decision: z.enum(['approved', 'rejected']),
  stateOverrides: z.record(z.string(), z.unknown()).optional(),
})

api.post('/agent/resume', async c => {
  const parsed = resumeBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'bad_request', issues: parsed.error.issues }, 400)

  const command: ResumeCommand = {
    approvalId: parsed.data.approvalId,
    decision: parsed.data.decision,
    stateOverrides: parsed.data.stateOverrides,
  }

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder()
      try {
        for await (const frame of resumeAgent(parsed.data.threadId, command)) {
          controller.enqueue(encoder.encode(`event: ${frame.event}\ndata: ${JSON.stringify(frame.data)}\n\n`))
        }
      } catch (err) {
        controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ message: (err as Error).message })}\n\n`))
      } finally {
        try { controller.close() } catch { /* */ }
      }
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
})

// ── Integration Health ────────────────────────────────────
api.get('/health/integrations', c => {
  const sources = Q.getSources()
  const clinical = sources.find(s => s.source === 'Dentrix')
  const accounting = sources.find(s => s.source === 'QuickBooks')
  const payroll = sources.find(s => s.source === 'Gusto')
  return c.json({
    clinical: {
      status: clinical ? 'connected' : 'disconnected',
      source: 'local_seed',
      label: 'Open Dental',
      patients: 3500,
      lastSync: clinical?.lastSyncMinutesAgo != null ? new Date(Date.now() - clinical.lastSyncMinutesAgo * 60000).toISOString() : null,
    },
    accounting: {
      status: accounting ? 'connected' : 'disconnected',
      source: 'local_seed',
      label: 'QuickBooks',
    },
    payroll: {
      status: payroll ? 'connected' : 'disconnected',
      source: 'local_seed',
      label: 'Gusto',
    },
    agent: {
      status: settings.sarvamKey || settings.openaiKey ? 'ready' : 'ready',
      model: settings.sarvamKey ? `sarvam:${settings.sarvamModel}` : settings.openaiKey ? `openai:${settings.openaiModel}` : 'local-deterministic',
      mode: settings.sarvamKey || settings.openaiKey ? 'live' : 'local',
    },
  })
})

// ── Proactive Briefing ────────────────────────────────────
api.get('/briefing', c => c.json(buildBriefing()))

// Mount API at /api
app.route('/api', api)

// Mark startup audit row so Audit Drawer is never empty
writeAudit({
  ts: nowIso(),
  actor: 'system',
  action: 'server.boot',
  targetKind: 'process',
  targetId: 'pid-' + process.pid,
  before: null,
  after: { node: process.version, model: settings.sarvamModel, hasKey: !!settings.sarvamKey },
  simulated: false,
})

function buildBriefing() {
  const ar = Q.getArAging()
  const over90 = ar.buckets.find(b => b.bucket === '90+ days')?.amount ?? 0
  const stalledClaims = Q.getStalledClaims()
  const deltaTotal = stalledClaims
    .filter(claim => claim.carrier.toLowerCase().includes('delta'))
    .reduce((sum, claim) => sum + claim.amount, 0)
  const kpis = Q.getKpis({ moneyball: true })
  const hygiene = kpis.find(k => k.id === 'hygiene-reappt')
  const production = kpis.find(k => k.id === 'net-production-per-exam')
  const gaps = Q.getScheduleGaps({ date: 'tomorrow' })
  const plans = Q.getTreatmentPlans()
  const firstGap = gaps[0]
  const matched = firstGap
    ? plans.filter(plan => plan.chairMinutes <= firstGap.chairMinutes).slice(0, 3)
    : []
  const scheduleValue = matched.reduce((sum, plan) => sum + plan.feeEstimate, 0)

  return {
    items: [
      {
        kind: 'REVENUE RISK',
        headline: `${formatCurrency(deltaTotal)} stalled Delta claims in old AR`,
        body: `90+ AR is ${formatCurrency(over90)}. The Delta D2740 crown claims need documentation review before any appeal can be released.`,
        cta: 'Review claim fixes',
        workflow: 'claims',
      },
      {
        kind: 'PERFORMANCE GAP',
        headline: `${hygiene?.value ?? '68%'} hygiene reappointment is dragging future production`,
        body: `${production?.value ?? '$538'} net production per exam is below peer median. Hygiene recall should be worked before staffing or pay changes.`,
        cta: 'Ask why',
        workflow: 'moneyball',
      },
      {
        kind: 'OPPORTUNITY',
        headline: `${formatCurrency(scheduleValue)} schedule recovery pipeline for tomorrow`,
        body: `${matched.length} accepted treatment plans individually fit the ${firstGap?.startTime ?? '2:00 PM'}-${firstGap?.endTime ?? '4:00 PM'} opening. First patient who accepts gets the slot after review.`,
        cta: 'Open schedule',
        workflow: 'schedule',
      },
    ],
  }
}

const port = settings.port
serve({ fetch: app.fetch, port }, info => {
  console.log(`Denta API listening on http://localhost:${info.port}`)
  console.log(`  health:   http://localhost:${info.port}/api/health`)
  console.log(`  agent:    POST http://localhost:${info.port}/api/agent/run`)
  console.log(`  events:   GET  http://localhost:${info.port}/api/events`)
  console.log(`  mode:     ${settings.sarvamKey ? 'live (sarvam:' + settings.sarvamModel + ')' : 'NO KEY — agent will fail'}`)
})

function parseIntQ(v: string | undefined, dflt?: number): number | undefined {
  if (v === undefined || v === '') return dflt
  const n = parseInt(v, 10)
  return Number.isFinite(n) ? n : dflt
}

function formatCurrency(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US')
}
