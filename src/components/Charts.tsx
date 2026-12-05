import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ReactNode } from 'react'

/* ============================================================================
 * CHART PRIMITIVES — themed for Midnight Enterprise (Recharts).
 * ========================================================================== */

const AXIS = { fontSize: 11, fill: '#64748B' }
const GRID = 'rgba(38,54,77,0.55)'

export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
  unit = 'Kg',
}: {
  active?: boolean
  payload?: Array<{ value: number; name: string; color?: string }>
  label?: ReactNode
  formatter?: (value: number, name: string) => ReactNode
  unit?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line/70 bg-surface-raised/95 px-3 py-2 shadow-pop backdrop-blur">
      {label != null && <p className="mb-1 text-xs font-semibold text-ink">{label}</p>}
      {payload.map((entry, i) => (
        <p key={i} className="flex items-center gap-2 text-xs text-ink-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
          {formatter ? formatter(entry.value, entry.name) : `${entry.name}: ${entry.value.toLocaleString('en-US')} ${unit}`}
        </p>
      ))}
    </div>
  )
}

export function VolumeAreaChart({
  data,
  height = 260,
  valueKey = 'value',
  labelKey = 'label',
  color = '#14B8A6',
}: {
  data: Array<Record<string, unknown>>
  height?: number
  valueKey?: string
  labelKey?: string
  color?: string
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="volFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset={0} stopColor={color} stopOpacity={0.35} />
            <stop offset={1} stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={labelKey} tick={AXIS} tickLine={false} axisLine={false} minTickGap={20} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={48} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(148,163,184,0.2)' }} />
        <Area
          type="monotone"
          dataKey={valueKey}
          stroke={color}
          strokeWidth={2}
          fill="url(#volFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function RankingBarChart({
  data,
  height = 260,
  valueKey = 'value',
  labelKey = 'label',
  color = '#38BDF8',
}: {
  data: Array<Record<string, unknown>>
  height?: number
  valueKey?: string
  labelKey?: string
  color?: string
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey={labelKey}
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={90}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.06)' }} />
        <Bar dataKey={valueKey} fill={color} radius={[0, 6, 6, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  )
}

const DONUT_COLORS = ['#14B8A6', '#38BDF8', '#8B5CF6', '#F59E0B', '#F43F5E', '#10B981']

export function DonutChart({
  data,
  height = 240,
  valueKey = 'value',
}: {
  data: Array<Record<string, unknown>>
  height?: number
  valueKey?: string
  labelKey?: string
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
        <XAxis hide />
        <YAxis hide />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'transparent' }} />
        <Bar dataKey={valueKey} radius={[0, 0, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export { DONUT_COLORS }