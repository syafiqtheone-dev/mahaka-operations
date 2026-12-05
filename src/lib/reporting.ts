import type { Dataset, Delivery } from '../types'
import { getDeliveryQuantity } from './deliveryQuantity'
import { computeDepositLedger } from './depositLedger'
import { summarizePud } from './pudEngine'

/* ============================================================================
 * REPORTING ENGINE — reconciled aggregations for Analytics & Exports.
 * Every figure derives from the same source records the engines use, so a
 * report total always equals the dashboard total.
 * ========================================================================== */

export interface MonthlyPerformanceRow {
  month: string
  quantityMt: number
  trips: number
  depositsMt: number
  openingBalanceMt: number
  availableBalanceMt: number
  outstandingOverloadingMt: number
  pudQuantityKg: number
}

export function buildMonthlyPerformance(dataset: Dataset): MonthlyPerformanceRow[] {
  const ledger = computeDepositLedger(
    dataset.factoryTransactions,
    dataset.deliveries,
    dataset.overloadingSettlements,
  )
  const months = new Set<string>()
  for (const d of dataset.deliveries) months.add(d.month)
  for (const t of dataset.factoryTransactions) months.add(t.date.slice(0, 7))

  const pudByMonth = new Map<string, number>()
  for (const p of dataset.pudTransactions ?? []) {
    const m = p.date.slice(0, 7)
    pudByMonth.set(m, (pudByMonth.get(m) ?? 0) + p.quantityKg)
  }

  return [...months].sort().map((month) => {
    const deliveries = dataset.deliveries.filter((d) => d.month === month)
    const quantityMt = deliveries.reduce((s, d) => s + getDeliveryQuantity(d), 0)
    // Deposits posted in that month.
    const depositsMt = dataset.factoryTransactions
      .filter((t) => t.type === 'deposit' && t.date.slice(0, 7) === month)
      .reduce((s, t) => s + t.quantityMt, 0)
    // Opening/closing/overloading for the month come from the SAME unified
    // balance engine the dashboard uses, so a report row always reconciles.
    const monthRows = ledger.monthly.filter((m) => m.month === month)
    const openingMt = monthRows.reduce((s, m) => s + m.openingMt, 0)
    const closingMt = monthRows.reduce((s, m) => s + m.closingMt, 0)
    const outstandingOverloadingMt = ledger.overloading
      .filter((e) => e.date.slice(0, 7) === month)
      .reduce((s, e) => s + e.remainingQuantityMt, 0)
    return {
      month,
      quantityMt: Number(quantityMt.toFixed(2)),
      trips: deliveries.length,
      depositsMt: Number(depositsMt.toFixed(2)),
      openingBalanceMt: Number(openingMt.toFixed(2)),
      availableBalanceMt: Number(closingMt.toFixed(2)),
      outstandingOverloadingMt: Number(outstandingOverloadingMt.toFixed(2)),
      pudQuantityKg: pudByMonth.get(month) ?? 0,
    }
  })
}

export interface FactoryReportRow {
  id: string
  factory: string
  trips: number
  quantityMt: number
  depositsMt: number
  availableBalanceMt: number
  outstandingOverloadingMt: number
  contributionPct: number
}

export function buildFactoryReport(dataset: Dataset, month?: string): FactoryReportRow[] {
  const scoped = month ? dataset.deliveries.filter((d) => d.month === month) : dataset.deliveries
  const ledger = computeDepositLedger(
    dataset.factoryTransactions,
    dataset.deliveries,
    dataset.overloadingSettlements,
  )
  const total = scoped.reduce((s, d) => s + getDeliveryQuantity(d), 0)

  const map = new Map<string, FactoryReportRow>()
  for (const d of scoped) {
    const row = map.get(d.factoryId) ?? {
      id: d.factoryId,
      factory: d.factory,
      trips: 0,
      quantityMt: 0,
      depositsMt: 0,
      availableBalanceMt: 0,
      outstandingOverloadingMt: 0,
      contributionPct: 0,
    }
    row.trips += 1
    row.quantityMt += getDeliveryQuantity(d)
    map.set(d.factoryId, row)
  }
  for (const [factoryId, row] of map) {
    const summary = ledger.factories.find((f) => f.factoryId === factoryId)
    row.quantityMt = Number(row.quantityMt.toFixed(2))
    row.depositsMt = summary?.grossDepositsMt ?? 0
    row.availableBalanceMt = summary?.availableBalanceMt ?? 0
    row.outstandingOverloadingMt = summary?.outstandingOverloadingMt ?? 0
    row.contributionPct = total > 0 ? Number(((row.quantityMt / total) * 100).toFixed(1)) : 0
  }
  return [...map.values()].sort((a, b) => b.quantityMt - a.quantityMt)
}

export interface BuyerReportRow {
  id: string
  buyer: string
  trips: number
  quantityMt: number
  contributionPct: number
}

export function buildBuyerReport(dataset: Dataset, month?: string): BuyerReportRow[] {
  const scoped = month ? dataset.deliveries.filter((d) => d.month === month) : dataset.deliveries
  const total = scoped.reduce((s, d) => s + getDeliveryQuantity(d), 0)
  const map = new Map<string, BuyerReportRow>()
  for (const d of scoped) {
    const row = map.get(d.buyerId) ?? { id: d.buyerId, buyer: d.buyer, trips: 0, quantityMt: 0, contributionPct: 0 }
    row.trips += 1
    row.quantityMt += getDeliveryQuantity(d)
    map.set(d.buyerId, row)
  }
  return [...map.values()]
    .map((r) => ({
      ...r,
      quantityMt: Number(r.quantityMt.toFixed(2)),
      contributionPct: total > 0 ? Number(((r.quantityMt / total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.quantityMt - a.quantityMt)
}

export interface ExecutiveReport {
  totalQuantityMt: number
  totalTrips: number
  totalDepositsMt: number
  availableBalanceMt: number
  outstandingOverloadingMt: number
  pudSummary: ReturnType<typeof summarizePud>
  factories: FactoryReportRow[]
  buyers: BuyerReportRow[]
  months: MonthlyPerformanceRow[]
}

export function buildExecutiveReport(dataset: Dataset, month?: string): ExecutiveReport {
  const scoped = month ? dataset.deliveries.filter((d) => d.month === month) : dataset.deliveries
  const ledger = computeDepositLedger(
    dataset.factoryTransactions,
    dataset.deliveries,
    dataset.overloadingSettlements,
  )
  const pud = summarizePud(
    month ? (dataset.pudTransactions ?? []).filter((p) => p.date.slice(0, 7) === month) : dataset.pudTransactions ?? [],
    dataset.pudPayments ?? [],
  )
  return {
    totalQuantityMt: Number(scoped.reduce((s, d) => s + getDeliveryQuantity(d), 0).toFixed(2)),
    totalTrips: scoped.length,
    totalDepositsMt: ledger.totals.grossDepositsMt,
    availableBalanceMt: ledger.totals.availableBalanceMt,
    outstandingOverloadingMt: ledger.totals.outstandingOverloadingMt,
    pudSummary: pud,
    factories: buildFactoryReport(dataset, month),
    buyers: buildBuyerReport(dataset, month),
    months: buildMonthlyPerformance(dataset),
  }
}

export function deliveriesForExport(dataset: Dataset, month?: string): Delivery[] {
  return month ? dataset.deliveries.filter((d) => d.month === month) : dataset.deliveries
}