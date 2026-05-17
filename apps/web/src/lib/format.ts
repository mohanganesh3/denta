/**
 * format.ts — centralized formatting utilities.
 */

export function formatCurrency(n: number | undefined | null): string {
  if (n === undefined || n === null) return '$0'
  return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

export function formatPercent(n: number, decimals = 1): string {
  return n.toFixed(decimals) + '%'
}
