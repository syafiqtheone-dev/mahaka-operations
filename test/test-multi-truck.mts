import assert from 'node:assert/strict'
import { computeDepositLedger } from '../src/lib/depositLedger.ts'
import { tripCount } from '../src/lib/analytics.ts'
import { getDeliveryQuantity } from '../src/lib/deliveryQuantity.ts'
import type { Delivery, DeliveryTruck } from '../src/types.ts'

let passed = 0
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log('  ok -', label) }
const near = (a: number, b: number, m: string) => assert.ok(Math.abs(a - b) < 1e-6, `${m}: expected ${b}, got ${a}`)

console.log('Multi-truck parent delivery: combined quantity & single deposit deduction')

const trucks: DeliveryTruck[] = [
  { id: 't1', plate: 'DA 1234 AB', quantityKg: 25000 },
  { id: 't2', plate: 'DA 5678 CD', quantityKg: 28500 },
  { id: 't3', plate: 'KH 9876 EF', quantityKg: 26000 },
]
const combinedKg = trucks.reduce((s, t) => s + t.quantityKg, 0)

// Parent stores the combined total (MT); engines see ONE delivery.
const parent: Delivery = {
  id: 'parent-1', referenceNo: 'BBM-PKS-0001-SINGALAND-DA1234AB-051226', deliveryCode: 'BBM-PKS-0001-SINGALAND-DA1234AB-051226',
  sequenceNumber: 1, commodityCode: 'PKS', date: '2026-12-05', year: 2026, month: '2026-12', week: 1, weekOfMonth: 1,
  factoryId: 'f1', factory: 'SINGALAND', buyerId: 'b1', buyer: 'B1', supplierId: '', supplier: '',
  originId: 'o1', originCode: 'ORG', origin: 'ORIGIN', destination: 'DEST', truckPlate: 'DA 1234 AB', vehicleCode: null,
  quantityMt: combinedKg / 1000, quantityKg: combinedKg, orderedQtyMt: null, dispatchedQtyMt: null, receivedQtyMt: null, acceptedQtyMt: null,
  status: 'delivered', purchasePriceIdrPerMt: null, salesPriceIdrPerMt: null, truckingCostIdr: null, operationalCostIdr: null,
  notes: null, source: 'manual', createdAt: '', updatedAt: null, trucks,
}

check('Combined quantity = 79,500 Kg', () => near(parent.quantityKg, 79500, 'combined'))
check('Parent quantity in MT = 79.5', () => near(parent.quantityMt, 79.5, 'mt'))
check('getDeliveryQuantity returns combined total', () => near(getDeliveryQuantity(parent), 79.5, 'qty'))

// Deposit of 100 MT, one parent delivery of 79.5 MT → deducted exactly once.
const deposits = [{ id: 'dep', referenceNo: 'DEP', date: '2026-12-01', factoryId: 'f1', factory: 'SINGALAND', type: 'deposit' as const, quantityMt: 100, unitPriceIdrPerKg: null, ppnRate: 0, subtotalIdr: null, ppnAmountIdr: null, totalAmountIdr: null, deliveryId: null }]
const ledger = computeDepositLedger(deposits, [parent], [])
check('Deposit deducted exactly once (available = 100 - 79.5 = 20.5)', () => near(ledger.totals.availableBalanceMt, 20.5, 'available'))
check('Deliveries total counted once (79.5, not 3x)', () => near(ledger.totals.deliveriesMt, 79.5, 'deliveries'))
check('No overloading created', () => near(ledger.totals.totalOverloadingMt, 0, 'ol'))

// Trip stats count individual trucks, not the parent.
check('Trip count = 3 trucks', () => near(tripCount([parent]), 3, 'trips'))
check('Legacy single-truck record counts as 1 trip', () => {
  const legacy = { ...parent, trucks: undefined }
  near(tripCount([legacy]), 1, 'legacy trips')
})

// Editing a truck (remove one) recalculates combined total & balance.
const afterEdit: Delivery = { ...parent, trucks: trucks.slice(0, 2), quantityKg: 53500, quantityMt: 53.5 }
const ledger2 = computeDepositLedger(deposits, [afterEdit], [])
check('After removing a truck, available = 100 - 53.5 = 46.5', () => near(ledger2.totals.availableBalanceMt, 46.5, 'available'))
check('Trip count updates to 2', () => near(tripCount([afterEdit]), 2, 'trips'))

// Deleting the parent removes the single deduction entirely.
const ledger3 = computeDepositLedger(deposits, [], [])
check('After deleting parent, balance restored to 100', () => near(ledger3.totals.availableBalanceMt, 100, 'available'))

console.log(`\nAll ${passed} multi-truck checks passed.`)