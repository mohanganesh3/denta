/**
 * db.ts — synchronous SQLite via the built-in node:sqlite module.
 *
 * Schema covers every dashboard widget plus the operational tables
 * (approvals, audit_log, events, agent_runs, sessions, session_messages,
 * session_approvals). One process, one DB handle, opened on import.
 */

import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { settings } from './settings.ts'

// Use createRequire to load node:sqlite. Vitest's bundler chokes on the
// "node:" specifier; createRequire bypasses the bundler entirely.
const requireFromHere = createRequire(import.meta.url)
const sqliteMod = requireFromHere('node:sqlite') as { DatabaseSync: new (path: string) => SqliteDatabase }

interface SqliteStatement {
  all: (...args: SqlValue[]) => unknown[]
  get: (...args: SqlValue[]) => unknown
  run: (...args: SqlValue[]) => { lastInsertRowid: number | bigint; changes: number }
}
interface SqliteDatabase {
  exec: (sql: string) => void
  prepare: (sql: string) => SqliteStatement
}

type SqlValue = string | number | bigint | null | Uint8Array

fs.mkdirSync(path.dirname(settings.dbPath), { recursive: true })
if (settings.reset && fs.existsSync(settings.dbPath)) {
  fs.unlinkSync(settings.dbPath)
}

const rawDb = new sqliteMod.DatabaseSync(settings.dbPath)

rawDb.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA synchronous = NORMAL;
`)

/**
 * Thin typed wrapper around node:sqlite's DatabaseSync. node:sqlite
 * returns Record<string, SQLOutputValue> from .all/.get; we expose
 * generic methods that cast to the caller's row type so query code
 * stays readable.
 */
export const db = {
  exec: (sql: string) => rawDb.exec(sql),
  prepare<R = unknown>(sql: string) {
    const stmt = rawDb.prepare(sql)
    return {
      all(...args: SqlValue[]): R[] {
        return stmt.all(...args) as unknown as R[]
      },
      get(...args: SqlValue[]): R | undefined {
        return stmt.get(...args) as unknown as R | undefined
      },
      run(...args: SqlValue[]) {
        return stmt.run(...args)
      },
    }
  },
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS practice (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  location_label TEXT NOT NULL,
  ops INTEGER NOT NULL,
  reporting_month TEXT NOT NULL,
  reporting_date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sources (
  source TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  status TEXT NOT NULL,
  last_sync_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  weekly_hours REAL NOT NULL,
  hourly_rate_gusto REAL NOT NULL,
  net_production_mtd REAL NOT NULL,
  exams_mtd INTEGER NOT NULL,
  production_per_exam REAL NOT NULL,
  production_per_visit REAL NOT NULL,
  payroll_mtd REAL NOT NULL,
  payroll_pct_of_production REAL NOT NULL,
  payroll_pct_target REAL NOT NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS kpis (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  raw REAL NOT NULL,
  unit TEXT NOT NULL,
  source TEXT NOT NULL,
  moneyball INTEGER NOT NULL DEFAULT 0,
  goal TEXT,
  delta_value TEXT,
  delta_direction TEXT,
  delta_vs TEXT,
  status TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ar_buckets (
  bucket TEXT PRIMARY KEY,
  amount REAL NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS carrier_ar (
  carrier TEXT PRIMARY KEY,
  current REAL NOT NULL,
  d31_60 REAL NOT NULL,
  d61_90 REAL NOT NULL,
  d90plus REAL NOT NULL,
  total REAL NOT NULL,
  flag TEXT
);

CREATE TABLE IF NOT EXISTS stalled_claims (
  id TEXT PRIMARY KEY,
  patient_display TEXT NOT NULL,
  patient_first_name TEXT NOT NULL,
  cdt_code TEXT NOT NULL,
  cdt_description TEXT NOT NULL,
  carrier TEXT NOT NULL,
  amount REAL NOT NULL,
  days_outstanding INTEGER NOT NULL,
  submitted_on TEXT NOT NULL,
  missing TEXT NOT NULL,             -- JSON array
  draft_appeal_letter TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS treatment_plans (
  id TEXT PRIMARY KEY,
  patient_display TEXT NOT NULL,
  patient_first_name TEXT NOT NULL,
  cdt_code TEXT NOT NULL,
  cdt_description TEXT NOT NULL,
  chair_minutes INTEGER NOT NULL,
  fee_estimate REAL NOT NULL,
  accepted_on TEXT NOT NULL,
  carrier TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedule_gaps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id TEXT NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  chair_minutes INTEGER NOT NULL,
  reason TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'seed'
);

CREATE TABLE IF NOT EXISTS benchmarks (
  metric TEXT PRIMARY KEY,
  our_value REAL NOT NULL,
  peer_median REAL NOT NULL,
  top_quartile REAL NOT NULL,
  unit TEXT NOT NULL,
  sample_size INTEGER NOT NULL,
  direction TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims_pipeline (
  id INTEGER PRIMARY KEY,
  submitted_mtd INTEGER NOT NULL,
  auto_posted INTEGER NOT NULL,
  needs_review INTEGER NOT NULL,
  flagged INTEGER NOT NULL,
  paid_mtd INTEGER NOT NULL,
  avg_days_to_payment INTEGER NOT NULL,
  auto_post_rate REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS claims_daily (
  date TEXT PRIMARY KEY,
  submitted INTEGER NOT NULL,
  auto_posted INTEGER NOT NULL,
  flagged INTEGER NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS carrier_claim_health (
  carrier TEXT PRIMARY KEY,
  submitted_mtd INTEGER NOT NULL,
  auto_post_rate REAL NOT NULL,
  avg_days_to_payment INTEGER NOT NULL,
  denial_rate REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS needs_review_claims (
  id TEXT PRIMARY KEY,
  patient_display TEXT NOT NULL,
  patient_first_name TEXT NOT NULL,
  cdt_code TEXT NOT NULL,
  cdt_description TEXT NOT NULL,
  carrier TEXT NOT NULL,
  submitted_amount REAL NOT NULL,
  paid_amount REAL NOT NULL,
  adjustment_amount REAL NOT NULL,
  adjustment_reason TEXT NOT NULL,
  days_outstanding INTEGER NOT NULL,
  submitted_on TEXT NOT NULL,
  requires_action TEXT NOT NULL,
  note TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auto_posted_claims (
  id TEXT PRIMARY KEY,
  patient_display TEXT NOT NULL,
  cdt_code TEXT NOT NULL,
  cdt_description TEXT NOT NULL,
  carrier TEXT NOT NULL,
  amount REAL NOT NULL,
  submitted_on TEXT NOT NULL,
  paid_on TEXT NOT NULL,
  days_to_payment INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS production_by_provider (
  provider_id TEXT PRIMARY KEY,
  provider_name TEXT NOT NULL,
  role TEXT NOT NULL,
  production REAL NOT NULL,
  procedure_count INTEGER NOT NULL,
  top_procedures TEXT NOT NULL  -- JSON
);

CREATE TABLE IF NOT EXISTS production_by_category (
  category TEXT PRIMARY KEY,
  amount REAL NOT NULL,
  pct_of_total REAL NOT NULL,
  procedure_count INTEGER NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS collections_by_source (
  source TEXT PRIMARY KEY,
  amount REAL NOT NULL,
  pct_of_total REAL NOT NULL,
  transaction_count INTEGER NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS collections_by_carrier (
  carrier TEXT PRIMARY KEY,
  collected REAL NOT NULL,
  outstanding REAL NOT NULL,
  avg_days_to_payment INTEGER NOT NULL,
  claim_count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS new_patient_records (
  id TEXT PRIMARY KEY,
  patient_display TEXT NOT NULL,
  date TEXT NOT NULL,
  source TEXT NOT NULL,
  referred_by TEXT,
  insurance_carrier TEXT NOT NULL,
  treatment_accepted INTEGER NOT NULL,
  first_visit_production REAL NOT NULL,
  scheduled_next_visit INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS hygiene_recall_patients (
  id TEXT PRIMARY KEY,
  patient_display TEXT NOT NULL,
  last_visit TEXT NOT NULL,
  months_overdue INTEGER NOT NULL,
  carrier TEXT NOT NULL,
  remaining_benefits REAL NOT NULL,
  recall_status TEXT NOT NULL,
  assigned_hygienist TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  on_hand INTEGER NOT NULL,
  par INTEGER NOT NULL,
  reorder_point INTEGER NOT NULL,
  vendor TEXT NOT NULL,
  unit_cost REAL NOT NULL,
  expected_consumption_7d INTEGER NOT NULL,
  days_to_expire INTEGER,
  lot_number TEXT
);

CREATE TABLE IF NOT EXISTS payroll_periods (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL,
  total_gross REAL NOT NULL,
  total_net REAL NOT NULL,
  total_pay REAL NOT NULL,
  payroll_pct_of_production REAL NOT NULL,
  industry_benchmark_low REAL NOT NULL,
  industry_benchmark_high REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS payroll_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  role TEXT NOT NULL,
  hours_worked REAL NOT NULL,
  gross_production REAL NOT NULL,
  net_collections REAL NOT NULL,
  lab_fees REAL NOT NULL,
  contract_terms_label TEXT NOT NULL,
  calc_explanation TEXT NOT NULL,
  computed_pay REAL NOT NULL,
  benchmark_pct_of_production REAL NOT NULL,
  flags TEXT NOT NULL  -- JSON array
);

CREATE TABLE IF NOT EXISTS phone_calls (
  id TEXT PRIMARY KEY,
  direction TEXT NOT NULL,
  patient_display TEXT NOT NULL,
  patient_first_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  transcript TEXT NOT NULL,             -- JSON
  post_call_actions TEXT NOT NULL,       -- JSON array
  recovered_value REAL
);

CREATE TABLE IF NOT EXISTS monthly_close (
  month TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  net_income REAL NOT NULL,
  net_income_pct_of_revenue REAL NOT NULL,
  benchmark_range_low REAL NOT NULL,
  benchmark_range_high REAL NOT NULL,
  reconciliation_steps TEXT NOT NULL,   -- JSON
  pnl TEXT NOT NULL,                    -- JSON
  ar_snapshot TEXT NOT NULL,            -- JSON
  write_offs TEXT NOT NULL              -- JSON
);

CREATE TABLE IF NOT EXISTS production_trend (
  iso TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  production REAL NOT NULL,
  collections REAL NOT NULL,
  new_patients INTEGER NOT NULL,
  sort_order INTEGER NOT NULL
);

-- ── Operational tables ─────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  chat_opened_at TEXT,
  proactive_fired INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS session_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  ts TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('claim','claim-review','outreach-batch','payroll-run','purchase-order','report-package')),
  label TEXT NOT NULL,
  meta TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','approved-blocked','approved-cleared','rejected')),
  blocked_reason TEXT,
  payload TEXT NOT NULL,                -- JSON
  would_block INTEGER NOT NULL DEFAULT 0,
  would_block_reason TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  before TEXT,
  after TEXT,
  simulated INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,                -- JSON
  occurred_at TEXT NOT NULL,
  session_id TEXT
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  user_text TEXT NOT NULL,
  workflow TEXT,
  status TEXT NOT NULL,
  tool_calls TEXT NOT NULL,             -- JSON
  final_text TEXT,
  sources TEXT,                         -- JSON
  started_at TEXT NOT NULL,
  ended_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_session_messages_sid_ts ON session_messages(session_id, ts);
CREATE INDEX IF NOT EXISTS idx_approvals_session ON approvals(session_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_ts ON audit_log(ts);
`

db.exec(SCHEMA)

export function tableRowCounts(): Record<string, number> {
  const rows = rawDb
    .prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
    )
    .all() as Array<{ name: string }>
  const out: Record<string, number> = {}
  for (const { name } of rows) {
    const r = rawDb.prepare(`SELECT COUNT(*) as n FROM "${name}"`).get() as { n: number }
    out[name] = r.n
  }
  return out
}
