import type { Dataset, Delivery, DashboardFilters } from '../types.ts'
import {
  buildBuyerSummaries,
  buildDailySummary,
  buildFactorySummaries,
  buildFinancialSummary,
  buildLogisticsSummary,
  buildMonthlySummary,
  formatFilterSummary,
  getDeliveryQuantity,
  summarizeDeliveries,
} from './dataEngine.ts'
import { computeDepositLedger } from './depositLedger.ts'
import {
  formatDate,
  formatIdr,
  formatInteger,
  formatKgNumber,
  formatPct,
  formatQuantity,
  monthLabel,
} from './format.ts'

export type ReportType = 'daily' | 'monthly' | 'full'

export interface PdfReportConfig {
  type: ReportType
  /** YYYY-MM-DD, used by the daily report. */
  date?: string
  /** YYYY-MM, used by the monthly report. */
  month?: string
  /** Optional custom title. */
  title?: string
}

export interface PdfReportResult {
  filename: string
  pages: number
}

export interface PdfReportDocument {
  doc: Doc
  filename: string
  pages: number
  scope: ReportScope
}

/* ------------------------------------------------------------------ *
 * Build the PDF document (no download) — reusable and testable.
 * ------------------------------------------------------------------ */
export async function buildPdfDocument(
  dataset: Dataset,
  baseDeliveries: Delivery[],
  filters: DashboardFilters,
  config: PdfReportConfig,
): Promise<PdfReportDocument> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  doc.setProperties({
    title: pdfText(`${REPORT_TITLE} - ${config.type}`),
    subject: 'PKS Operations Report',
    author: COMPANY,
    creator: 'BBM PKS Operations Dashboard',
  })

  const scope = resolveScope(baseDeliveries, config)
  await buildReport(doc, dataset, filters, config, scope)

  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page)
    if (page > 1) drawRunningHeader(doc, scope, config.title?.trim() ?? '')
    drawFooter(doc, page, total, scope)
  }

  return { doc, filename: buildFilename(config), pages: total, scope }
}

/* ------------------------------------------------------------------ *
 * Palette — mirrors the dashboard design tokens.
 * ------------------------------------------------------------------ */
type RGB = [number, number, number]
const NAVY: RGB = [18, 35, 61]
const EMERALD: RGB = [23, 132, 97]
const EMERALD_LIGHT: RGB = [70, 181, 134]
const MUTED: RGB = [91, 107, 128]
const MUTED_2: RGB = [138, 151, 168]
const BORDER: RGB = [219, 230, 225]
const WHITE: RGB = [255, 255, 255]
const INK_SOFT: RGB = [51, 65, 85]
const RED: RGB = [212, 93, 117]
const AMBER: RGB = [245, 163, 74]

const COMPANY = 'PT BORNEO BERSINERGI MANDIRI'
const REPORT_TITLE = 'PKS OPERATIONS REPORT'
const GENERATED_FROM = 'Generated from BBM PKS Operations Dashboard'

const PAGE_W = 297
const PAGE_H = 210
const M = 12
const CONTENT_W = PAGE_W - M * 2

/** jsPDF standard fonts cover WinAnsi only — normalise the few glyphs we use. */
function pdfText(value: string | number | null | undefined): string {
  if (value == null) return ''
  return String(value)
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00b7/g, '|')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u00a0/g, ' ')
    .replace(/\u2026/g, '...')
}

function todayStamp(): string {
  const now = new Date()
  const date = now.toLocaleDateString('en-GB', { timeZone: 'Asia/Makassar' })
  const time = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Makassar',
  })
  return `${date} · ${time} WITA`
}

/* ------------------------------------------------------------------ *
 * Scope resolution — narrows the active filter set to the chosen period.
 * ------------------------------------------------------------------ */
interface ReportScope {
  deliveries: Delivery[]
  periodLabel: string
  reportTypeLabel: string
}

function resolveScope(baseDeliveries: Delivery[], config: PdfReportConfig): ReportScope {
  if (config.type === 'daily') {
    const date = config.date ?? ''
    const deliveries = date ? baseDeliveries.filter((d) => d.date === date) : []
    return {
      deliveries,
      periodLabel: date ? formatDate(date, 'long') : 'No date selected',
      reportTypeLabel: 'Daily Report',
    }
  }
  if (config.type === 'monthly') {
    const month = config.month ?? ''
    const deliveries = month ? baseDeliveries.filter((d) => d.month === month) : []
    return {
      deliveries,
      periodLabel: month ? monthLabel(month, 'long') : 'No month selected',
      reportTypeLabel: 'Monthly Report',
    }
  }
  const dates = baseDeliveries.map((d) => d.date).sort()
  const first = dates[0]
  const last = dates.at(-1)
  return {
    deliveries: baseDeliveries,
    periodLabel: first && last && first !== last ? `${formatDate(first)} - ${formatDate(last)}` : formatDate(first, 'long'),
    reportTypeLabel: 'Full Dashboard',
  }
}

/* ------------------------------------------------------------------ *
 * Drawing helpers
 * ------------------------------------------------------------------ */
type Doc = import('jspdf').jsPDF

function truncate(text: string, max: number): string {
  const value = pdfText(text)
  return value.length > max ? `${value.slice(0, max - 1)}…`.replace('…', '.') : value
}

function drawHeader(doc: Doc, scope: ReportScope, title: string) {
  doc.setFillColor(...NAVY)
  doc.rect(0, 0, PAGE_W, 21, 'F')
  doc.setFillColor(...EMERALD)
  doc.rect(0, 21, PAGE_W, 1.4, 'F')

  const hasLogo = (doc as Doc & { __bbmLogo?: string }).__bbmLogo
  let textX = M
  if (hasLogo) {
    try {
      doc.addImage(hasLogo, 'PNG', M, 4.2, 12.6, 12.6)
      textX = M + 16
    } catch {
      textX = M
    }
  } else {
    doc.setFillColor(...EMERALD)
    doc.circle(M + 6, 10.5, 6.4, 'F')
    doc.setTextColor(...WHITE)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('BBM', M + 6, 11.6, { align: 'center' })
    textX = M + 16
  }

  doc.setTextColor(...WHITE)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text(COMPANY, textX, 10)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(198, 226, 214)
  doc.text(pdfText(`${REPORT_TITLE}  |  ${scope.reportTypeLabel}`), textX, 15.6)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...WHITE)
  doc.text(pdfText(scope.periodLabel), PAGE_W - M, 9.5, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(198, 226, 214)
  doc.text(pdfText(`Generated ${todayStamp()}`), PAGE_W - M, 15, { align: 'right' })

  if (title) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(...MUTED)
    doc.text(pdfText(title), M, 27)
  }
}

function drawRunningHeader(doc: Doc, scope: ReportScope, title: string) {
  const h = 12
  doc.setFillColor(...NAVY)
  doc.rect(0, 0, PAGE_W, h, 'F')
  doc.setFillColor(...EMERALD)
  doc.rect(0, h, PAGE_W, 1, 'F')
  doc.setTextColor(...WHITE)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text(pdfText(title || `${REPORT_TITLE} - ${scope.reportTypeLabel}`), M, 7.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(198, 226, 214)
  doc.text(pdfText(scope.periodLabel), PAGE_W - M, 7.5, { align: 'right' })
}

function drawFooter(doc: Doc, page: number, total: number, scope: ReportScope) {
  const y = PAGE_H - 11
  doc.setDrawColor(...BORDER)
  doc.setLineWidth(0.3)
  doc.line(M, y - 2, PAGE_W - M, y - 2)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(...MUTED_2)
  doc.text(pdfText(`PT Borneo Bersinergi Mandiri  |  ${scope.periodLabel}`), M, y + 2.5)
  doc.text(pdfText(GENERATED_FROM), PAGE_W / 2, y + 2.5, { align: 'center' })
  doc.setTextColor(...MUTED)
  doc.setFont('helvetica', 'bold')
  doc.text(pdfText(`Page ${page} of ${total}`), PAGE_W - M, y + 2.5, { align: 'right' })
}

function sectionTitle(doc: Doc, text: string, y: number): number {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.setTextColor(...NAVY)
  doc.text(pdfText(text), M, y)
  doc.setDrawColor(...EMERALD)
  doc.setLineWidth(0.8)
  doc.line(M, y + 1.5, M + 18, y + 1.5)
  return y + 6
}

interface KpiCard {
  label: string
  value: string
  tone?: 'default' | 'positive' | 'negative' | 'warning'
}

function drawKpiCards(doc: Doc, cards: KpiCard[], startY: number, columns = 4): number {
  const gap = 5
  const cardW = (CONTENT_W - gap * (columns - 1)) / columns
  const cardH = 20
  let y = startY
  cards.forEach((card, index) => {
    if (index > 0 && index % columns === 0) y += cardH + gap
    const col = index % columns
    const x = M + col * (cardW + gap)
    doc.setFillColor(...WHITE)
    doc.setDrawColor(...BORDER)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD')
    doc.setFillColor(...EMERALD)
    doc.rect(x, y, 1.6, cardH, 'F')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(pdfText(card.label.toUpperCase()), x + 5, y + 6.5)

    let valueColor: RGB = NAVY
    if (card.tone === 'positive') valueColor = EMERALD
    else if (card.tone === 'negative') valueColor = RED
    else if (card.tone === 'warning') valueColor = AMBER
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...valueColor)
    const maxW = cardW - 8
    let size = 13
    while (doc.getTextWidth(pdfText(card.value)) > maxW && size > 7) {
      size -= 0.5
      doc.setFontSize(size)
    }
    doc.text(pdfText(card.value), x + 5, y + 15.5)
  })
  return y + cardH + gap
}

interface BarDatum {
  label: string
  value: number
}

function drawBarChart(
  doc: Doc,
  opts: { x: number; y: number; w: number; h: number; title: string; data: BarDatum[]; valueFormat: (v: number) => string },
): number {
  const { x, y, w, h, title, data, valueFormat } = opts
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...NAVY)
  doc.text(pdfText(title), x, y)

  const top = y + 5
  const baseY = top + (h - 5) - 6
  const chartH = baseY - top

  const limited = data.slice(0, 12)
  if (!limited.length || limited.every((d) => !d.value)) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED_2)
    doc.text('No data for this period', x + w / 2, top + chartH / 2, { align: 'center' })
    return h
  }

  const max = Math.max(...limited.map((d) => d.value), 0) || 1
  const slot = w / limited.length
  const barW = Math.min(slot - 2.5, 16)

  doc.setDrawColor(...BORDER)
  doc.setLineWidth(0.3)
  doc.line(x, baseY, x + w, baseY)

  limited.forEach((datum, index) => {
    const ratio = datum.value / max
    const bh = Math.max(ratio * chartH, datum.value > 0 ? 0.8 : 0)
    const bx = x + index * slot + (slot - barW) / 2
    const by = baseY - bh
    if (bh > 0) {
      doc.setFillColor(...EMERALD_LIGHT)
      doc.roundedRect(bx, by, barW, bh, 0.8, 0.8, 'F')
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(...NAVY)
    doc.text(pdfText(valueFormat(datum.value)), bx + barW / 2, by - 1.4, { align: 'center' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6)
    doc.setTextColor(...MUTED)
    doc.text(pdfText(truncate(datum.label, 9)), bx + barW / 2, baseY + 4, { align: 'center' })
  })
  return h
}

/* ------------------------------------------------------------------ *
 * Table helper (jspdf-autotable) — returns the final Y cursor.
 * ------------------------------------------------------------------ */
async function drawTable(
  doc: Doc,
  startY: number,
  head: string[],
  body: (string | number | null)[][],
  options: { title?: string; columnStyles?: Record<number, { halign?: 'left' | 'right' | 'center' }> } = {},
): Promise<number> {
  const { default: autoTable } = await import('jspdf-autotable')
  let y = startY
  if (options.title) y = sectionTitle(doc, options.title, y)

  if (!body.length) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED_2)
    doc.text('No records for the selected period', M, y)
    return y + 6
  }

  autoTable(doc, {
    startY: y,
    head: [head.map((h) => pdfText(h))],
    body: body.map((row) => row.map((cell) => pdfText(cell))),
    theme: 'striped',
    margin: { top: 18, right: M, bottom: 16, left: M },
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2,
      textColor: INK_SOFT,
      lineColor: BORDER,
      lineWidth: 0.1,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'left',
    },
    alternateRowStyles: { fillColor: [247, 250, 249] },
    columnStyles: options.columnStyles ?? {},
  })
  const finalY = (doc as Doc & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y
  return finalY + 6
}

/* ------------------------------------------------------------------ *
 * Logo loading (best effort; falls back to a vector monogram).
 * ------------------------------------------------------------------ */
async function loadLogo(doc: Doc): Promise<void> {
  try {
    const base = import.meta.env.BASE_URL ?? '/'
    const response = await fetch(`${base}bbm-logo.png`)
    if (!response.ok) return
    const blob = await response.blob()
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
    ;(doc as Doc & { __bbmLogo?: string }).__bbmLogo = dataUrl
  } catch {
    /* monogram fallback is used */
  }
}

/* ------------------------------------------------------------------ *
 * Report assembly
 * ------------------------------------------------------------------ */
async function buildReport(
  doc: Doc,
  dataset: Dataset,
  filters: DashboardFilters,
  config: PdfReportConfig,
  scope: ReportScope,
): Promise<void> {
  await loadLogo(doc)
  const title = config.title?.trim() || ''

  drawHeader(doc, scope, title)

  const deliveries = scope.deliveries
  const summary = summarizeDeliveries(dataset, deliveries)
  const factories = buildFactorySummaries(deliveries)
  const buyers = buildBuyerSummaries(deliveries)
  const logistics = buildLogisticsSummary(deliveries)
  const financial = buildFinancialSummary(dataset, deliveries, filters)
  const settlements = dataset.overloadingSettlements ?? []
  const ledger = computeDepositLedger(
    dataset.factoryTransactions.filter((t) => t.type === 'deposit'),
    deliveries,
    settlements,
  )

  let y = title ? 33 : 29

  /* Executive KPI summary */
  const kpiCards: KpiCard[] = [
    { label: 'Total PKS delivery', value: formatQuantity(summary.totalQuantityMt) },
    { label: 'Delivery transactions', value: formatInteger(summary.totalTrips) },
    { label: 'Active factories', value: formatInteger(summary.uniqueFactories) },
    { label: 'Active buyers', value: formatInteger(summary.uniqueBuyers) },
    { label: 'Monthly target', value: formatQuantity(summary.monthlyTargetMt) },
    { label: 'Target achievement', value: formatPct(summary.targetAchievementPct) },
    { label: 'Average per trip', value: formatQuantity(summary.averagePerTripMt) },
    {
      label: 'Deposit balance',
      value: formatQuantity(ledger.totals.availableBalanceMt),
      tone: ledger.totals.availableBalanceMt < 0 ? 'negative' : 'positive',
    },
  ]
  y = drawKpiCards(doc, kpiCards, y, 4) + 2

  /* Charts — chosen per report type */
  const chartTop = y
  if (config.type === 'monthly') {
    const daily = buildDailySummary(deliveries)
    const h1 = drawBarChart(doc, {
      x: M,
      y: chartTop,
      w: CONTENT_W,
      h: 44,
      title: 'Daily delivery trend',
      data: daily.map((d) => ({ label: formatDate(d.date), value: d.quantityMt })),
      valueFormat: (v) => formatKgNumber(v),
    })
    y = chartTop + h1 + 6
  } else if (config.type === 'full') {
    const monthly = buildMonthlySummary(deliveries, dataset.settings.monthlyTargetMt)
    const h1 = drawBarChart(doc, {
      x: M,
      y: chartTop,
      w: CONTENT_W,
      h: 44,
      title: 'Monthly delivery trend',
      data: monthly.map((m) => ({ label: m.label, value: m.quantityMt })),
      valueFormat: (v) => formatKgNumber(v),
    })
    y = chartTop + h1 + 6
  }

  const halfW = (CONTENT_W - 6) / 2
  const chartH = 44
  const factoryChart = drawBarChart(doc, {
    x: M,
    y,
    w: halfW,
    h: chartH,
    title: 'Factory performance (KG)',
    data: factories.map((f) => ({ label: f.factory, value: f.quantityMt })),
    valueFormat: (v) => formatKgNumber(v),
  })
  const buyerChart = drawBarChart(doc, {
    x: M + halfW + 6,
    y,
    w: halfW,
    h: chartH,
    title: 'Buyer distribution (KG)',
    data: buyers.map((b) => ({ label: b.buyer, value: b.quantityMt })),
    valueFormat: (v) => formatKgNumber(v),
  })
  y = y + Math.max(factoryChart, buyerChart) + 6

  /* Factory performance table */
  y = await drawTable(
    doc,
    y,
    ['#', 'Factory', 'Quantity', 'Trips', 'Buyers', 'Contribution', 'Avg / day', 'Last delivery'],
    factories.map((f, i) => [
      i + 1,
      f.factory,
      formatQuantity(f.quantityMt),
      formatInteger(f.trips),
      formatInteger(f.buyers),
      formatPct(f.contributionPct),
      formatQuantity(f.averageDailyMt),
      formatDate(f.lastDelivery),
    ]),
    {
      title: 'Factory performance',
      columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
    },
  )

  /* Buyer distribution table */
  y = await drawTable(
    doc,
    y,
    ['#', 'Buyer', 'Quantity', 'Trips', 'Factories', 'Contribution', 'Avg / trip', 'Last delivery'],
    buyers.map((b, i) => [
      i + 1,
      b.buyer,
      formatQuantity(b.quantityMt),
      formatInteger(b.trips),
      formatInteger(b.factories),
      formatPct(b.contributionPct),
      formatQuantity(b.averagePerTripMt),
      formatDate(b.lastDelivery),
    ]),
    {
      title: 'Buyer distribution',
      columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
    },
  )

  /* Factory deposit & overloading summary */
  y = await drawTable(
    doc,
    y,
    ['Factory', 'Gross deposits', 'Deliveries', 'Available', 'Overloading', 'Outstanding'],
    ledger.factories.map((f) => [
      f.factory,
      formatQuantity(f.grossDepositsMt),
      formatQuantity(f.deliveriesMt),
      formatQuantity(f.availableBalanceMt),
      formatQuantity(f.totalOverloadingMt),
      formatQuantity(f.outstandingOverloadingMt),
    ]),
    {
      title: 'Factory deposit & overloading summary',
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    },
  )

  /* Financial + logistics summaries (full dashboard only, keeps daily/monthly focused) */
  if (config.type === 'full') {
    y = await drawTable(
      doc,
      y,
      ['Metric', 'Value'],
      [
        ['Purchase value (incl. PPN)', formatIdr(financial.purchaseValueIdr)],
        ['Purchase quantity', formatQuantity(financial.purchaseQuantityMt)],
        ['Weighted purchase cost / KG', financial.weightedPurchaseCostPerMt != null ? formatIdr(financial.weightedPurchaseCostPerMt / 1000) : '—'],
        ['Sales value', formatIdr(financial.salesValueIdr)],
        ['Sales price coverage', formatPct(financial.salesCoveragePct)],
        ['Gross profit', financial.grossProfitIdr != null ? formatIdr(financial.grossProfitIdr) : '—'],
        ['Trucking expense', formatIdr(financial.truckingExpenseIdr)],
        ['Operational expense', formatIdr(financial.operationalExpenseIdr)],
        ['Net profit', financial.netProfitIdr != null ? formatIdr(financial.netProfitIdr) : '—'],
      ],
      { title: 'Financial summary' },
    )

    y = await drawTable(
      doc,
      y,
      ['Metric', 'Value'],
      [
        ['Trucking trips', formatInteger(logistics.trips)],
        ['Transported quantity', formatQuantity(logistics.quantityMt)],
        ['Average quantity / trip', formatQuantity(logistics.averageMtPerTrip)],
        ['Unique truck plates', formatInteger(logistics.uniqueTrucks)],
        ['Largest trip', formatQuantity(logistics.maxTripMt)],
        ['Smallest trip', formatQuantity(logistics.minTripMt)],
      ],
      { title: 'Logistics summary' },
    )
  }

  /* Delivery recap — full dashboard includes the complete record list */
  if (config.type === 'full' && deliveries.length) {
    y = await drawTable(
      doc,
      y,
      ['Date', 'Factory', 'Buyer', 'Origin', 'Truck', 'Quantity', 'Status'],
      deliveries
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((d) => [
          formatDate(d.date),
          d.factory,
          d.buyer,
          d.origin,
          d.truckPlate,
          formatKgNumber(getDeliveryQuantity(d)),
          d.status,
        ]),
      {
        title: 'Delivery recap',
        columnStyles: { 5: { halign: 'right' } },
      },
    )
  }

  /* Footer filter context note (only when filters are active, full report) */
  if (config.type === 'full') {
    const filterText = formatFilterSummary(filters)
    if (filterText) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(...MUTED_2)
      const lines = doc.splitTextToSize(pdfText(`Active filters: ${filterText}`), CONTENT_W)
      doc.text(lines, M, Math.min(y + 2, PAGE_H - 22))
    }
  }
}

/* ------------------------------------------------------------------ *
 * Public entry point
 * ------------------------------------------------------------------ */
export async function generatePdfReport(
  dataset: Dataset,
  baseDeliveries: Delivery[],
  filters: DashboardFilters,
  config: PdfReportConfig,
): Promise<PdfReportResult> {
  const { doc, filename, pages } = await buildPdfDocument(dataset, baseDeliveries, filters, config)
  doc.save(filename)
  return { filename, pages }
}

function buildFilename(config: PdfReportConfig): string {
  if (config.type === 'daily') {
    return `BBM_PKS_Daily_Report_${config.date ?? 'latest'}.pdf`
  }
  if (config.type === 'monthly') {
    return `BBM_PKS_Monthly_Report_${config.month ?? 'latest'}.pdf`
  }
  return `BBM_PKS_Full_Dashboard_${new Date().toISOString().slice(0, 10)}.pdf`
}