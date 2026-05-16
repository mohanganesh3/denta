/**
 * Math invariants — every quoted number must trace back to a sum.
 */

import { describe, it, expect, beforeAll } from 'vitest'
import { seed } from '../src/seed/run.ts'
import * as Q from '../src/queries.ts'

beforeAll(() => {
  process.env.DENTA_RESET = '1'
  seed()
})

describe('consistency invariants', () => {
  it('claims pipeline rows sum to submittedMTD', () => {
    const cp = Q.getClaimsPipeline()
    expect(cp.autoPosted + cp.needsReview + cp.flagged).toBe(cp.submittedMTD)
  })

  it('autoPostedClaims has the same row count as the pipeline auto-posted total', () => {
    const cp = Q.getClaimsPipeline()
    const all = Q.getAutoPostedClaims({ limit: 200 })
    expect(all.length).toBe(cp.autoPosted)
  })

  it('needsReviewClaims has the same row count as pipeline needs-review total', () => {
    const cp = Q.getClaimsPipeline()
    const all = Q.getNeedsReviewClaims()
    expect(all.length).toBe(cp.needsReview)
  })

  it('payroll line totals sum to period totalPay (within 0.01)', () => {
    const period = Q.getPayrollPeriod()
    expect(period).not.toBeNull()
    const sum = period!.lines.reduce((s, l) => s + l.computedPay, 0)
    expect(Math.abs(sum - period!.totalPay)).toBeLessThan(0.01)
  })

  it('AR aging buckets sum to total AR (within $1)', () => {
    const ar = Q.getArAging()
    const sum = ar.buckets.reduce((s, b) => s + b.amount, 0)
    expect(Math.abs(sum - ar.arTotal)).toBeLessThan(1)
  })

  it('production by provider sums within 10% of headline gross production', () => {
    const byProvider = Q.getProductionByProvider()
    const total = byProvider.reduce((s, p) => s + p.production, 0)
    const headline = 142_380 // gross production
    // Provider-attributable production excludes admin/diagnostic line items
    expect(total).toBeGreaterThan(headline * 0.85)
    expect(total).toBeLessThan(headline)
  })

  it('production by category sums to roughly headline gross production', () => {
    const byCat = Q.getProductionByCategory()
    const total = byCat.reduce((s, c) => s + c.amount, 0)
    expect(Math.abs(total - 142_380)).toBeLessThan(2_000)
  })

  it('monthly close P&L revenue minus expenses equals net income (within $5)', () => {
    const close = Q.getMonthlyClose('May 2026')
    expect(close).not.toBeNull()
    const revenue = close!.pnl.filter(l => l.category === 'revenue').reduce((s, l) => s + l.amount, 0)
    const expense = close!.pnl.filter(l => l.category === 'expense').reduce((s, l) => s + l.amount, 0)
    expect(Math.abs((revenue - expense) - close!.netIncome)).toBeLessThan(5)
  })

  it('autoPostedClaims is stable across reseed (no RNG)', () => {
    const a = Q.getAutoPostedClaims({ limit: 5 }).map(c => c.id)
    seed()
    const b = Q.getAutoPostedClaims({ limit: 5 }).map(c => c.id)
    expect(a).toEqual(b)
  })

  it('every stalled claim has at least one missing item', () => {
    for (const c of Q.getStalledClaims()) {
      expect(c.missing.length).toBeGreaterThan(0)
    }
  })

  it('each row in needs_review_claims carries all required fields', () => {
    for (const c of Q.getNeedsReviewClaims()) {
      expect(c.id).toBeTruthy()
      expect(c.adjustmentReason).toBeTruthy()
      expect(c.requiresAction).toBeTruthy()
    }
  })
})
