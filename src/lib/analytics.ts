import type { Dataset, Delivery, FactoryTransaction } from '../types'
import { getDeliveryQuantity } from './deliveryQuantity'
import { computeDepositLedger } from './depositLedger'
import { summarizePud } from './pudEngine'
import { summarizeContainers, isActiveInMonth } from './containerEngine'

/* ============================================================================
 * ANALYTICS ENGINE — derived aggregations for the Executive Dashboard.
 * Pure functions only; the persisted source of truth stays the raw records.
 * ========================================================================== */

export interface DashboardScope {
  /** YYYY-MM */
  month: string
  factoryId?: string
  buyerId?: string
  originId?: string
}

export function deliveriesInMonth(deliveries: Delivery[], month: string): Delivery[] {
  if (!month) return deliveries
  return deliveries.filter((d) => d.month === month)
}

export function applyScope(deliveries: Delivery[], scope: DashboardScope): Delivery[] {
  return deliveries.filter((d) => {
    if (scope.factoryId && d.factoryId !== scope.factoryId) return false
    if (scope.buyerId && d.buyerId !== scope.buyerId) return false
    if (scope.originId && d.originId !== scope.originId) return false
    return true
  })
}

export function totalQuantityMt(deliveries: Delivery[]): number {
  return deliveries.reduce((sum, d) => sum + getDeliveryQuantity(d), 0)
}

/**
 * Trip count for stats: a multi-truck parent counts as one trip per truck entry;
 * a legacy single-truck record counts as one. The parent's combined quantity is
 * never added per-truck (deposit is deducted once), so totals stay exact.
 */
export function tripCount(deliveries: Delivery[]): number {
  return deliveries.reduce((sum, d) => sum + (d.trucks && d.trucks.length ? d.trucks.length : 1), 0)
}

export interface ExecutiveMetrics {
  totalQuantityMt: number
  totalTrips: number
  activeContainers: number
  completedContainers: number
  totalDepositsMt: number
  remainingDepositMt: number
  outstandingOverloadingMt: number
  factoryCount: number
  buyerCount: number
}

export function computeExecutiveMetrics(dataset: Dataset, scope: DashboardScope): ExecutiveMetrics {
  const scoped = applyScope(deliveriesInMonth(dataset.deliveries, scope.month), scope)
  const deposits = dataset.factoryTransactions.filter((t) => t.type === 'deposit')
  const ledger = computeDepositLedger(deposits, dataset.deliveries, dataset.overloadingSettlements)

  // Containers active in the selected month.
  const monthContainers = (dataset.containers ?? []).filter(
    (c) => isActiveInMonth(c, scope.month) && (!scope.factoryId || true),
  )
  const containerSummary = summarizeContainers(monthContainers)

  // PUD is reported separately and never touches deposit balances.
  void summarizePud(dataset.pudTransactions ?? [], dataset.pudPayments ?? [])

  return {
    totalQuantityMt: totalQuantityMt(scoped),
    totalTrips: tripCount(scoped),
    activeContainers: containerSummary.total - containerSummary.completed,
    completedContainers: containerSummary.completed,
    totalDepositsMt: ledger.totals.grossDepositsMt,
    remainingDepositMt: ledger.totals.availableBalanceMt,
    outstandingOverloadingMt: ledger.totals.outstandingOverloadingMt,
    factoryCount: new Set(scoped.map((d) => d.factoryId)).size,
    buyerCount: new Set(scoped.map((d) => d.buyerId)).size,
  }
}

export interface DailyPoint {
  label: string
  value: number
  [key: string]: string | number
}

export function dailyVolumeSeries(deliveries: Delivery[]): DailyPoint[] {
  const byDay = new Map<string, number>()
  for (const d of deliveries) {
    byDay.set(d.date, (byDay.get(d.date) ?? 0) + getDeliveryQuantity(d))
  }
  // Values are converted to KG for display (standard unit across the app).
  return [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([date, value]) => ({ label: date.slice(5), value: Number((value * 1000).toFixed(0)) }))
}

export interface RankPoint {
  label: string
  value: number
  [key: string]: string | number
}

export function factoryRanking(deliveries: Delivery[]): RankPoint[] {
  const byFactory = new Map<string, { name: string; value: number }>()
  for (const d of deliveries) {
    const cur = byFactory.get(d.factoryId) ?? { name: d.factory, value: 0 }
    cur.value += getDeliveryQuantity(d)
    byFactory.set(d.factoryId, cur)
  }
  return [...byFactory.values()]
    .map((f) => ({ label: f.name, value: Number((f.value * 1000).toFixed(0)) }))
    .sort((a, b) => b.value - a.value)
}

export function buyerDistribution(deliveries: Delivery[]): RankPoint[] {
  const byBuyer = new Map<string, { name: string; value: number }>()
  for (const d of deliveries) {
    const cur = byBuyer.get(d.buyerId) ?? { name: d.buyer, value: 0 }
    cur.value += getDeliveryQuantity(d)
    byBuyer.set(d.buyerId, cur)
  }
  return [...byBuyer.values()]
    .map((b) => ({ label: b.name, value: Number((b.value * 1000).toFixed(0)) }))
    .sort((a, b) => b.value - a.value)
}

/** Available months (YYYY-MM) present in the dataset, newest first. */
export function availableMonths(dataset: Dataset): string[] {
  const set = new Set<string>()
  for (const d of dataset.deliveries) if (d.month) set.add(d.month)
  for (const t of dataset.factoryTransactions) if (t.date) set.add(t.date.slice(0, 7))
  return [...set].sort((a, b) => (a < b ? 1 : -1))
}

export type { Delivery, FactoryTransaction }