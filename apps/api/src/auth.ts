/**
 * auth.ts — single-token demo guard. Every /api/* route except /api/health
 * and /api/voice/* (multipart, uses query token) requires the
 * X-Denta-Demo-Token header.
 */

import type { MiddlewareHandler } from 'hono'
import { settings } from './settings.ts'

export const requireDemoToken: MiddlewareHandler = async (c, next) => {
  // Allow CORS preflight without auth (the OPTIONS request never carries the
  // header in cross-origin form).
  if (c.req.method === 'OPTIONS') return next()

  const tokenHeader = c.req.header('X-Denta-Demo-Token') || c.req.header('x-denta-demo-token')
  const tokenQuery = c.req.query('token') // for SSE EventSource which can't set headers
  const token = tokenHeader || tokenQuery
  if (!token || token !== settings.demoToken) {
    return c.json({ error: 'unauthorized', message: 'Missing or invalid X-Denta-Demo-Token.' }, 401)
  }
  return next()
}
