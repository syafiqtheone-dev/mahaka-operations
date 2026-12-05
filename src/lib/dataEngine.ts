import type {
  BuyerSummary,
  DashboardFilters,
  DailySummary,
  DataQualitySummary,
  Dataset,
  Delivery,
  FactorySummary,
  FinancialSummary,
  LogisticsSummary,
  MonthlySummary,
  WeeklySummary,
} from '../types'
import { daysBetween, percent, safeNumber, currentMonth } from './format.ts'
import { getDeliveryQuantity, getQuantityBasis } from './deliveryQuantity.ts'

export { getDeliveryQuantity, getQuantityBasis }

export const EMPTY_FILTERS: DashboardFilters = {
  from: '',
  to: '',
  year: '',
  month: '',
  week: '',
  factory: '',
  buyer: '',
  supplier: '',
}

function deliveryFingerprint(delivery: Delivery, includeReference: boolean) {
  return [
    delivery.date,
    delivery.factory,
    delivery.buyer,
    delivery.truckPlate,
    getDeliveryQuantity(delivery).toFixed(3),
    includeReference ? delivery.referenceNo : '',
  ]
    .join('|')
    .toLowerCase()
}

function inDateRange(date: string, from: string, to: string) {
  if (from && date < from) return false
  if (to && date > to) return false
  return true
}

export function filterDeliveries(dataset: Dataset, filters: DashboardFilters) {
  const week = filters.week.replace(/\D/g, '')
  return dataset.deliveries.filter((delivery) => {
    if (!inDateRange(delivery.date, filters.from, filters.to)) return false
    if (filters.year && String(delivery.year) !== filters.year) return false
    if (filters.month && delivery.month !== filters.month) return false
    if (week && String(delivery.week).padStart(2, '0') !== week.padStart(2, '0')) return false
    if (filters.factory && delivery.factory !== filters.factory) return false
    if (filters.buyer && delivery.buyer !== filters.buyer) return false
    if (filters.supplier && delivery.supplier !== filters.supplier) return false
    return true
  })
}

export function filterTransactions(dataset: Dataset, filters: DashboardFilters) {
  const factorySet = new Set(
    filterDeliveries(dataset, filters).map((delivery) => delivery.factory),
  )
  return dataset.factoryTransactions.filter((transaction) => {
    if (!inDateRange(transaction.date, filters.from, filters.to)) return false
    if (filters.year && !transaction.date.startsWith(filters.year)) return false
    if (filters.month && !transaction.date.startsWith(filters.month)) return false
    if (filters.factory && transaction.factory !== filters.factory) return false
    if (!factorySet.has(transaction.factory)) return false
    return true
  })
}

export function getFilterOptions(dataset: Dataset) {
  const months = [...new Set(dataset.deliveries.map((delivery) => delivery.month))].sort((a, b) =>
    b.localeCompare(a),
  )
  const years = [...new Set(dataset.deliveries.map((delivery) => String(delivery.year)))].sort((a, b) =>
    b.localeCompare(a),
  )
  const weeks = [...new Set(dataset.deliveries.map((delivery) => String(delivery.week)))].sort(
    (a, b) => Number(b) - Number(a),
  )
  return {
    months,
    years,
    weeks,
    factories: dataset.factories
      .filter((factory) => factory.status === 'active')
      .map((factory) => factory.name)
      .sort((a, b) => a.localeCompare(b)),
    buyers: dataset.buyers
      .filter((buyer) => buyer.status === 'active')
      .map((buyer) => buyer.name)
      .sort((a, b) => a.localeCompare(b)),
    suppliers: [...new Set(dataset.deliveries.map((delivery) => delivery.supplier))]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b)),
  }
}

export function getDefaultFilters(dataset: Dataset): DashboardFilters {
  // Default the dashboard to the current business month (Asia/Makassar).
  // This is a reporting filter only — no records are deleted or modified.
  void dataset
  return {
    ...EMPTY_FILTERS,
    month: currentMonth(),
  }
}

export function summarizeDeliveries(dataset: Dataset, deliveries: Delivery[]) {
  const totalQuantityMt = deliveries.reduce((sum, delivery) => sum + getDeliveryQuantity(delivery), 0)
  const totalTrips = deliveries.length
  const uniqueFactories = new Set(deliveries.map((delivery) => delivery.factory)).size
  const uniqueBuyers = new Set(deliveries.map((delivery) => delivery.buyer)).size
  const uniqueDates = new Set(deliveries.map((delivery) => delivery.date)).size
  const months = [...new Set(deliveries.map((delivery) => delivery.month))].sort()
  const monthlyTargetMt = dataset.settings.monthlyTargetMt * Math.max(1, months.length)
  const targetAchievementPct = percent(totalQuantityMt, monthlyTargetMt)
  const averagePerTripMt = totalTrips ? totalQuantityMt / totalTrips : 0
  const averagePerActiveDayMt = uniqueDates ? totalQuantityMt / uniqueDates : 0
  const latestDelivery = [...deliveries].sort((a, b) => b.date.localeCompare(a.date))[0]
  const factoryTotals = new Map<string, number>()
  const buyerTotals = new Map<string, number>()
  deliveries.forEach((delivery) => {
    const quantity = getDeliveryQuantity(delivery)
    factoryTotals.set(delivery.factory, (factoryTotals.get(delivery.factory) ?? 0) + quantity)
    buyerTotals.set(delivery.buyer, (buyerTotals.get(delivery.buyer) ?? 0) + quantity)
  })
  const topFactory = [...factoryTotals.entries()].sort((a, b) => b[1] - a[1])[0] ?? null
  const topBuyer = [...buyerTotals.entries()].sort((a, b) => b[1] - a[1])[0] ?? null
  const monthTotals = new Map<string, number>()
  deliveries.forEach((delivery) => {
    monthTotals.set(delivery.month, (monthTotals.get(delivery.month) ?? 0) + getDeliveryQuantity(delivery))
  })
  const sortedMonths = [...monthTotals.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  const latestMonth = sortedMonths.at(-1) ?? null
  const previousMonth = sortedMonths.at(-2) ?? null
  const momGrowthPct =
    latestMonth && previousMonth && previousMonth[1] > 0
      ? ((latestMonth[1] - previousMonth[1]) / previousMonth[1]) * 100
      : null
  const firstDate = deliveries.map((delivery) => delivery.date).sort()[0] ?? ''
  const lastDate = latestDelivery?.date ?? ''
  const periodDays = firstDate && lastDate ? daysBetween(firstDate, lastDate) : 0
  return {
    totalQuantityMt,
    totalTrips,
    uniqueFactories,
    uniqueBuyers,
    uniqueDates,
    months,
    monthlyTargetMt,
    targetAchievementPct,
    averagePerTripMt,
    averagePerActiveDayMt,
    latestDelivery,
    firstDate,
    lastDate,
    periodDays,
    topFactory,
    topBuyer,
    latestMonth,
    previousMonth,
    momGrowthPct,
    targetRemainingMt: Math.max(0, monthlyTargetMt - totalQuantityMt),
    factoryCount: factoryTotals.size,
    buyerCount: buyerTotals.size,
  }
}

export function buildDailySummary(deliveries: Delivery[]): DailySummary[] {
  const map = new Map<string, { quantityMt: number; trips: number }>()
  deliveries.forEach((delivery) => {
    const current = map.get(delivery.date) ?? { quantityMt: 0, trips: 0 }
    current.quantityMt += getDeliveryQuantity(delivery)
    current.trips += 1
    map.set(delivery.date, current)
  })
  let cumulative = 0
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => {
      cumulative += value.quantityMt
      return { date, quantityMt: value.quantityMt, trips: value.trips, cumulativeMt: cumulative }
    })
}

export function buildWeeklySummary(deliveries: Delivery[], monthlyTargetMt: number): WeeklySummary[] {
  const map = new Map<number, { quantityMt: number; trips: number }>()
  deliveries.forEach((delivery) => {
    const current = map.get(delivery.week) ?? { quantityMt: 0, trips: 0 }
    current.quantityMt += getDeliveryQuantity(delivery)
    current.trips += 1
    map.set(delivery.week, current)
  })
  const targetMt = monthlyTargetMt / 4
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([week, value]) => ({
      week,
      label: `W${String(week).padStart(2, '0')}`,
      quantityMt: value.quantityMt,
      trips: value.trips,
      targetMt,
      achievementPct: percent(value.quantityMt, targetMt),
    }))
}

/**
 * Fixed four-period weekly breakdown for a single reporting month.
 * Periods are day-of-month ranges (1-7, 8-14, 15-21, 22-end) and always
 * return exactly four entries, so the chart never shows ISO week numbers and
 * always renders four bars (zero-filled when a period has no deliveries).
 */
export function buildWeeklyPeriods(deliveries: Delivery[], monthlyTargetMt: number): WeeklySummary[] {
  const targetMt = monthlyTargetMt / 4
  const periods = [0, 0, 0, 0]
  const trips = [0, 0, 0, 0]
  deliveries.forEach((delivery) => {
    const day = Number(delivery.date.slice(8, 10))
    const index = Math.min(3, Math.floor((day - 1) / 7))
    periods[index] += getDeliveryQuantity(delivery)
    trips[index] += 1
  })
  return periods.map((quantityMt, index) => ({
    week: index + 1,
    label: `Week ${index + 1}`,
    quantityMt,
    trips: trips[index],
    targetMt,
    achievementPct: percent(quantityMt, targetMt),
  }))
}

export function buildMonthlySummary(deliveries: Delivery[], monthlyTargetMt: number): MonthlySummary[] {
  const map = new Map<string, { quantityMt: number; trips: number }>()
  deliveries.forEach((delivery) => {
    const current = map.get(delivery.month) ?? { quantityMt: 0, trips: 0 }
    current.quantityMt += getDeliveryQuantity(delivery)
    current.trips += 1
    map.set(delivery.month, current)
  })
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, value]) => ({
      month,
      label: month,
      quantityMt: value.quantityMt,
      trips: value.trips,
      targetMt: monthlyTargetMt,
      achievementPct: percent(value.quantityMt, monthlyTargetMt),
    }))
}

export function buildFactorySummaries(deliveries: Delivery[]): FactorySummary[] {
  const totalQuantity = deliveries.reduce((sum, delivery) => sum + getDeliveryQuantity(delivery), 0)
  const map = new Map<
    string,
    {
      quantityMt: number
      trips: number
      buyers: Set<string>
      dates: Set<string>
      lastDelivery: string
      buyerSplit: Map<string, number>
    }
  >()
  deliveries.forEach((delivery) => {
    const current =
      map.get(delivery.factory) ??
      {
        quantityMt: 0,
        trips: 0,
        buyers: new Set<string>(),
        dates: new Set<string>(),
        lastDelivery: '',
        buyerSplit: new Map<string, number>(),
      }
    const quantity = getDeliveryQuantity(delivery)
    current.quantityMt += quantity
    current.trips += 1
    current.buyers.add(delivery.buyer)
    current.dates.add(delivery.date)
    if (delivery.date > current.lastDelivery) current.lastDelivery = delivery.date
    current.buyerSplit.set(delivery.buyer, (current.buyerSplit.get(delivery.buyer) ?? 0) + quantity)
    map.set(delivery.factory, current)
  })
  return [...map.entries()]
    .map(([factory, value]) => ({
      factory,
      quantityMt: value.quantityMt,
      trips: value.trips,
      buyers: value.buyers.size,
      contributionPct: percent(value.quantityMt, totalQuantity),
      averageDailyMt: value.dates.size ? value.quantityMt / value.dates.size : 0,
      lastDelivery: value.lastDelivery,
      buyerSplit: [...value.buyerSplit.entries()]
        .map(([buyer, quantityMt]) => ({ buyer, quantityMt }))
        .sort((a, b) => b.quantityMt - a.quantityMt),
    }))
    .sort((a, b) => b.quantityMt - a.quantityMt)
}

export function buildBuyerSummaries(deliveries: Delivery[]): BuyerSummary[] {
  const totalQuantity = deliveries.reduce((sum, delivery) => sum + getDeliveryQuantity(delivery), 0)
  const map = new Map<
    string,
    {
      quantityMt: number
      trips: number
      factories: Set<string>
      lastDelivery: string
      factorySplit: Map<string, number>
    }
  >()
  deliveries.forEach((delivery) => {
    const current =
      map.get(delivery.buyer) ??
      {
        quantityMt: 0,
        trips: 0,
        factories: new Set<string>(),
        lastDelivery: '',
        factorySplit: new Map<string, number>(),
      }
    const quantity = getDeliveryQuantity(delivery)
    current.quantityMt += quantity
    current.trips += 1
    current.factories.add(delivery.factory)
    if (delivery.date > current.lastDelivery) current.lastDelivery = delivery.date
    current.factorySplit.set(delivery.factory, (current.factorySplit.get(delivery.factory) ?? 0) + quantity)
    map.set(delivery.buyer, current)
  })
  return [...map.entries()]
    .map(([buyer, value]) => ({
      buyer,
      quantityMt: value.quantityMt,
      trips: value.trips,
      factories: value.factories.size,
      contributionPct: percent(value.quantityMt, totalQuantity),
      averagePerTripMt: value.trips ? value.quantityMt / value.trips : 0,
      lastDelivery: value.lastDelivery,
      factorySplit: [...value.factorySplit.entries()]
        .map(([factory, quantityMt]) => ({ factory, quantityMt }))
        .sort((a, b) => b.quantityMt - a.quantityMt),
    }))
    .sort((a, b) => b.quantityMt - a.quantityMt)
}

export function buildDistributionMatrix(deliveries: Delivery[]) {
  const factories = [...new Set(deliveries.map((delivery) => delivery.factory))].sort((a, b) =>
    a.localeCompare(b),
  )
  const buyers = [...new Set(deliveries.map((delivery) => delivery.buyer))].sort((a, b) =>
    a.localeCompare(b),
  )
  const values = new Map<string, number>()
  deliveries.forEach((delivery) => {
    const key = `${delivery.factory}||${delivery.buyer}`
    values.set(key, (values.get(key) ?? 0) + getDeliveryQuantity(delivery))
  })
  const rows = factories.map((factory) => {
    const cells = buyers.map((buyer) => values.get(`${factory}||${buyer}`) ?? 0)
    return {
      factory,
      cells,
      total: cells.reduce((sum, value) => sum + value, 0),
    }
  })
  const columnTotals = buyers.map((_, index) =>
    rows.reduce((sum, row) => sum + row.cells[index], 0),
  )
  return {
    factories,
    buyers,
    rows,
    columnTotals,
    total: rows.reduce((sum, row) => sum + row.total, 0),
  }
}

export function buildLogisticsSummary(deliveries: Delivery[]): LogisticsSummary {
  const quantities = deliveries.map(getDeliveryQuantity)
  const totalQuantityMt = quantities.reduce((sum, quantity) => sum + quantity, 0)
  const trips = deliveries.length
  const truckMap = new Map<string, { quantityMt: number; trips: number }>()
  const originMap = new Map<string, { quantityMt: number; trips: number }>()
  let truckingCostIdr = 0
  let quantityWithTruckingCost = 0
  let truckingCostCount = 0
  deliveries.forEach((delivery) => {
    const quantity = getDeliveryQuantity(delivery)
    const truck = delivery.truckPlate || '—'
    const currentTruck = truckMap.get(truck) ?? { quantityMt: 0, trips: 0 }
    currentTruck.quantityMt += quantity
    currentTruck.trips += 1
    truckMap.set(truck, currentTruck)
    const origin = delivery.originCode || delivery.origin || '—'
    const currentOrigin = originMap.get(origin) ?? { quantityMt: 0, trips: 0 }
    currentOrigin.quantityMt += quantity
    currentOrigin.trips += 1
    originMap.set(origin, currentOrigin)
    if (delivery.truckingCostIdr != null) {
      truckingCostIdr += delivery.truckingCostIdr
      quantityWithTruckingCost += quantity
      truckingCostCount += 1
    }
  })
  const uniqueTrucks = [...truckMap.keys()].filter((truck) => truck && truck !== '—').length
  return {
    trips,
    quantityMt: totalQuantityMt,
    averageMtPerTrip: trips ? totalQuantityMt / trips : 0,
    uniqueTrucks,
    averageTripsPerTruck: uniqueTrucks ? trips / uniqueTrucks : 0,
    maxTripMt: quantities.length ? Math.max(...quantities) : 0,
    minTripMt: quantities.length ? Math.min(...quantities) : 0,
    truckingCostIdr,
    truckingCostCoveragePct: percent(truckingCostCount, trips),
    costPerMt:
      quantityWithTruckingCost > 0 ? truckingCostIdr / quantityWithTruckingCost : null,
    byOrigin: [...originMap.entries()]
      .map(([origin, value]) => ({ origin, ...value }))
      .sort((a, b) => b.quantityMt - a.quantityMt),
    byTruck: [...truckMap.entries()]
      .map(([truck, value]) => ({
        truck,
        ...value,
        averageMt: value.trips ? value.quantityMt / value.trips : 0,
      }))
      .sort((a, b) => b.quantityMt - a.quantityMt),
  }
}

export function buildFinancialSummary(
  dataset: Dataset,
  deliveries: Delivery[],
  filters: DashboardFilters,
): FinancialSummary {
  const totalQuantityMt = deliveries.reduce(
    (sum, delivery) => sum + getDeliveryQuantity(delivery),
    0,
  )
  const transactions = filterTransactions(dataset, filters).filter(
    (transaction) => transaction.type === 'deposit',
  )
  const purchaseQuantityMt = transactions.reduce(
    (sum, transaction) => sum + transaction.quantityMt,
    0,
  )
  const purchaseSubtotal = transactions.reduce(
    (sum, transaction) => sum + (transaction.subtotalIdr ?? 0),
    0,
  )
  const purchaseValueIdr = transactions.reduce(
    (sum, transaction) => sum + (transaction.totalAmountIdr ?? 0),
    0,
  )
  let salesValueIdr = 0
  let salesQuantityMt = 0
  let grossProfitIdr = 0
  let grossProfitQuantityMt = 0
  let truckingExpenseIdr = 0
  let operationalExpenseIdr = 0
  let completeNetProfitIdr = 0
  let completeSalesValueIdr = 0
  let completeCostQuantityMt = 0
  let completeCostDeliveries = 0
  deliveries.forEach((delivery) => {
    const quantity = getDeliveryQuantity(delivery)
    const salesPrice = delivery.salesPriceIdrPerMt
    const purchasePrice = delivery.purchasePriceIdrPerMt
    if (salesPrice != null && salesPrice > 0) {
      salesValueIdr += salesPrice * quantity
      salesQuantityMt += quantity
    }
    if (
      salesPrice != null &&
      salesPrice > 0 &&
      purchasePrice != null &&
      purchasePrice >= 0
    ) {
      grossProfitIdr += (salesPrice - purchasePrice) * quantity
      grossProfitQuantityMt += quantity
    }
    if (delivery.truckingCostIdr != null) truckingExpenseIdr += delivery.truckingCostIdr
    if (delivery.operationalCostIdr != null) {
      operationalExpenseIdr += delivery.operationalCostIdr
    }
    if (
      salesPrice != null &&
      salesPrice > 0 &&
      purchasePrice != null &&
      purchasePrice >= 0 &&
      delivery.truckingCostIdr != null &&
      delivery.operationalCostIdr != null
    ) {
      completeNetProfitIdr +=
        salesPrice * quantity -
        purchasePrice * quantity -
        delivery.truckingCostIdr -
        delivery.operationalCostIdr
      completeSalesValueIdr += salesPrice * quantity
      completeCostQuantityMt += quantity
      completeCostDeliveries += 1
    }
  })
  const pricedDeliveries = deliveries.filter(
    (delivery) => delivery.salesPriceIdrPerMt != null && delivery.salesPriceIdrPerMt > 0,
  ).length
  const salesCoveragePct = percent(salesQuantityMt, totalQuantityMt)
  const truckingCoveragePct = percent(
    deliveries.filter((delivery) => delivery.truckingCostIdr != null).length,
    deliveries.length,
  )
  const operationalCoveragePct = percent(
    deliveries.filter((delivery) => delivery.operationalCostIdr != null).length,
    deliveries.length,
  )
  return {
    purchaseValueIdr,
    purchaseQuantityMt,
    weightedPurchaseCostPerMt: purchaseQuantityMt ? purchaseSubtotal / purchaseQuantityMt : null,
    salesValueIdr,
    salesCoveragePct,
    grossProfitIdr: grossProfitQuantityMt ? grossProfitIdr : null,
    grossProfitPerMt: grossProfitQuantityMt ? grossProfitIdr / grossProfitQuantityMt : null,
    truckingExpenseIdr,
    truckingCoveragePct,
    operationalExpenseIdr,
    operationalCoveragePct,
    netProfitIdr: completeCostDeliveries ? completeNetProfitIdr : null,
    netProfitPerMt: completeCostQuantityMt ? completeNetProfitIdr / completeCostQuantityMt : null,
    profitMarginPct:
      completeCostDeliveries && completeSalesValueIdr
        ? (completeNetProfitIdr / completeSalesValueIdr) * 100
        : null,
    pricedDeliveries,
    totalDeliveries: deliveries.length,
    completeCostDeliveries,
  }
}

function quantile(values: number[], q: number) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const position = (sorted.length - 1) * q
  const base = Math.floor(position)
  const rest = position - base
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base])
  }
  return sorted[base]
}

export function buildDataQualitySummary(deliveries: Delivery[]): DataQualitySummary {
  const exactMap = new Map<string, string[]>()
  const potentialMap = new Map<string, string[]>()
  const missingBuyer: string[] = []
  const missingTruck: string[] = []
  const missingSupplier: string[] = []
  const missingFinancial: string[] = []
  const reconciliationIssues: string[] = []
  deliveries.forEach((delivery) => {
    const exactKey = deliveryFingerprint(delivery, true)
    const potentialKey = deliveryFingerprint(delivery, false)
    exactMap.set(exactKey, [...(exactMap.get(exactKey) ?? []), delivery.id])
    potentialMap.set(potentialKey, [...(potentialMap.get(potentialKey) ?? []), delivery.id])
    if (!delivery.buyer || delivery.buyer === 'Not decided') missingBuyer.push(delivery.id)
    if (!delivery.truckPlate || delivery.truckPlate === '—') missingTruck.push(delivery.id)
    if (!delivery.supplier) missingSupplier.push(delivery.id)
    if (
      delivery.salesPriceIdrPerMt == null ||
      delivery.truckingCostIdr == null ||
      delivery.operationalCostIdr == null
    ) {
      missingFinancial.push(delivery.id)
    }
    const accepted = delivery.acceptedQtyMt
    const received = delivery.receivedQtyMt
    const dispatched = delivery.dispatchedQtyMt
    const ordered = delivery.orderedQtyMt
    const values = [accepted, received, dispatched, ordered].filter(
      (value): value is number => value != null,
    )
    if (values.length > 1 && Math.max(...values) - Math.min(...values) > 0.001) {
      reconciliationIssues.push(delivery.id)
    }
  })
  const exactDuplicateGroups = [...exactMap.values()].filter((ids) => ids.length > 1)
  const potentialDuplicateGroups = [...potentialMap.values()].filter((ids) => ids.length > 1)
  const exactDuplicates = exactDuplicateGroups.reduce((sum, ids) => sum + ids.length - 1, 0)
  const quantities = deliveries.map(getDeliveryQuantity)
  const q1 = quantile(quantities, 0.25)
  const q3 = quantile(quantities, 0.75)
  const iqr = q3 - q1
  const lower = q1 - 1.5 * iqr
  const upper = q3 + 1.5 * iqr
  const outliers = deliveries.filter((delivery) => {
    const quantity = getDeliveryQuantity(delivery)
    return quantity < lower || quantity > upper
  })
  const issues: DataQualitySummary['issues'] = []
  if (exactDuplicates > 0) {
    issues.push({
      id: 'exact-duplicates',
      type: 'Duplicate',
      severity: 'high',
      title: `${exactDuplicates} exact duplicate record${exactDuplicates === 1 ? '' : 's'}`,
      detail:
        'Records share date, factory, buyer, truck, quantity, and reference number. Review before deleting.',
      recordIds: exactDuplicateGroups.flat(),
    })
  }
  if (potentialDuplicateGroups.length > 0) {
    issues.push({
      id: 'potential-duplicates',
      type: 'Duplicate',
      severity: 'medium',
      title: `${potentialDuplicateGroups.length} potential duplicate group${
        potentialDuplicateGroups.length === 1 ? '' : 's'
      }`,
      detail:
        'Records share date, factory, buyer, truck, and quantity but have different references. They may be legitimate repeat trips.',
      recordIds: potentialDuplicateGroups.flat(),
    })
  }
  if (missingBuyer.length) {
    issues.push({
      id: 'missing-buyer',
      type: 'Completeness',
      severity: 'high',
      title: `${missingBuyer.length} record${missingBuyer.length === 1 ? '' : 's'} without a buyer`,
      detail: 'Buyer is required for buyer analysis and distribution matrices.',
      recordIds: missingBuyer,
    })
  }
  if (missingTruck.length) {
    issues.push({
      id: 'missing-truck',
      type: 'Completeness',
      severity: 'medium',
      title: `${missingTruck.length} record${missingTruck.length === 1 ? '' : 's'} without a truck plate`,
      detail: 'Truck plate is required for logistics analysis and trip-level auditing.',
      recordIds: missingTruck,
    })
  }
  if (missingSupplier.length) {
    issues.push({
      id: 'missing-supplier',
      type: 'Completeness',
      severity: 'low',
      title: `${missingSupplier.length} record${missingSupplier.length === 1 ? '' : 's'} without a supplier`,
      detail: 'Supplier is optional until a separate supplier master is imported.',
      recordIds: missingSupplier,
    })
  }
  if (missingFinancial.length) {
    issues.push({
      id: 'missing-financial',
      type: 'Financial coverage',
      severity: 'low',
      title: `${missingFinancial.length} record${missingFinancial.length === 1 ? '' : 's'} without complete financial data`,
      detail:
        'Sales price, trucking cost, and operational cost are blank. No profit or margin is inferred.',
      recordIds: missingFinancial,
    })
  }
  if (outliers.length) {
    issues.push({
      id: 'quantity-outliers',
      type: 'Outlier',
      severity: 'low',
      title: `${outliers.length} quantity outlier${outliers.length === 1 ? '' : 's'}`,
      detail: `Values outside ${(lower * 1000).toFixed(0)}–${(upper * 1000).toFixed(
        0,
      )} KG using the 1.5 × IQR rule. Outliers are retained and flagged, not removed.`,
      recordIds: outliers.map((delivery) => delivery.id),
    })
  }
  if (reconciliationIssues.length) {
    issues.push({
      id: 'quantity-reconciliation',
      type: 'Reconciliation',
      severity: 'high',
      title: `${reconciliationIssues.length} quantity basis mismatch${
        reconciliationIssues.length === 1 ? '' : 'es'
      }`,
      detail:
        'Accepted, received, dispatched, and ordered quantities differ. Analytics use accepted quantity first, then received, dispatched, and ordered.',
      recordIds: reconciliationIssues,
    })
  }
  let score = 100
  score -= Math.min(20, exactDuplicates * 4)
  score -= Math.min(10, potentialDuplicateGroups.length * 2)
  score -= Math.min(15, missingBuyer.length * 3)
  score -= Math.min(10, missingTruck.length * 2)
  score -= Math.min(8, outliers.length)
  score -= Math.min(20, reconciliationIssues.length * 5)
  score -= Math.min(5, missingFinancial.length * 0.1)
  score = Math.max(0, Math.min(100, score))
  return {
    totalRecords: deliveries.length,
    exactDuplicates,
    potentialDuplicates: potentialDuplicateGroups.length,
    missingBuyer: missingBuyer.length,
    missingTruck: missingTruck.length,
    missingSupplier: missingSupplier.length,
    missingFinancial: missingFinancial.length,
    quantityOutliers: outliers.length,
    reconciliationIssues: reconciliationIssues.length,
    qualityScore: score,
    issues,
  }
}

export function getPreviousMonth(month: string) {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, monthNumber - 2, 1))
  return date.toISOString().slice(0, 7)
}

export function getMonthProgress(month: string, today = new Date()) {
  const [year, monthNumber] = month.split('-').map(Number)
  const start = new Date(Date.UTC(year, monthNumber - 1, 1))
  const end = new Date(Date.UTC(year, monthNumber, 0))
  const now = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  )
  if (now < start) return 0
  if (now > end) return 100
  return ((now.getTime() - start.getTime()) / (end.getTime() - start.getTime())) * 100
}

export function formatFilterSummary(filters: DashboardFilters) {
  const parts = [
    filters.from && filters.to ? `${filters.from} → ${filters.to}` : '',
    filters.week ? `Week ${filters.week}` : '',
    filters.factory ? `Factory: ${filters.factory}` : '',
    filters.buyer ? `Buyer: ${filters.buyer}` : '',
    filters.supplier ? `Supplier: ${filters.supplier}` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'All records'
}

export function sumQuantity(deliveries: Delivery[]) {
  return deliveries.reduce((sum, delivery) => sum + getDeliveryQuantity(delivery), 0)
}

export function sortDeliveries(deliveries: Delivery[], key: keyof Delivery, direction: 'asc' | 'desc') {
  return [...deliveries].sort((a, b) => {
    const left = safeNumber(a[key])
    const right = safeNumber(b[key])
    if (typeof left === 'number' && typeof right === 'number') {
      return direction === 'asc' ? left - right : right - left
    }
    return direction === 'asc'
      ? String(a[key]).localeCompare(String(b[key]))
      : String(b[key]).localeCompare(String(a[key]))
  })
}