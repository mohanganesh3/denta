/**
 * ProductionTrend.tsx — 14-day net production trend.
 * Recharts area/line, clean and restrained.
 */

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { productionTrend, formatCurrency } from '@/data/practice'

export function ProductionTrend() {
  // Drop partial "today" data point for cleaner line; mark it visually via a reference
  const data = productionTrend.slice(0, -1).map(p => ({
    name: p.date,
    production: p.production,
  }))

  const total = data.reduce((s, p) => s + p.production, 0)
  const avg = Math.round(total / data.length)

  return (
    <div
      className="p-5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className="flex items-baseline justify-between mb-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--color-ink)]">
            Production trend
          </h2>
          <p className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
            Last 14 days · from Dentrix procedures, joined to QuickBooks revenue
          </p>
        </div>
        <div className="text-right">
          <div className="text-[11px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)]">
            daily avg
          </div>
          <div className="font-display font-semibold text-[16px] text-[var(--color-ink)] tabular">
            {formatCurrency(avg)}
          </div>
        </div>
      </div>

      <div style={{ height: 180 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="prod-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-ink)" stopOpacity={0.12} />
                <stop offset="100%" stopColor="var(--color-ink)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              interval={1}
              tick={{ fontSize: 10 }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickFormatter={v => '$' + Math.round(v / 1000) + 'k'}
              width={40}
              tick={{ fontSize: 10 }}
            />
            <Tooltip
              cursor={{ stroke: 'var(--color-hairline-strong)', strokeWidth: 1 }}
              formatter={(value: number) => [formatCurrency(value), 'Production']}
            />
            <Area
              type="monotone"
              dataKey="production"
              stroke="var(--color-ink)"
              strokeWidth={1.5}
              fill="url(#prod-grad)"
              dot={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
