import { useMemo } from 'react'
import {
  Boxes,
  Container as ContainerIcon,
  Factory,
  Landmark,
  Package,
  Truck,
  Users,
  Wallet,
} from 'lucide-react'
import type { Dataset } from '../types'
import { Card, CardHeader, Badge } from '../components/ui'
import { KpiCard } from '../components/KpiCard'
import { DonutChart, RankingBarChart, VolumeAreaChart } from '../components/Charts'
import {
  applyScope,
  availableMonths,
  buyerDistribution,
  computeExecutiveMetrics,
  dailyVolumeSeries,
  deliveriesInMonth,
  factoryRanking,
} from '../lib/analytics'
import { monthLabel } from '../lib/format'
import { formatKg, kg } from '../lib/helpers'

export function ExecutiveDashboard({
  dataset,
  month,
}: {
  dataset: Dataset
  month: string
}) {
  const scoped = useMemo(
    () => applyScope(deliveriesInMonth(dataset.deliveries, month), { month }),
    [dataset.deliveries, month],
  )

  const metrics = useMemo(() => computeExecutiveMetrics(dataset, { month }), [dataset, month])
  const daily = useMemo(() => dailyVolumeSeries(scoped), [scoped])
  const factories = useMemo(() => factoryRanking(scoped), [scoped])
  const buyers = useMemo(() => buyerDistribution(scoped), [scoped])
  const months = useMemo(() => availableMonths(dataset), [dataset])

  const recent = useMemo(
    () =>
      [...scoped]
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .slice(0, 6),
    [scoped],
  )

  return (
    <div className="space-y-5">
      {/* KPI grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Delivered"
          value={formatKg(metrics.totalQuantityMt)}
          unit="Kg"
          icon={Package}
          accent="accent"
          footer={`${metrics.totalTrips} truck trips`}
        />
        <KpiCard
          label="Active Containers"
          value={metrics.activeContainers}
          icon={ContainerIcon}
          accent="sky"
          footer={`${metrics.completedContainers} completed`}
        />
        <KpiCard
          label="Factory Deposits"
          value={formatKg(metrics.totalDepositsMt)}
          unit="Kg"
          icon={Landmark}
          accent="success"
          footer={`${kg(metrics.remainingDepositMt)} remaining`}
        />
        <KpiCard
          label="Outstanding Overloading"
          value={formatKg(metrics.outstandingOverloadingMt)}
          unit="Kg"
          icon={Boxes}
          accent="warning"
          footer="Pending settlement"
        />
      </div>

      {/* Secondary strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MiniStat icon={Truck} label="Truck Deliveries" value={metrics.totalTrips} />
        <MiniStat icon={Factory} label="Factories Active" value={metrics.factoryCount} />
        <MiniStat icon={Users} label="Buyers Served" value={metrics.buyerCount} />
        <MiniStat
          icon={Wallet}
          label="Deposit Balance"
          value={kg(metrics.remainingDepositMt)}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Daily Delivery Volume"
            subtitle={month ? `Operations · ${monthLabel(month)}` : 'All operations'}
            action={<Badge tone="accent" dot>Live</Badge>}
          />
          <div className="px-2 pb-4 pt-2">
            {daily.length ? (
              <VolumeAreaChart data={daily} />
            ) : (
              <ChartEmpty />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Buyer Distribution" subtitle="Share of delivered volume" />
          <div className="px-2 pb-4 pt-2">
            {buyers.length ? (
              <DonutChart data={buyers} />
            ) : (
              <ChartEmpty />
            )}
          </div>
          <div className="space-y-1.5 px-5 pb-5">
            {buyers.slice(0, 5).map((b, i) => (
              <div key={b.label} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-ink-muted">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: ['#14B8A6', '#38BDF8', '#8B5CF6', '#F59E0B', '#F43F5E'][i] }}
                  />
                  {b.label}
                </span>
                <span className="font-semibold tabular-nums text-ink">
                  {b.value.toLocaleString('en-US')} Kg
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Ranking + recent */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Factory Performance Ranking" subtitle="Delivered volume by factory" />
          <div className="px-2 pb-4 pt-2">
            {factories.length ? (
              <RankingBarChart data={factories.slice(0, 8)} />
            ) : (
              <ChartEmpty />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Recent Transactions" subtitle="Latest deliveries" />
          <div className="divide-y divide-line/40">
            {recent.length ? (
              recent.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{d.factory}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {d.truckPlate} · {d.date}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-accent">
                    {kg(d.quantityMt)}
                  </span>
                </div>
              ))
            ) : (
              <ChartEmpty />
            )}
          </div>
        </Card>
      </div>

      {months.length === 0 && (
        <p className="text-center text-xs text-ink-faint">No operational months recorded yet.</p>
      )}
    </div>
  )
}

function MiniStat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Truck
  label: string
  value: number | string
}) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/12 text-accent">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
        <p className="truncate font-display text-lg font-bold tabular-nums text-ink">{value}</p>
      </div>
    </div>
  )
}

function ChartEmpty() {
  return (
    <div className="flex h-[240px] items-center justify-center text-sm text-ink-faint">
      No data for this period
    </div>
  )
}