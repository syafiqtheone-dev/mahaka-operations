import type { Workbook, Worksheet } from 'exceljs'
import type {
  DashboardFilters,
  DataQualitySummary,
  Dataset,
  Delivery,
  FactorySummary,
  BuyerSummary,
} from '../types'
import {
  buildBuyerSummaries,
  buildDataQualitySummary,
  buildDistributionMatrix,
  buildFactorySummaries,
  buildFinancialSummary,
  buildLogisticsSummary,
  formatFilterSummary,
  getDeliveryQuantity,
  summarizeDeliveries,
} from './dataEngine'
import { formatDate } from './format'

const kg = (value: number | null | undefined) => (value == null ? null : value * 1000)
const perKg = (value: number | null | undefined) => (value == null ? null : value / 1000)

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function csvCell(value: unknown) {
  if (value == null) return '""'
  return `"${String(value).replaceAll('"', '""')}"`
}

export function downloadCsv(filename: string, rows: unknown[][]) {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\n')
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename)
}

export function exportDeliveriesCsv(deliveries: Delivery[], filename = 'bbm-pks-deliveries.csv') {
  const headers = [
    'Date',
    'Week',
    'Month',
    'Factory',
    'Buyer',
    'Supplier',
    'Origin',
    'Destination',
    'Truck',
    'Quantity (KG)',
    'Ordered (KG)',
    'Dispatched (KG)',
    'Received (KG)',
    'Accepted (KG)',
    'Status',
    'Reference',
    'Delivery Code',
    'Sequence',
    'Purchase price (IDR/KG)',
    'Sales price (IDR/KG)',
    'Trucking cost (IDR)',
    'Operational cost (IDR)',
    'Notes',
  ]
  const rows = deliveries.map((delivery) => [
    delivery.date,
    delivery.week,
    delivery.month,
    delivery.factory,
    delivery.buyer,
    delivery.supplier,
    delivery.origin,
    delivery.destination,
    delivery.truckPlate,
    kg(getDeliveryQuantity(delivery)),
    kg(delivery.orderedQtyMt),
    kg(delivery.dispatchedQtyMt),
    kg(delivery.receivedQtyMt),
    kg(delivery.acceptedQtyMt),
    delivery.status,
    delivery.referenceNo,
    delivery.deliveryCode ?? '',
    delivery.sequenceNumber ?? '',
    perKg(delivery.purchasePriceIdrPerMt),
    perKg(delivery.salesPriceIdrPerMt),
    delivery.truckingCostIdr,
    delivery.operationalCostIdr,
    delivery.notes,
  ])
  downloadCsv(filename, [headers, ...rows])
}

export function exportDataQualityCsv(quality: DataQualitySummary, filename = 'bbm-pks-data-quality.csv') {
  const rows: unknown[][] = [
    ['Metric', 'Value'],
    ['Records', quality.totalRecords],
    ['Quality score', quality.qualityScore.toFixed(1)],
    ['Exact duplicates', quality.exactDuplicates],
    ['Potential duplicate groups', quality.potentialDuplicates],
    ['Missing buyer', quality.missingBuyer],
    ['Missing truck', quality.missingTruck],
    ['Missing supplier', quality.missingSupplier],
    ['Missing financial data', quality.missingFinancial],
    ['Quantity outliers', quality.quantityOutliers],
    ['Quantity basis mismatches', quality.reconciliationIssues],
    [],
    ['Issue', 'Severity', 'Title', 'Detail', 'Records'],
    ...quality.issues.map((issue) => [
      issue.type,
      issue.severity,
      issue.title,
      issue.detail,
      issue.recordIds.join('; '),
    ]),
  ]
  downloadCsv(filename, rows)
}

function addTitle(worksheet: Worksheet, title: string, subtitle: string) {
  worksheet.mergeCells(1, 1, 1, 8)
  const cell = worksheet.getCell(1, 1)
  cell.value = title
  cell.font = { name: 'Aptos Display', size: 18, bold: true, color: { argb: 'FF12233D' } }
  cell.alignment = { vertical: 'middle' }
  worksheet.getRow(1).height = 30
  worksheet.mergeCells(2, 1, 2, 8)
  const sub = worksheet.getCell(2, 1)
  sub.value = subtitle
  sub.font = { name: 'Aptos', size: 10, color: { argb: 'FF667085' } }
  worksheet.getRow(2).height = 18
}

function styleHeader(worksheet: Worksheet, rowNumber: number) {
  const row = worksheet.getRow(rowNumber)
  row.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF12233D' },
  }
  row.alignment = { vertical: 'middle' }
  row.height = 22
}

function autoWidth(worksheet: Worksheet, min = 10, max = 44) {
  worksheet.columns.forEach((column) => {
    let length = min
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      length = Math.max(length, String(cell.value ?? '').length + 2)
    })
    column.width = Math.min(max, length)
  })
}

function addTableSheet(
  workbook: Workbook,
  name: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: unknown[][],
) {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: 'frozen', ySplit: 4 }],
  })
  addTitle(sheet, title, subtitle)
  const headerRow = sheet.addRow([])
  headerRow.values = headers
  styleHeader(sheet, headerRow.number)
  rows.forEach((row) => {
    const added = sheet.addRow(row)
    added.font = { name: 'Aptos', size: 10 }
    added.alignment = { vertical: 'top', wrapText: false }
  })
  sheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4 + rows.length, column: headers.length },
  }
  autoWidth(sheet)
  return sheet
}

export async function exportWorkbook(
  dataset: Dataset,
  deliveries: Delivery[],
  filters: DashboardFilters,
) {
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'BBM PKS Business Intelligence'
  workbook.created = new Date()
  const summary = summarizeDeliveries(dataset, deliveries)
  const factories = buildFactorySummaries(deliveries)
  const buyers = buildBuyerSummaries(deliveries)
  const matrix = buildDistributionMatrix(deliveries)
  const logistics = buildLogisticsSummary(deliveries)
  const financial = buildFinancialSummary(dataset, deliveries, filters)
  const quality = buildDataQualitySummary(deliveries)
  const filterText = formatFilterSummary(filters)

  const summarySheet = workbook.addWorksheet('Executive Summary', {
    views: [{ showGridLines: false }],
  })
  summarySheet.columns = [
    { width: 34 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
  ]
  addTitle(
    summarySheet,
    'BBM | PKS Business Intelligence',
    `PT Borneo Bersinergi Mandiri · ${filterText}`,
  )
  summarySheet.addRow([])
  const metricRows = [
    ['Metric', 'Value'],
    ['Delivered quantity (KG)', kg(summary.totalQuantityMt)?.toFixed(0) ?? '—'],
    ['Delivery transactions', summary.totalTrips],
    ['Active factories in selection', summary.uniqueFactories],
    ['Active buyers in selection', summary.uniqueBuyers],
    ['Monthly target (KG)', kg(summary.monthlyTargetMt) ?? '—'],
    ['Target achievement (%)', summary.targetAchievementPct.toFixed(1)],
    ['Month-over-month growth (%)', summary.momGrowthPct?.toFixed(1) ?? 'Not available'],
    ['Average quantity per trip (KG)', kg(summary.averagePerTripMt)?.toFixed(0) ?? '—'],
    ['Data quality score', quality.qualityScore.toFixed(1)],
    ['Sales price coverage (%)', financial.salesCoveragePct.toFixed(1)],
    ['Trucking cost coverage (%)', financial.truckingCoveragePct.toFixed(1)],
  ]
  metricRows.forEach((row, index) => {
    const added = summarySheet.addRow(row)
    if (index === 0) styleHeader(summarySheet, added.number)
  })
  summarySheet.eachRow((row) => {
    row.font = row.font ?? { name: 'Aptos', size: 10 }
  })
  summarySheet.getColumn(1).font = { name: 'Aptos', size: 10, bold: true }

  addTableSheet(
    workbook,
    'Delivery Recap',
    'Delivery Recapitulation',
    `${filterText} · ${deliveries.length} records`,
    [
      'Date',
      'Week',
      'Month',
      'Factory',
      'Buyer',
      'Supplier',
      'Origin',
      'Destination',
      'Truck',
      'Quantity (KG)',
      'Ordered (KG)',
      'Dispatched (KG)',
      'Received (KG)',
      'Accepted (KG)',
      'Status',
      'Reference',
      'Delivery Code',
      'Sequence',
      'Purchase price (IDR/KG)',
      'Sales price (IDR/KG)',
      'Trucking cost (IDR)',
      'Operational cost (IDR)',
    ],
    deliveries.map((delivery) => [
      delivery.date,
      delivery.week,
      delivery.month,
      delivery.factory,
      delivery.buyer,
      delivery.supplier,
      delivery.origin,
      delivery.destination,
      delivery.truckPlate,
      kg(getDeliveryQuantity(delivery)),
      kg(delivery.orderedQtyMt),
      kg(delivery.dispatchedQtyMt),
      kg(delivery.receivedQtyMt),
      kg(delivery.acceptedQtyMt),
      delivery.status,
      delivery.referenceNo,
      delivery.deliveryCode ?? '',
      delivery.sequenceNumber ?? '',
      perKg(delivery.purchasePriceIdrPerMt),
      perKg(delivery.salesPriceIdrPerMt),
      delivery.truckingCostIdr,
      delivery.operationalCostIdr,
    ]),
  )

  addTableSheet(
    workbook,
    'Factory Analysis',
    'Factory Analysis',
    `${filterText} · quantity in KG`,
    ['Rank', 'Factory', 'Quantity (KG)', 'Trips', 'Buyers', 'Contribution (%)', 'Average daily (KG)', 'Last delivery', 'Buyer split'],
    factories.map((factory: FactorySummary, index) => [
      index + 1,
      factory.factory,
      kg(factory.quantityMt),
      factory.trips,
      factory.buyers,
      factory.contributionPct,
      kg(factory.averageDailyMt),
      factory.lastDelivery,
      factory.buyerSplit.map((item) => `${item.buyer}: ${kg(item.quantityMt)?.toFixed(0)} KG`).join('; '),
    ]),
  )

  addTableSheet(
    workbook,
    'Buyer Analysis',
    'Buyer Analysis',
    `${filterText} · quantity in KG`,
    ['Rank', 'Buyer', 'Quantity (KG)', 'Trips', 'Factories', 'Contribution (%)', 'Average per trip (KG)', 'Last delivery', 'Factory split'],
    buyers.map((buyer: BuyerSummary, index) => [
      index + 1,
      buyer.buyer,
      kg(buyer.quantityMt),
      buyer.trips,
      buyer.factories,
      buyer.contributionPct,
      kg(buyer.averagePerTripMt),
      buyer.lastDelivery,
      buyer.factorySplit.map((item) => `${item.factory}: ${kg(item.quantityMt)?.toFixed(0)} KG`).join('; '),
    ]),
  )

  addTableSheet(
    workbook,
    'Factory x Buyer',
    'Factory vs Buyer Distribution Matrix',
    `${filterText} · quantity in KG`,
    ['Factory', ...matrix.buyers, 'Total'],
    matrix.rows.map((row) => [
      row.factory,
      ...row.cells.map((cell) => kg(cell)),
      kg(row.total),
    ]),
  )

  addTableSheet(
    workbook,
    'Logistics',
    'Logistics Analysis',
    `${filterText} · cost fields are blank when not supplied`,
    ['Metric', 'Value'],
    [
      ['Trucking trips', logistics.trips],
      ['Transported quantity (KG)', kg(logistics.quantityMt)],
      ['Average quantity per trip (KG)', kg(logistics.averageMtPerTrip)],
      ['Unique truck plates', logistics.uniqueTrucks],
      ['Average trips per truck', logistics.averageTripsPerTruck],
      ['Largest trip (KG)', kg(logistics.maxTripMt)],
      ['Smallest trip (KG)', kg(logistics.minTripMt)],
      ['Trucking expense (IDR)', logistics.truckingCostIdr],
      ['Trucking cost coverage (%)', logistics.truckingCostCoveragePct],
      ['Trucking cost per KG (IDR)', perKg(logistics.costPerMt) ?? 'Not available'],
    ],
  )

  addTableSheet(
    workbook,
    'Financial',
    'Financial Analysis',
    `${filterText} · no missing values are inferred`,
    ['Metric', 'Value'],
    [
      ['Purchase value incl. PPN (IDR)', financial.purchaseValueIdr],
      ['Purchase quantity (KG)', kg(financial.purchaseQuantityMt)],
      ['Weighted purchase cost per KG (IDR, excl. PPN)', perKg(financial.weightedPurchaseCostPerMt) ?? 'Not available'],
      ['Sales value (IDR)', financial.salesValueIdr],
      ['Sales price coverage (%)', financial.salesCoveragePct],
      ['Gross profit (IDR)', financial.grossProfitIdr ?? 'Not available'],
      ['Gross profit per KG (IDR)', perKg(financial.grossProfitPerMt) ?? 'Not available'],
      ['Trucking expense (IDR)', financial.truckingExpenseIdr],
      ['Operational expense (IDR)', financial.operationalExpenseIdr],
      ['Net profit (IDR)', financial.netProfitIdr ?? 'Not available'],
      ['Net profit per KG (IDR)', perKg(financial.netProfitPerMt) ?? 'Not available'],
      ['Profit margin (%)', financial.profitMarginPct?.toFixed(1) ?? 'Not available'],
      ['Deliveries with sales price', financial.pricedDeliveries],
      ['Deliveries with complete cost data', financial.completeCostDeliveries],
    ],
  )

  addTableSheet(
    workbook,
    'Data Quality',
    'Data Quality Report',
    `${filterText} · quality score ${quality.qualityScore.toFixed(1)} / 100`,
    ['Issue', 'Severity', 'Title', 'Detail', 'Records'],
    quality.issues.map((issue) => [
      issue.type,
      issue.severity,
      issue.title,
      issue.detail,
      issue.recordIds.join('; '),
    ]),
  )

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `bbm-pks-bi-${new Date().toISOString().slice(0, 10)}.xlsx`,
  )
}

export function printReport() {
  window.print()
}

/** Thin aliases used by the Analytics module. */
export function exportCsv(
  filename: string,
  headers: string[],
  rows: unknown[][],
) {
  downloadCsv(filename, [headers, ...rows])
}

export const printView = printReport

export function exportDeliveryCsvWithDates(deliveries: Delivery[]) {
  exportDeliveriesCsv(deliveries, `bbm-pks-deliveries-${formatDate(deliveries[0]?.date)}-${formatDate(deliveries.at(-1)?.date)}.csv`)
}