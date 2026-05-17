/**
 * ClaimsPosted.tsx — Rich card for auto-posted claims.
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge } from '../primitives'
import { formatCurrency } from '@/lib/format'
import { api } from '@/lib/api/client'

interface PostedClaim {
  id: string
  patientDisplay: string
  cdtCode: string
  carrier: string
  billedAmount: number
  paidAmount: number
  postedOn: string
  daysToPayment: number
}

export function ClaimsPosted({ data }: { data?: any }) {
  const { data: fallback } = useQuery({
    queryKey: ['claims-auto-posted'],
    queryFn: () => api.get<PostedClaim[]>('/claims/auto-posted'),
    enabled: !data?.autoPostedClaims,
  })

  const claims: PostedClaim[] = data?.autoPostedClaims ?? fallback ?? []
  const totalPaid = claims.reduce((s: number, c: PostedClaim) => s + c.paidAmount, 0)
  const avgDays = claims.length > 0 ? Math.round(claims.reduce((s: number, c: PostedClaim) => s + c.daysToPayment, 0) / claims.length) : 0

  if (claims.length === 0) return null

  return (
    <AgentBubble variant="rich">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-medium">
              Auto-posted claims
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — clean claims that posted automatically
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              {claims.length} claims · {formatCurrency(totalPaid)} collected · avg {avgDays}d to payment
            </p>
          </div>
          <div className="flex gap-1"><SourceBadge source="Dentrix" /><SourceBadge source="QuickBooks" /></div>
        </div>
        <div className="overflow-x-auto max-h-[280px] overflow-y-auto">
          <table className="w-full text-[12px] min-w-[520px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b sticky top-0 bg-[var(--color-surface)]">
                <th className="px-4 py-2 font-medium">Patient</th>
                <th className="px-2 py-2 font-medium">Code</th>
                <th className="px-2 py-2 font-medium">Carrier</th>
                <th className="px-2 py-2 font-medium text-right">Paid</th>
                <th className="px-4 py-2 font-medium text-right">Days</th>
              </tr>
            </thead>
            <tbody>
              {claims.slice(0, 20).map((c: PostedClaim) => (
                <tr key={c.id} className="hairline-t">
                  <td className="px-4 py-1.5 text-[var(--color-ink)] font-medium">{c.patientDisplay}</td>
                  <td className="px-2 py-1.5 text-[var(--color-ink-muted)] tabular">{c.cdtCode}</td>
                  <td className="px-2 py-1.5 text-[var(--color-ink-muted)]">{c.carrier}</td>
                  <td className="px-2 py-1.5 text-right tabular text-[var(--color-ink)] font-medium">{formatCurrency(c.paidAmount)}</td>
                  <td className="px-4 py-1.5 text-right tabular text-[var(--color-ink-muted)]">{c.daysToPayment}d</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </AgentBubble>
  )
}
