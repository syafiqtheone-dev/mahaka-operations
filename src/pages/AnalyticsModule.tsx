import { useMemo, useState } from 'react'
import { BarChart3, Download, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import type { Dataset } from '../types'
import { Badge, Button, Card, CardHeader, Select } from '../components/ui'
import { DonutChart, RankingBarChart, VolumeAreaChart } from '../components/Charts'
import {
  applyScope,
  buyerDistribution,
  computeExecutiveMetrics,
  dailyVolumeSeries,
  deliveriesInMonth,
  factoryRanking,
  totalQuantityMt,
} from '../lib/analytics'
import { getDeliveryQuantity } from '../lib/deliveryQuantity'
import { computeDepositLedger } from '../lib/depositLedger'
import { summarizePud } from '../lib/pudEngine'
import { exportCsv, exportWorkbook, printView } from '../lib/exportData'
import { generatePdfReport } from '../lib/pdfReport'
import type { ReportType } from '../lib/pdfReport'
import { getDefaultFilters } from '../lib/dataEngine'
import { kg, monthKeyLabel } from '../lib/helpers'

export function AnalyticsModule({
  dataset,
  month,
  notify,
}: {
  dataset: Dataset
  month: string
  notify: (message: string, tone?: 'success' | 'error') => void
}) {
  const [reportType, setReportType] = useState<ReportType>('monthly')
  const [busy, setBusy] = useState(false)

  const scoped = useMemo(
    () => applyScope(deliveriesInMonth(dataset.deliveries, month), { month }),
    [dataset.deliveries, month],
  )
  const metrics = useMemo(() => computeExecutiveMetrics(dataset, { month }), [dataset, month])
  const daily = useMemo(() => dailyVolumeSeries(scoped), [scoped])
  const factories = useMemo(() => factoryRanking(scoped), [scoped])
  const buyers = useMemo(() => buyerDistribution(scoped), [scoped])
  const ledger = useMemo(
    () => computeDepositLedger(dataset.factoryTransactions, dataset.deliveries, dataset.overloadingSettlements),
    [dataset],
  )
  const pud = useMemo(
    () => summarizePud((dataset.pudTransactions ?? []).filter((t) => (month ? t.date.slice(0, 7) === month : true)), dataset.pudPayments ?? []),
    [dataset, month],
  )

  const deliveryRows = scoped.map((d) => [
    d.deliveryCode ?? d.referenceNo,
    d.date,
    d.factory,
    d.buyer,
    d.truckPlate,
    d.origin,
    d.destination,
    Number(getDeliveryQuantity(d).toFixed(3)),
  ])

  const exportExcel = async () => {
    setBusy(true)
    try {
      const filters = { ...getDefaultFilters(dataset), month }
      await exportWorkbook(dataset, scoped, filters)
      notify('Excel workbook exported')
    } catch {
      notify('Export failed', 'error')
    } finally {
      setBusy(false)
    }
  }

  const exportDeliveriesCsv = () => {
    exportCsv(
      `BBM-Deliveries-${month || 'all'}.csv`,
      ['Reference', 'Date', 'Factory', 'Buyer', 'Truck', 'Origin', 'Destination', 'Qty (MT)'],
      deliveryRows,
    )
    notify('CSV exported')
  }

  const exportPdf = async () => {
    setBusy(true)
    try {
      const filters = { ...getDefaultFilters(dataset), month }
      await generatePdfReport(dataset, scoped, filters, { type: reportType, month })
      notify('PDF report generated')
    } catch {
      notify('PDF generation failed', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Export toolbar */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/12 text-accent"><BarChart3 className="h-[18px] w-[18px]" /></span>
            <div>
              <p className="font-display text-sm font-bold text-ink">Reports & Exports</p>
              <p className="text-xs text-ink-muted">All figures reconciled from source records · {monthKeyLabel(month)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)} className="h-9 w-[190px] text-xs">
              <option value="daily">Daily Report</option>
              <option value="monthly">Monthly Report</option>
              <option value="full">Full Dashboard</option>
            </Select>
            <Button size="sm" variant="secondary" icon={<FileText className="h-4 w-4" />} loading={busy} onClick={exportPdf}>PDF</Button>
            <Button size="sm" variant="secondary" icon={<FileSpreadsheet className="h-4 w-4" />} loading={busy} onClick={exportExcel}>Excel</Button>
            <Button size="sm" variant="ghost" icon={<Download className="h-4 w-4" />} onClick={exportDeliveriesCsv}>CSV</Button>
            <Button size="sm" variant="ghost" icon={<Printer className="h-4 w-4" />} onClick={printView}>Print</Button>
          </div>
        </div>
      </Card>

      {/* KPI summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ReportStat label="Total Volume" value={kg(totalQuantityMt(scoped))} />
        <ReportStat label="Deliveries" value={String(scoped.length)} />
        <ReportStat label="Deposit Balance" value={kg(ledger.totals.availableBalanceMt)} />
        <ReportStat label="PUD Volume" value={kg(pud.totalQuantityKg / 1000)} />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Daily Delivery Volume" subtitle={monthKeyLabel(month)} action={<Badge tone="accent" dot>Live</Badge>} />
          <div className="px-2 pb-4 pt-2">{daily.length ? <VolumeAreaChart data={daily} /> : <ChartEmpty />}</div>
        </Card>
        <Card>
          <CardHeader title="Buyer Distribution" subtitle="Share of delivered volume" />
          <div className="px-2 pb-4 pt-2">{buyers.length ? <DonutChart data={buyers} /> : <ChartEmpty />}</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Factory Performance Ranking" subtitle="Delivered volume by factory" />
          <div className="px-2 pb-4 pt-2">{factories.length ? <RankingBarChart data={factories.slice(0, 8)} /> : <ChartEmpty />}</div>
        </Card>
        <Card>
          <CardHeader title="Operational Summary" subtitle="Period totals" />
          <div className="space-y-2 p-5 text-sm">
            <SummaryRow label="Total Delivered" value={kg(metrics.totalQuantityMt)} />
            <SummaryRow label="Truck Trips" value={String(metrics.totalTrips)} />
            <SummaryRow label="Active Containers" value={String(metrics.activeContainers)} />
            <SummaryRow label="Completed Containers" value={String(metrics.completedContainers)} />
            <SummaryRow label="Gross Deposits" value={kg(metrics.totalDepositsMt)} />
            <SummaryRow label="Outstanding Overloading" value={kg(metrics.outstandingOverloadingMt)} />
            <SummaryRow label="PUD Value" value={Math.round(pud.totalValueIdr).toLocaleString('id-ID')} />
          </div>
        </Card>
      </div>
    </div>
  )
}

function ReportStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">{value}</p>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-line/40 pb-2 last:border-0">
      <span className="text-ink-muted">{label}</span>
      <span className="font-semibold tabular-nums text-ink">{value}</span>
    </div>
  )
}

function ChartEmpty() {
  return <div className="flex h-[240px] items-center justify-center text-sm text-ink-faint">No data for this period</div>
}