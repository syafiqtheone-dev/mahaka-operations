import type { PudPayment, PudTransaction } from '../types'

/**
 * ============================================================================
 * PUD (PAID UPON DELIVERY) PROCUREMENT ENGINE — pure, node-testable
 * ----------------------------------------------------------------------------
 * PUD is a third-party procurement ledger, fully independent from the Factory
 * Deposit / Overloading ledger. Nothing here reads or writes factory deposit
 * balances; PUD quantities and payments never affect deposit reconciliation.
 * ========================================================================== */

export function pudTotalValue(quantityKg: number, priceIdrPerKg: number): number {
  if (!Number.isFinite(quantityKg) || !Number.isFinite(priceIdrPerKg)) return 0
  return Math.round(quantityKg * priceIdrPerKg)
}

export function pudPaidAmount(transactionId: string, payments: PudPayment[]): number {
  return payments
    .filter((payment) => payment.transactionId === transactionId)
    .reduce((sum, payment) => sum + (Number.isFinite(payment.amountIdr) ? payment.amountIdr : 0), 0)
}

export function pudOutstanding(transaction: PudTransaction, payments: PudPayment[]): number {
  const paid = pudPaidAmount(transaction.id, payments)
  return Math.max(0, transaction.totalValueIdr - paid)
}

/** Derives payment status from recorded payments (never trusts the label alone). */
export function derivePudPaymentStatus(
  totalValueIdr: number,
  paidAmountIdr: number,
): 'pending' | 'paid' {
  return paidAmountIdr >= totalValueIdr && totalValueIdr > 0 ? 'paid' : 'pending'
}

export interface PudSummary {
  count: number
  totalQuantityKg: number
  totalValueIdr: number
  averagePriceIdrPerKg: number
  totalPaidIdr: number
  outstandingIdr: number
  pendingCount: number
  paidCount: number
}

/** KPI summary for a set of PUD transactions. */
export function summarizePud(
  transactions: PudTransaction[],
  payments: PudPayment[],
): PudSummary {
  const summary: PudSummary = {
    count: transactions.length,
    totalQuantityKg: 0,
    totalValueIdr: 0,
    averagePriceIdrPerKg: 0,
    totalPaidIdr: 0,
    outstandingIdr: 0,
    pendingCount: 0,
    paidCount: 0,
  }
  for (const transaction of transactions) {
    summary.totalQuantityKg += transaction.quantityKg
    summary.totalValueIdr += transaction.totalValueIdr
    summary.totalPaidIdr += pudPaidAmount(transaction.id, payments)
    summary.outstandingIdr += pudOutstanding(transaction, payments)
    if (transaction.paymentStatus === 'paid') summary.paidCount += 1
    else summary.pendingCount += 1
  }
  summary.averagePriceIdrPerKg = summary.totalQuantityKg
    ? summary.totalValueIdr / summary.totalQuantityKg
    : 0
  return summary
}

export interface PudFilters {
  month?: string
  factoryId?: string
  supplier?: string
  paymentStatus?: 'pending' | 'paid' | ''
  search?: string
}

/** Applies PUD dashboard filters. */
export function filterPudTransactions(
  transactions: PudTransaction[],
  filters: PudFilters,
): PudTransaction[] {
  const search = (filters.search ?? '').trim().toLowerCase()
  return transactions.filter((transaction) => {
    if (filters.month && !transaction.date.startsWith(filters.month)) return false
    if (filters.factoryId && transaction.factoryId !== filters.factoryId) return false
    if (filters.supplier && transaction.supplier !== filters.supplier) return false
    if (filters.paymentStatus && transaction.paymentStatus !== filters.paymentStatus) return false
    if (search) {
      const haystack = [
        transaction.referenceNo,
        transaction.factory,
        transaction.supplier,
        transaction.notes ?? '',
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(search)) return false
    }
    return true
  })
}

/**
 * Combined procurement report row (direct factory deposit-funded volume vs PUD).
 * Direct volume is the deposit-funded delivery quantity so a delivery already
 * counted operationally is never double-counted.
 */
export interface CombinedProcurementRow {
  factoryId: string
  factory: string
  directQuantityKg: number
  pudQuantityKg: number
  totalQuantityKg: number
  directValueIdr: number
  pudValueIdr: number
  totalValueIdr: number
}

export interface CombinedProcurementInput {
  /** Per-factory direct purchase quantity (KG) and value (IDR). */
  directByFactory: Array<{ factoryId: string; factory: string; quantityKg: number; valueIdr: number }>
  pudTransactions: PudTransaction[]
}

/** Builds a combined direct + PUD procurement report grouped by physical factory. */
export function buildCombinedProcurement(input: CombinedProcurementInput): CombinedProcurementRow[] {
  const map = new Map<string, CombinedProcurementRow>()
  const ensure = (factoryId: string, factory: string) => {
    let row = map.get(factoryId)
    if (!row) {
      row = {
        factoryId,
        factory,
        directQuantityKg: 0,
        pudQuantityKg: 0,
        totalQuantityKg: 0,
        directValueIdr: 0,
        pudValueIdr: 0,
        totalValueIdr: 0,
      }
      map.set(factoryId, row)
    }
    return row
  }

  for (const direct of input.directByFactory) {
    const row = ensure(direct.factoryId, direct.factory)
    row.directQuantityKg += direct.quantityKg
    row.directValueIdr += direct.valueIdr
  }
  for (const transaction of input.pudTransactions) {
    const row = ensure(transaction.factoryId, transaction.factory)
    row.pudQuantityKg += transaction.quantityKg
    row.pudValueIdr += transaction.totalValueIdr
  }

  return [...map.values()]
    .map((row) => ({
      ...row,
      totalQuantityKg: row.directQuantityKg + row.pudQuantityKg,
      totalValueIdr: row.directValueIdr + row.pudValueIdr,
    }))
    .sort((a, b) => b.totalQuantityKg - a.totalQuantityKg)
}