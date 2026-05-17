/**
 * settings.ts — runtime configuration loaded once from process.env.
 *
 * Honest about what is connected. If SARVAM_API_KEY is empty, the agent
 * runs in deterministic stub mode. Same for OPENAI_API_KEY. Both being
 * empty is fine — the demo is fully usable in stub mode.
 */

import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const apiRoot = path.resolve(here, '..')

export const settings = {
  port: Number(process.env.PORT ?? 8787),
  demoToken: process.env.DENTA_DEMO_TOKEN || 'demo-2026',
  dbPath: process.env.DENTA_DB_PATH || path.join(apiRoot, 'var', 'denta.sqlite'),
  reset: process.env.DENTA_RESET === '1',
  sarvamKey: (process.env.SARVAM_API_KEY || '').trim(),
  sarvamBase: (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').trim(),
  sarvamModel: (process.env.SARVAM_MODEL || 'sarvam-105b').trim(),
  openaiKey: (process.env.OPENAI_API_KEY || '').trim(),
  openaiModel: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
  buildSha: process.env.GIT_SHA || 'dev',
  startedAt: new Date().toISOString(),
} as const

export const apiRootPath = apiRoot

export function hasLiveModel(): boolean {
  return settings.openaiKey.length > 10 || settings.sarvamKey.length > 10
}

export function modelLabel(): string {
  if (settings.openaiKey.length > 10) return `openai:${settings.openaiModel}`
  if (settings.sarvamKey.length > 10) return `sarvam:${settings.sarvamModel}`
  return 'stub'
}
