import assert from 'node:assert/strict'
import { computeDepositLedger } from '../src/lib/depositLedger.ts'
import { summarizePud, pudTotalValue } from '../src/lib/pudEngine.ts'
import { selectMonthView, summarizeContainers, isContainerComplete } from '../src/lib/containerEngine.ts'
import { getDeliveryQuantity } from '../src/lib/deliveryQuantity.ts'

let passed = 0
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log('  ok -', label) }
const near = (a: number, b: number, m: string) => assert.ok(Math.abs(a - b) < 1e-6, `${m}: expected ${b}, got ${a}`)

console.log('Data-integrity audit: dashboard totals reconcile with source records')

// Build a small but complete dataset exercising every ledger path.
const factoryId = 'f1'
const deposits = [
  { id: 'dep-1', referenceNo: 'DEP-1', date: '2026-02-01', factoryId, factory: 'F1', type: 'deposit' as const, quantityMt: 100, unitPriceIdrPerKg: 1000, ppnRate: 0, subtotalIdr: 100000, ppnAmountIdr: 0, totalAmountIdr: 100000, deliveryId: null },
  { id: 'dep-2', referenceNo: 'DEP-2', date: '2026-02-10', factoryId, factory: 'F1', type: 'deposit' as const, quantityMt: 50, unitPriceIdrPerKg: 1000, ppnRate: 0, subtotalIdr: 50000, ppnAmountIdr: 0, totalAmountIdr: 50000, deliveryId: null },
]
const mkDelivery = (id: string, date: string, qty: number, code: string) => ({
  id, referenceNo: code, deliveryCode: code, sequenceNumber: 1, commodityCode: 'PKS', date,
  year: 2026, month: date.slice(0, 7), week: 1, weekOfMonth: 1, factoryId, factory: 'F1',
  buyerId: 'b1', buyer: 'B1', supplierId: 'f1', supplier: 'F1', originId: 'o1', originCode: 'ORG',
  origin: 'ORIGIN', destination: 'DEST', truckPlate: 'B1', quantityMt: qty, quantityKg: qty * 1000,
  orderedQtyMt: null, dispatchedQtyMt: null, receivedQtyMt: null, acceptedQtyMt: null,
  status: 'delivered' as const, purchasePriceIdrPerMt: null, salesPriceIdrPerMt: null,
  truckingCostIdr: null, operationalCostIdr: null, notes: null, source: 'manual' as const,
  createdAt: `${date}T00:00:00.000Z`, updatedAt: null,
})
const deliveries = [mkDelivery('d1', '2026-02-02', 60, 'D1'), mkDelivery('d2', '2026-02-05', 30, 'D2')]

// 1. No overloading when deliveries < deposits.
const base = computeDepositLedger(deposits, deliveries, [])
check('Available = 150 - 90 = 60', () => near(base.totals.availableBalanceMt, 60, 'available'))
check('No overloading', () => near(base.totals.totalOverloadingMt, 0, 'ol'))

// 2. Over-delivery creates pending overloading; dashboard outstanding matches.
const overDeliveries = [...deliveries, mkDelivery('d3', '2026-02-12', 80, 'D3')]
const over = computeDepositLedger(deposits, overDeliveries, [])
check('Total delivered = 170', () => near(over.totals.deliveriesMt, 170, 'del'))
check('Overloading identified = 20', () => near(over.totals.totalOverloadingMt, 20, 'ol'))
check('Outstanding overloading = 20 (pending)', () => near(over.totals.outstandingOverloadingMt, 20, 'outstanding'))
check('Available floored at 0 (fully drawn)', () => near(over.totals.availableBalanceMt, 0, 'available'))

// 3. Editing a delivery recalculates (delete the over-delivery → back to 60).
const afterDelete = computeDepositLedger(deposits, deliveries, [])
check('After deleting over-delivery, available returns to 60', () => near(afterDelete.totals.availableBalanceMt, 60, 'available'))
check('Overloading cleared after delete', () => near(afterDelete.totals.outstandingOverloadingMt, 0, 'ol'))

// 4. Paid settlement never changes available balance.
const entryId = over.overloading[0].id
const paidSettle = [{ factoryId, overloadingEntryId: entryId, type: 'paid' as const, settlementDate: '2026-02-13', referenceNo: 'S1' }]
const paid = computeDepositLedger(deposits, overDeliveries, paidSettle)
check('Paid settlement: available unchanged (0)', () => near(paid.totals.availableBalanceMt, 0, 'available'))
check('Paid settlement: outstanding cleared', () => near(paid.totals.outstandingOverloadingMt, 0, 'outstanding'))
check('Paid settlement: paid qty = 20', () => near(paid.totals.overloadingPaidMt, 20, 'paid'))

// 5. PUD never double-counts and is independent.
const pudTx = [{ id: 'p1', referenceNo: 'PUD-1', date: '2026-02-03', factoryId, factory: 'F1', supplier: 'S', priceIdrPerKg: 1200, quantityKg: 10000, totalValueIdr: pudTotalValue(10000, 1200), paymentStatus: 'pending' as const, notes: null, createdAt: '', updatedAt: '', createdBy: null, updatedAtBy: null }]
const pudSummary = summarizePud(pudTx, [])
check('PUD value = 12,000,000', () => near(pudSummary.totalValueIdr, 12000000, 'pud value'))
check('PUD outstanding = full value (unpaid)', () => near(pudSummary.outstandingIdr, 12000000, 'pud outstanding'))
check('PUD does not affect deposit available', () => near(computeDepositLedger(deposits, deliveries, []).totals.availableBalanceMt, 60, 'available'))

// 6. Container completion drops from active month view but stays in history.
const container = (id: string, travel: any, cond: any, opMonth: string, completion: string | null) => ({
  id, expeditionId: 'e1', expedition: 'E', prefix: 'SPNU', containerNumber: '100001', fullContainerNumber: `SPNU100001${id}`,
  originId: 'o1', origin: 'O', destination: 'D', travelStatus: travel, quarantineStatus: 'done', condition: cond,
  blNumber: '', shipName: '', finalQuantityKg: null, operationalMonth: opMonth, completionDate: completion,
  createdAt: '', updatedAt: '', createdBy: null, updatedAtBy: null,
})
const active = container('a', 'on_board', 'full', '2026-02', null)
const done = container('b', 'arrived', 'completed', '2026-01', '2026-02-01T00:00:00.000Z')
check('isContainerComplete true only for arrived+completed', () => {
  assert.equal(isContainerComplete(active), false)
  assert.equal(isContainerComplete(done), true)
})
const febView = selectMonthView([active, done], { month: '2026-02' })
check('Completed container still active in its completion month (Feb)', () => assert.equal(febView.length, 2))
const marView = selectMonthView([active, done], { month: '2026-03' })
check('Active container carries into March', () => assert.ok(marView.some((c) => c.id === 'a')))
check('Completed container drops out in March (history only)', () => assert.ok(!marView.some((c) => c.id === 'b')))
check('summarizeContainers counts unique records', () => near(summarizeContainers([active, done]).total, 2, 'total'))

// 7. Quantity basis priority (accepted > received > dispatched > ordered).
check('getDeliveryQuantity uses accepted first', () => {
  const d = { ...mkDelivery('x', '2026-02-01', 10, 'X'), acceptedQtyMt: 12, receivedQtyMt: 11 }
  near(getDeliveryQuantity(d as any), 12, 'basis')
})
check('Cancelled delivery contributes zero', () => {
  const d = { ...mkDelivery('y', '2026-02-01', 10, 'Y'), status: 'cancelled' as const }
  near(getDeliveryQuantity(d as any), 0, 'cancelled')
})

console.log(`\nAll ${passed} data-integrity audit checks passed.`)