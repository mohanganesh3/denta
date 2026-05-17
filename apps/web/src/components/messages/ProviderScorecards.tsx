/**
 * ProviderScorecards.tsx — Rich card showing provider performance.
 * Renders from `data` prop (agent pipeline) with API fallback.
 */
import { useQuery } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AgentBubble } from './Bubble'
import { Card, SourceBadge, BenchmarkLine } from '../primitives'
import { formatCurrency, formatPercent } from '@/lib/format'
import { api } from '@/lib/api/client'

interface Provider {
  id: string
  name: string
  role: string
  weeklyHours: number
  netProductionMTD: number
  examsMTD: number
  productionPerExam: number
  productionPerVisit: number
  payrollMTD: number
  payrollPctOfProduction: number
  payrollPctTarget: number
  note?: string
}

interface Benchmark {
  metric: string
  ourValue: number | string
  peerMedian: number | string
  topQuartile: number | string
  unit: string
}

export function ProviderScorecards({ data }: { data?: any }) {
  const { data: fallbackProviders } = useQuery({
    queryKey: ['providers'],
    queryFn: () => api.get<Provider[]>('/providers'),
    enabled: !data?.providers,
  })

  const { data: fallbackBenchmarks } = useQuery({
    queryKey: ['benchmarks'],
    queryFn: () => api.get<Benchmark[]>('/benchmarks'),
    enabled: !data?.benchmarks,
  })

  const providers: Provider[] = data?.providers ?? fallbackProviders ?? []
  const benchmarks: Benchmark[] = data?.benchmarks ?? fallbackBenchmarks ?? []

  if (providers.length === 0) return null

  const chartData = providers.map((p: Provider) => ({
    name: p.name.replace('Dr. ', 'Dr '),
    short: p.name.split(' ').slice(-1)[0],
    'Net Production per Exam': p.productionPerExam,
    'Production per Visit': p.productionPerVisit,
  }))

  const npeBench = benchmarks.find((b: Benchmark) => b.metric === 'Net Production per Exam')

  return (
    <AgentBubble variant="rich">
      {/* Chart */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 hairline-b">
          <div>
            <h3 className="text-[13px] font-medium">Provider scorecards</h3>
            <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
              Net Production per Exam vs Production per Visit · per provider
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <SourceBadge source="Dentrix" />
            <SourceBadge source="QuickBooks" />
          </div>
        </div>
        <div className="px-2 py-3" style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="short" axisLine={false} tickLine={false} />
              <YAxis
                axisLine={false}
                tickLine={false}
                tickFormatter={v => '$' + v}
                width={56}
              />
              <Tooltip cursor={{ fill: 'rgba(14,17,22,0.04)' }} />
              <Bar
                dataKey="Net Production per Exam"
                fill="var(--color-ink)"
                radius={[3, 3, 0, 0]}
                maxBarSize={30}
                isAnimationActive={false}
              />
              <Bar
                dataKey="Production per Visit"
                fill="var(--color-brand)"
                radius={[3, 3, 0, 0]}
                maxBarSize={30}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="px-4 py-2 hairline-t flex items-center gap-4 text-[11.5px] text-[var(--color-ink-muted)]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[var(--color-ink)]" />
            Net Production per Exam
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[var(--color-brand)]" />
            Production per Visit
          </span>
        </div>
      </Card>

      {/* Table — payroll cross-reference */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 hairline-b">
          <div>
            <h3 className="text-[13px] font-medium">
              Payroll % of production
              <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-tertiary)]">
                — salary cost vs. revenue earned
              </span>
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <SourceBadge source="Gusto" />
            <SourceBadge source="QuickBooks" />
          </div>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-[12.5px] min-w-[520px]">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-[0.05em] text-[var(--color-ink-tertiary)] hairline-b">
              <th className="px-4 py-2 font-medium">Provider</th>
              <th className="px-2 py-2 font-medium text-right">Hours</th>
              <th className="px-2 py-2 font-medium text-right">Net production</th>
              <th className="px-2 py-2 font-medium text-right">Payroll</th>
              <th className="px-4 py-2 font-medium text-right">Ratio / target</th>
            </tr>
          </thead>
          <tbody>
            {providers.map((p: Provider) => {
              const offTarget = p.payrollPctOfProduction > p.payrollPctTarget + 3
              return (
                <tr key={p.id} className="hairline-t">
                  <td className="px-4 py-2">
                    <div>
                      <div className="text-[var(--color-ink)] font-medium">{p.name}</div>
                      <div className="text-[11px] text-[var(--color-ink-tertiary)] tabular">
                        {p.role}
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                    {p.weeklyHours * 2}h
                  </td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink)] font-medium">
                    {formatCurrency(p.netProductionMTD)}
                  </td>
                  <td className="px-2 py-2 text-right tabular text-[var(--color-ink-muted)]">
                    {formatCurrency(p.payrollMTD)}
                  </td>
                  <td
                    className={
                      'px-4 py-2 text-right tabular font-medium ' +
                      (offTarget ? 'text-[var(--color-warning)]' : 'text-[var(--color-positive)]')
                    }
                  >
                    {formatPercent(p.payrollPctOfProduction)} / {formatPercent(p.payrollPctTarget, 0)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      </Card>

      {/* Benchmark */}
      {npeBench && (
        <div className="px-1">
          <BenchmarkLine
            label="Net Production per Exam · practice avg"
            ours={'$' + ((providers.reduce((s, p) => s + p.productionPerExam, 0) / providers.length) | 0)}
            peerMedian={'$' + npeBench.peerMedian}
            topQuartile={'$' + npeBench.topQuartile}
            tone="negative"
          />
        </div>
      )}

      <p className="text-[12.5px] text-[var(--color-ink-muted)] leading-snug px-1">
        Scorecards are a conversation-starter, not a performance judgment.
        The fix is in the schedule, not the provider.
      </p>
    </AgentBubble>
  )
}
