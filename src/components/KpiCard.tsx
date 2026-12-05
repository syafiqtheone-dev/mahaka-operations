import clsx from 'clsx'
import type { LucideIcon } from 'lucide-react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'

/* ============================================================================
 * KPI CARD — sophisticated metric tile with optional trend + sparkline slot.
 * ========================================================================== */

export interface KpiCardProps {
  label: string
  value: ReactNode
  unit?: string
  icon?: LucideIcon
  trend?: number | null
  trendLabel?: string
  accent?: 'accent' | 'sky' | 'success' | 'warning' | 'danger' | 'violet'
  footer?: ReactNode
  className?: string
}

const ACCENTS: Record<NonNullable<KpiCardProps['accent']>, string> = {
  accent: 'text-accent bg-accent/12',
  sky: 'text-accent-sky bg-info-soft',
  success: 'text-success bg-success-soft',
  warning: 'text-warning bg-warning-soft',
  danger: 'text-danger bg-danger-soft',
  violet: 'text-violet bg-violet-soft',
}

export function KpiCard({
  label,
  value,
  unit,
  icon: Icon,
  trend,
  trendLabel,
  accent = 'accent',
  footer,
  className,
}: KpiCardProps) {
  const positive = typeof trend === 'number' && trend >= 0
  return (
    <div
      className={clsx(
        'card group relative flex flex-col gap-3 overflow-hidden p-5 transition-colors hover:border-line',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
        {Icon ? (
          <span className={clsx('grid h-9 w-9 place-items-center rounded-xl', ACCENTS[accent])}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        ) : null}
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className="font-display text-2xl font-extrabold tracking-tight text-ink tabular-nums">
          {value}
        </span>
        {unit ? <span className="text-sm font-medium text-ink-muted">{unit}</span> : null}
      </div>

      {typeof trend === 'number' ? (
        <div className="flex items-center gap-1.5 text-xs">
          <span
            className={clsx(
              'inline-flex items-center gap-0.5 font-semibold',
              positive ? 'text-success' : 'text-danger',
            )}
          >
            {positive ? (
              <ArrowUpRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" />
            )}
            {Math.abs(trend).toFixed(1)}%
          </span>
          {trendLabel ? <span className="text-ink-faint">{trendLabel}</span> : null}
        </div>
      ) : footer ? (
        <div className="text-xs text-ink-faint">{footer}</div>
      ) : null}
    </div>
  )
}