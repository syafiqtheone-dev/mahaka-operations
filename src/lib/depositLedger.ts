import type {
  Dataset,
  Delivery,
  DepositLedgerResult,
  DepositLedgerRow,
  FactoryDepositSummary,
  FactoryMonthBalance,
  OverloadingLedgerEntry,
  OverloadingRecord,
  OverloadingSettlementInput,
  OverloadingSettlementRow,
} from '../types'
import { getDeliveryQuantity } from './deliveryQuantity.ts'

/**
 * ============================================================================
 * FACTORY DEPOSIT & OVERLOADING LEDGER ENGINE (pure, derived)
 * ============================================================================
 * Model (see spec validation scenarios — every KG accounted for exactly once):
 *
 *   • Deposits add to a factory's balance; deliveries draw it down.
 *   • When cumulative deliveries exceed cumulative deposits the balance goes
 *     negative: that shortfall is *overloading* (over-delivery), recorded as a
 *     pending overloading entry tied to the delivery that caused it.
 *   • Overloading is then settled one of three ways:
 *       - paid                    → a separate (cash) settlement clears it; it
 *                                   never touches the deposit balance.
 *       - deduct_from_next_deposit → the NEXT deposit first pays it down; the
 *                                   deducted portion reduces the deposit's net
 *                                   available amount.
 *       - pending                 → outstanding; never auto-cleared.
 *
 *   Available Balance = Gross Deposits − Deposit-funded Deliveries − OL Deducted
 *                     = Gross Deposits − (Deliveries − Overloading) − OL Deducted
 *
 *   Validation (100k deposit, 105k deliveries, 5k overloading, +50k deposit):
 *     Paid   → Gross 150, Deliveries 105, OL 5, Paid 5, Deducted 0, Available 50
 *     Deduct → Gross 150, Deliveries 105, OL 5, Paid 0, Deducted 5, Available 45
 *
 * Nothing here mutates the dataset. Callers persist only the source records
 * (deposits, deliveries, settlement decisions) and re-derive on every change.
 */

const ROUND = 6
const round = (value: number) => Number(value.toFixed(ROUND))

interface DepositEvent {
  kind: 'deposit'
  id: string
  date: string
  factoryId: string
  factory: string
  referenceNo: string
  quantityMt: number
  notes: string | null
  createdBy: string | null
  createdAt: string
  priority: number
}

interface DeliveryEvent {
  kind: 'delivery'
  id: string
  date: string
  factoryId: string
  factory: string
  referenceNo: string
  deliveryId: string
  quantityMt: number
  priority: number
}

interface SettlementEvent {
  kind: 'settlement'
  id: string
  date: string
  factoryId: string
  factory: string
  entryId: string
  deliveryId: string | null
  type: 'paid' | 'deduct_from_next_deposit'
  referenceNo: string | null
  priority: number
}

type FactoryEvent = DepositEvent | DeliveryEvent | SettlementEvent

interface MutableOverloading {
  entry: OverloadingLedgerEntry
  remaining: number
}

function emptyFactorySummary(factoryId: string, factory: string): FactoryDepositSummary {
  return {
    factoryId,
    factory,
    grossDepositsMt: 0,
    deliveriesMt: 0,
    availableBalanceMt: 0,
    totalOverloadingMt: 0,
    overloadingPaidMt: 0,
    overloadingDeductedMt: 0,
    outstandingOverloadingMt: 0,
    pendingOverloadingMt: 0,
  }
}

function deliveryReference(delivery: Delivery) {
  return delivery.deliveryCode ?? delivery.referenceNo
}

/**
 * Derives the full deposit/overloading ledger for the dataset.
 *
 * @param deposits   `dataset.factoryTransactions` filtered to type === 'deposit'
 * @param deliveries `dataset.deliveries`
 * @param settlements user settlement decisions (paid / deduct-from-next-deposit)
 */
export function computeDepositLedger(
  deposits: Dataset['factoryTransactions'],
  deliveries: Delivery[],
  settlements: OverloadingSettlementInput[] = [],
): DepositLedgerResult {
  const depositRecords = deposits.filter((record) => record.type === 'deposit')

  // Group deliveries and deposits by factory so each factory simulates alone.
  const factoryMeta = new Map<string, string>()
  for (const record of depositRecords) {
    if (!factoryMeta.has(record.factoryId)) factoryMeta.set(record.factoryId, record.factory)
  }
  for (const delivery of deliveries) {
    if (!factoryMeta.has(delivery.factoryId)) factoryMeta.set(delivery.factoryId, delivery.factory)
  }

  const eventsByFactory = new Map<string, FactoryEvent[]>()
  const pushEvent = (event: FactoryEvent) => {
    const list = eventsByFactory.get(event.factoryId) ?? []
    list.push(event)
    eventsByFactory.set(event.factoryId, list)
  }

  for (const record of depositRecords) {
    pushEvent({
      kind: 'deposit',
      id: record.id,
      date: record.date,
      factoryId: record.factoryId,
      factory: record.factory,
      referenceNo: record.referenceNo,
      quantityMt: record.quantityMt,
      notes: record.notes ?? null,
      createdBy: record.createdBy ?? null,
      createdAt: record.createdAt ?? record.date,
      priority: 1,
    })
  }

  for (const delivery of deliveries) {
    const quantityMt = getDeliveryQuantity(delivery)
    if (quantityMt <= 0) continue
    pushEvent({
      kind: 'delivery',
      id: `delivery-${delivery.id}`,
      date: delivery.date,
      factoryId: delivery.factoryId,
      factory: delivery.factory,
      referenceNo: deliveryReference(delivery),
      deliveryId: delivery.id,
      quantityMt,
      priority: 0,
    })
  }

  // Settlement decisions become timeline events so a deposit posted after a
  // deduct decision can clear it, and a paid decision settles via cash.
  //
  // Settlements are keyed by the STABLE delivery id, not the derived
  // overloading entry id (`ol-${deliveryId}`). The entry id only exists while a
  // delivery is actively over-delivering; adding a deposit can shift which
  // delivery is in over-delivery, which would orphan an entry-id-keyed
  // settlement and silently drop a "paid" decision. Resolving by deliveryId
  // keeps the decision attached to the right over-delivery regardless of when
  // the deposit is posted.
  for (const settlement of settlements) {
    if (!factoryMeta.has(settlement.factoryId)) {
      factoryMeta.set(settlement.factoryId, settlement.factoryId)
    }
    pushEvent({
      kind: 'settlement',
      id: `settlement-${settlement.deliveryId ?? settlement.overloadingEntryId}`,
      date: settlement.settlementDate ?? '',
      factoryId: settlement.factoryId,
      factory: factoryMeta.get(settlement.factoryId) ?? settlement.factoryId,
      entryId: settlement.overloadingEntryId,
      deliveryId: settlement.deliveryId ?? null,
      type: settlement.type,
      referenceNo: settlement.referenceNo ?? null,
      priority: 2,
    })
  }

  const allFactories: FactoryDepositSummary[] = []
  const allLedger: DepositLedgerRow[] = []
  const allOverloading: OverloadingLedgerEntry[] = []
  const allSettlements: OverloadingSettlementRow[] = []
  const allMonthly: FactoryMonthBalance[] = []

  for (const [factoryId, events] of eventsByFactory) {
    const factoryName = factoryMeta.get(factoryId) ?? events[0]?.factory ?? factoryId
    const summary = emptyFactorySummary(factoryId, factoryName)
    const ledger: DepositLedgerRow[] = []
    const overloading: OverloadingLedgerEntry[] = []
    const settlementsOut: OverloadingSettlementRow[] = []
    const mutable = new Map<string, MutableOverloading>()

    // Pre-scan this factory's settlement decisions keyed by the STABLE delivery
    // id (fallback: entry id). Deposits consult this map directly so a
    // deduct-from-next decision reduces a same-day or any later deposit without
    // depending on event ordering, and a paid decision is always honoured.
    const decisionByDelivery = new Map<string, 'paid' | 'deduct_from_next_deposit'>()
    const decisionByEntry = new Map<string, 'paid' | 'deduct_from_next_deposit'>()
    for (const ev of events) {
      if (ev.kind !== 'settlement') continue
      if (ev.deliveryId) decisionByDelivery.set(ev.deliveryId, ev.type)
      decisionByEntry.set(ev.entryId, ev.type)
    }

    // Deliveries before deposits before settlements on the same date.
    //
    // A delivery dated the same day as a deposit must be evaluated against the
    // balance that existed BEFORE that deposit — otherwise a same-day deposit
    // would fully fund the delivery and mask the over-delivery entirely,
    // leaving no overloading entry for a Paid/Deduct decision to act on. By
    // processing the delivery first, its over-delivery is recorded, and the
    // same-day deposit then acts as the "next deposit" that settles it (or, for
    // a Paid decision, leaves the deposit whole).
    events.sort((a, b) =>
      a.date === b.date ? a.priority - b.priority : a.date < b.date ? -1 : 1,
    )

    let fundBal = 0 // deposits − deliveries; drives over-delivery detection
    let availBal = 0 // running available balance shown per row
    let seq = 0
    const nextId = (prefix: string) => `${prefix}-${factoryId}-${seq++}`

    // Per-month opening→closing breakdown, accumulated in the SAME single pass.
    // A month's opening balance is the prior month's closing (carried-over) —
    // never a new deposit. Idempotent: rebuilt from scratch on every call.
    interface MonthAcc {
      month: string
      opening: number
      deposits: number
      deliveryDeductions: number
      overloadingDeducted: number
      overloadingExcess: number
      closing: number
    }
    const monthAcc = new Map<string, MonthAcc>()
    let lastClosing = 0
    const ensureMonth = (month: string): MonthAcc => {
      let acc = monthAcc.get(month)
      if (!acc) {
        acc = {
          month,
          opening: lastClosing,
          deposits: 0,
          deliveryDeductions: 0,
          overloadingDeducted: 0,
          overloadingExcess: 0,
          closing: lastClosing,
        }
        monthAcc.set(month, acc)
      }
      return acc
    }
    const closeMonth = (acc: MonthAcc) => {
      acc.closing = round(
        acc.opening + acc.deposits - acc.deliveryDeductions - acc.overloadingDeducted,
      )
      lastClosing = acc.closing
    }

    for (const event of events) {
      if (event.kind === 'deposit') {
        const acc = ensureMonth(event.date.slice(0, 7))
        // This deposit first pays down any overloading marked deduct-from-next.
        let deductedNow = 0
        for (const item of mutable.values()) {
          if (item.remaining <= 0) continue
          const decision =
            (item.entry.deliveryId ? decisionByDelivery.get(item.entry.deliveryId) : undefined) ??
            decisionByEntry.get(item.entry.id)
          if (decision !== 'deduct_from_next_deposit') continue
          const take = round(Math.min(item.remaining, Math.max(0, event.quantityMt - deductedNow)))
          if (take <= 0) continue
          item.remaining = round(item.remaining - take)
          item.entry.settledQuantityMt = round(item.entry.settledQuantityMt + take)
          item.entry.remainingQuantityMt = item.remaining
          item.entry.depositReferenceNo = event.referenceNo
          item.entry.settlementType = 'deposit_deduction'
          item.entry.settlementDate = event.date
          item.entry.status = item.remaining > 0 ? 'deduct_from_next_deposit' : 'paid'
          item.entry.updatedAt = event.createdAt
          deductedNow = round(deductedNow + take)
          summary.overloadingDeductedMt = round(summary.overloadingDeductedMt + take)
          settlementsOut.push({
            id: nextId('settle'),
            factoryId,
            factory: factoryName,
            overloadingEntryId: item.entry.id,
            originalReferenceNo: item.entry.deliveryReference ?? item.entry.id,
            originalDeliveryId: item.entry.deliveryId,
            date: event.date,
            type: 'deposit_deduction',
            quantityMt: take,
            remainingQuantityMt: item.remaining,
            depositReferenceNo: event.referenceNo,
            status: item.entry.status,
            notes: item.entry.notes,
          })
        }

        fundBal += event.quantityMt
        summary.grossDepositsMt = round(summary.grossDepositsMt + event.quantityMt)
        const netAvailable = round(event.quantityMt - deductedNow)
        availBal = round(availBal + netAvailable)
        summary.availableBalanceMt = availBal
        acc.deposits = round(acc.deposits + event.quantityMt)
        acc.overloadingDeducted = round(acc.overloadingDeducted + deductedNow)
        closeMonth(acc)
        ledger.push({
          id: nextId('row'),
          date: event.date,
          factoryId,
          factory: factoryName,
          type: 'deposit',
          referenceNo: event.referenceNo,
          depositQtyMt: event.quantityMt,
          deliveryDeductionMt: 0,
          overloadingDeductionMt: deductedNow,
          settlementMt: 0,
          balanceMt: availBal,
          notes: event.notes,
          deliveryId: null,
          createdAt: event.createdAt,
          createdBy: event.createdBy,
        })
      } else if (event.kind === 'delivery') {
        const acc = ensureMonth(event.date.slice(0, 7))
        const prevDeficit = Math.max(0, -fundBal)
        fundBal = round(fundBal - event.quantityMt)
        const newDeficit = Math.max(0, -fundBal)
        const added = round(Math.max(0, newDeficit - prevDeficit))
        const funded = round(event.quantityMt - added)
        summary.deliveriesMt = round(summary.deliveriesMt + event.quantityMt)

        if (added > 0) {
          const entry: OverloadingLedgerEntry = {
            id: `ol-${event.deliveryId}`,
            factoryId,
            factory: factoryName,
            deliveryId: event.deliveryId,
            deliveryReference: event.referenceNo,
            date: event.date,
            quantityMt: added,
            settledQuantityMt: 0,
            remainingQuantityMt: added,
            status: 'pending',
            settlementType: null,
            settlementReferenceNo: null,
            settlementDate: null,
            depositReferenceNo: null,
            notes: null,
            createdAt: `${event.date}T00:00:00.000Z`,
            updatedAt: null,
          }
          overloading.push(entry)
          mutable.set(entry.id, { entry, remaining: added })
          summary.totalOverloadingMt = round(summary.totalOverloadingMt + added)
        }

        availBal = round(availBal - funded)
        summary.availableBalanceMt = availBal
        acc.deliveryDeductions = round(acc.deliveryDeductions + funded)
        acc.overloadingExcess = round(acc.overloadingExcess + added)
        closeMonth(acc)
        ledger.push({
          id: nextId('row'),
          date: event.date,
          factoryId,
          factory: factoryName,
          type: 'delivery',
          referenceNo: event.referenceNo,
          depositQtyMt: 0,
          deliveryDeductionMt: funded,
          overloadingDeductionMt: 0,
          settlementMt: 0,
          balanceMt: availBal,
          notes: added > 0 ? `Over-delivery ${round(added)} MT identified` : null,
          deliveryId: event.deliveryId,
          createdAt: `${event.date}T00:00:00.000Z`,
          createdBy: null,
        })
      } else {
        // settlement event: paid clears via separate cash; deduct just relabels.
        // Resolve the target over-delivery by the STABLE delivery id first
        // (entry id is `ol-${deliveryId}`); fall back to the entry id for
        // legacy settlements that predate delivery-id keying.
        const item =
          (event.deliveryId ? mutable.get(`ol-${event.deliveryId}`) : undefined) ??
          mutable.get(event.entryId)
        if (item) {
          if (event.type === 'paid') {
            const pay = item.remaining
            if (pay > 0) {
              item.remaining = 0
              item.entry.settledQuantityMt = round(item.entry.settledQuantityMt + pay)
              item.entry.remainingQuantityMt = 0
              item.entry.status = 'paid'
              item.entry.settlementType = 'separate_settlement'
              item.entry.settlementDate = event.date
              item.entry.settlementReferenceNo = event.referenceNo
              item.entry.updatedAt = `${event.date}T00:00:00.000Z`
              summary.overloadingPaidMt = round(summary.overloadingPaidMt + pay)
              settlementsOut.push({
                id: nextId('settle'),
                factoryId,
                factory: factoryName,
                overloadingEntryId: item.entry.id,
                originalReferenceNo: item.entry.deliveryReference ?? item.entry.id,
                originalDeliveryId: item.entry.deliveryId,
                date: event.date,
                type: 'separate_settlement',
                quantityMt: pay,
                remainingQuantityMt: 0,
                depositReferenceNo: null,
                status: 'paid',
                notes: item.entry.notes,
              })
              ledger.push({
                id: nextId('row'),
                date: event.date,
                factoryId,
                factory: factoryName,
                type: 'settlement',
                referenceNo: event.referenceNo ?? nextId('stl'),
                depositQtyMt: 0,
                deliveryDeductionMt: 0,
                overloadingDeductionMt: 0,
                settlementMt: pay,
                balanceMt: availBal,
                notes: `Overloading settled (paid) · ${item.entry.deliveryReference ?? item.entry.id}`,
                deliveryId: item.entry.deliveryId,
                createdAt: `${event.date}T00:00:00.000Z`,
                createdBy: null,
              })
            } else {
              item.entry.status = 'paid'
              item.entry.settlementType = 'separate_settlement'
              item.entry.settlementDate = event.date
              item.entry.settlementReferenceNo = event.referenceNo
            }
          } else {
            // deduct_from_next_deposit: only relabel; settled by a future deposit.
            if (item.remaining > 0) {
              item.entry.status = 'deduct_from_next_deposit'
              item.entry.settlementType = 'deposit_deduction'
              item.entry.settlementDate = event.date
              item.entry.settlementReferenceNo = event.referenceNo
              item.entry.updatedAt = `${event.date}T00:00:00.000Z`
            }
          }
        }
      }
    }

    // Finalise per-month breakdown rows (sorted chronologically).
    for (const acc of [...monthAcc.values()].sort((a, b) => (a.month < b.month ? -1 : 1))) {
      allMonthly.push({
        factoryId,
        factory: factoryName,
        month: acc.month,
        openingMt: round(acc.opening),
        depositsMt: round(acc.deposits),
        deliveryDeductionsMt: round(acc.deliveryDeductions),
        overloadingDeductedMt: round(acc.overloadingDeducted),
        overloadingExcessMt: round(acc.overloadingExcess),
        closingMt: round(acc.closing),
      })
    }

    // Finalise overloading aggregates.
    for (const entry of overloading) {
      if (entry.status === 'pending' && entry.remainingQuantityMt > 0) {
        summary.pendingOverloadingMt = round(summary.pendingOverloadingMt + entry.remainingQuantityMt)
      }
      if (entry.remainingQuantityMt > 0) {
        summary.outstandingOverloadingMt = round(
          summary.outstandingOverloadingMt + entry.remainingQuantityMt,
        )
      }
    }

    allFactories.push(summary)
    allLedger.push(...ledger)
    allOverloading.push(...overloading)
    allSettlements.push(...settlementsOut)
  }

  // Deterministic combined ordering for display (per-factory running balance
  // stays valid within its own factory sequence).
  allLedger.sort((a, b) =>
    a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date < b.date ? -1 : 1,
  )
  allOverloading.sort((a, b) =>
    a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1,
  )

  const totals = allFactories.reduce<FactoryDepositSummary>(
    (acc, item) => ({
      factoryId: 'all',
      factory: 'All factories',
      grossDepositsMt: round(acc.grossDepositsMt + item.grossDepositsMt),
      deliveriesMt: round(acc.deliveriesMt + item.deliveriesMt),
      availableBalanceMt: round(acc.availableBalanceMt + item.availableBalanceMt),
      totalOverloadingMt: round(acc.totalOverloadingMt + item.totalOverloadingMt),
      overloadingPaidMt: round(acc.overloadingPaidMt + item.overloadingPaidMt),
      overloadingDeductedMt: round(acc.overloadingDeductedMt + item.overloadingDeductedMt),
      outstandingOverloadingMt: round(
        acc.outstandingOverloadingMt + item.outstandingOverloadingMt,
      ),
      pendingOverloadingMt: round(acc.pendingOverloadingMt + item.pendingOverloadingMt),
    }),
    emptyFactorySummary('all', 'All factories'),
  )

  allFactories.sort((a, b) => a.factory.localeCompare(b.factory))

  return {
    factories: allFactories,
    totals,
    ledger: allLedger,
    overloading: allOverloading,
    settlements: allSettlements,
    monthly: allMonthly,
  }
}

/**
 * Converts legacy `overloadingRecords` (paymentStatus paid/unpaid) into
 * settlement decisions keyed to the derived over-delivery entries that share a
 * delivery id. Only used to seed decisions for imported/legacy data; the
 * over-delivery quantity itself is always derived from deposits + deliveries.
 */
export function seedSettlementsFromRecords(
  records: OverloadingRecord[],
  overloading: OverloadingLedgerEntry[],
): OverloadingSettlementInput[] {
  const byDelivery = new Map<string, OverloadingLedgerEntry>()
  for (const entry of overloading) {
    if (entry.deliveryId && !byDelivery.has(entry.deliveryId)) {
      byDelivery.set(entry.deliveryId, entry)
    }
  }
  const out: OverloadingSettlementInput[] = []
  for (const record of records) {
    const entry = record.deliveryId ? byDelivery.get(record.deliveryId) : undefined
    if (!entry) continue
    if (record.paymentStatus === 'paid') {
      out.push({
        factoryId: entry.factoryId,
        overloadingEntryId: entry.id,
        deliveryId: entry.deliveryId ?? undefined,
        type: 'paid',
        settlementDate: record.date,
        referenceNo: record.referenceNo,
      })
    }
  }
  return out
}