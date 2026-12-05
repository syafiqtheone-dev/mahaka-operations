import assert from 'node:assert/strict'
import { computeDepositLedger } from '../src/lib/depositLedger.ts'

let passed = 0
function check(label: string, fn: () => void) {
  fn()
  passed += 1
  console.log('  ok -', label)
}

const near = (actual: number, expected: number, msg: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${msg}: expected ${expected}, got ${actual}`)

// Minimal factories / deliveries / deposits for the two spec validation cases.
function scenario(settlement: 'paid' | 'deduct_from_next_deposit') {
  const factoryId = 'f1'
  const deposits = [
    {
      id: 'dep-1',
      referenceNo: 'DEP-001',
      date: '2026-01-01',
      factoryId,
      factory: 'F1',
      type: 'deposit' as const,
      quantityMt: 100,
      unitPriceIdrPerKg: null,
      ppnRate: 11,
      subtotalIdr: null,
      ppnAmountIdr: null,
      totalAmountIdr: null,
      deliveryId: null,
    },
    {
      id: 'dep-2',
      referenceNo: 'DEP-002',
      date: '2026-01-03',
      factoryId,
      factory: 'F1',
      type: 'deposit' as const,
      quantityMt: 50,
      unitPriceIdrPerKg: null,
      ppnRate: 11,
      subtotalIdr: null,
      ppnAmountIdr: null,
      totalAmountIdr: null,
      deliveryId: null,
    },
  ]
  const deliveries = [
    {
      id: 'd1',
      referenceNo: 'DEL-001',
      deliveryCode: 'BBM-PKS-0001-F1-BUY-010126',
      sequenceNumber: 1,
      commodityCode: 'PKS',
      date: '2026-01-02',
      year: 2026,
      month: '2026-01',
      week: 1,
      weekOfMonth: 1,
      factoryId,
      factory: 'F1',
      buyerId: 'b1',
      buyer: 'BUYER',
      supplierId: factoryId,
      supplier: 'F1',
      originId: 'o1',
      originCode: 'ORG',
      origin: 'ORIGIN',
      destination: 'DEST',
      truckPlate: 'B1',
      quantityMt: 105,
      quantityKg: 105000,
      orderedQtyMt: null,
      dispatchedQtyMt: 105,
      receivedQtyMt: 105,
      acceptedQtyMt: 105,
      status: 'delivered' as const,
      purchasePriceIdrPerMt: null,
      salesPriceIdrPerMt: null,
      truckingCostIdr: null,
      operationalCostIdr: null,
      notes: null,
      source: 'manual' as const,
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: null,
    },
  ]
  const settlements =
    settlement === 'paid'
      ? [
          {
            factoryId,
            overloadingEntryId: '', // resolved below
            type: 'paid' as const,
            settlementDate: '2026-01-02',
            referenceNo: 'SET-001',
          },
        ]
      : [
          {
            factoryId,
            overloadingEntryId: '',
            type: 'deduct_from_next_deposit' as const,
            settlementDate: '2026-01-02',
            referenceNo: 'DED-001',
          },
        ]
  // Resolve entry id requires a dry run; instead pass by matching the single
  // derived entry. The engine keys settlements by entry id, so do a first pass.
  const first = computeDepositLedger(deposits, deliveries, [])
  const entryId = first.overloading[0].id
  const withSettlement = settlements.map((s) => ({ ...s, overloadingEntryId: entryId }))
  return computeDepositLedger(deposits, deliveries, withSettlement)
}

console.log('Spec validation: Paid scenario (100k dep, 105k del, 5k OL paid, +50k dep)')
const paid = scenario('paid')
check('Gross Deposits = 150', () => near(paid.totals.grossDepositsMt, 150, 'gross'))
check('Deliveries = 105', () => near(paid.totals.deliveriesMt, 105, 'deliveries'))
check('Overloading identified = 5', () => near(paid.totals.totalOverloadingMt, 5, 'ol'))
check('Overloading Paid = 5', () => near(paid.totals.overloadingPaidMt, 5, 'paid'))
check('Overloading Deducted = 0', () => near(paid.totals.overloadingDeductedMt, 0, 'deducted'))
check('Outstanding = 0', () => near(paid.totals.outstandingOverloadingMt, 0, 'outstanding'))
check('Available = 50', () => near(paid.totals.availableBalanceMt, 50, 'available'))

console.log('Spec validation: Deduct scenario (100k dep, 105k del, 5k OL deduct, +50k dep)')
const deduct = scenario('deduct_from_next_deposit')
check('Gross Deposits = 150', () => near(deduct.totals.grossDepositsMt, 150, 'gross'))
check('Deliveries = 105', () => near(deduct.totals.deliveriesMt, 105, 'deliveries'))
check('Overloading identified = 5', () => near(deduct.totals.totalOverloadingMt, 5, 'ol'))
check('Overloading Paid = 0', () => near(deduct.totals.overloadingPaidMt, 0, 'paid'))
check('Overloading Deducted = 5', () => near(deduct.totals.overloadingDeductedMt, 5, 'deducted'))
check('Outstanding = 0', () => near(deduct.totals.outstandingOverloadingMt, 0, 'outstanding'))
check('Available = 45', () => near(deduct.totals.availableBalanceMt, 45, 'available'))

console.log('Pending scenario: over-delivery stays outstanding')
{
  // No settlement decision at all.
  const factories: never[] = []
  void factories
  const deposits = [
    {
      id: 'p-dep',
      referenceNo: 'DEP-P',
      date: '2026-01-01',
      factoryId: 'f1',
      factory: 'F1',
      type: 'deposit' as const,
      quantityMt: 100,
      unitPriceIdrPerKg: null,
      ppnRate: 11,
      subtotalIdr: null,
      ppnAmountIdr: null,
      totalAmountIdr: null,
      deliveryId: null,
    },
  ]
  const deliveries = [
    {
      id: 'p-d1',
      referenceNo: 'DEL-P',
      deliveryCode: null,
      sequenceNumber: null,
      commodityCode: null,
      date: '2026-01-02',
      year: 2026,
      month: '2026-01',
      week: 1,
      weekOfMonth: 1,
      factoryId: 'f1',
      factory: 'F1',
      buyerId: 'b1',
      buyer: 'BUYER',
      supplierId: 'f1',
      supplier: 'F1',
      originId: 'o1',
      originCode: 'ORG',
      origin: 'ORIGIN',
      destination: 'DEST',
      truckPlate: 'B1',
      quantityMt: 110,
      quantityKg: 110000,
      orderedQtyMt: null,
      dispatchedQtyMt: 110,
      receivedQtyMt: 110,
      acceptedQtyMt: 110,
      status: 'delivered' as const,
      purchasePriceIdrPerMt: null,
      salesPriceIdrPerMt: null,
      truckingCostIdr: null,
      operationalCostIdr: null,
      notes: null,
      source: 'manual' as const,
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: null,
    },
  ]
  const result = computeDepositLedger(deposits, deliveries, [])
  check('over-delivery identified = 10', () => near(result.totals.totalOverloadingMt, 10, 'ol'))
  check('pending = 10', () => near(result.totals.pendingOverloadingMt, 10, 'pending'))
  check('outstanding = 10', () => near(result.totals.outstandingOverloadingMt, 10, 'outstanding'))
  check('available = 0 (100 − funded 100); 10 over-delivery outstanding', () =>
    near(result.totals.availableBalanceMt, 0, 'available'),
  )
  check('paid = 0, deducted = 0', () => {
    near(result.totals.overloadingPaidMt, 0, 'paid')
    near(result.totals.overloadingDeductedMt, 0, 'deducted')
  })
}

console.log('Mixed scenario (brief §3/§7.3): one Paid + one Deduct on same factory')
{
  // Two over-deliveries on the same factory: A paid (separate), B deduct-from-next.
  // A new 50 MT deposit must only be reduced by B (2.99 MT), never by A (5.48 MT).
  const factoryId = 'f-mix'
  const baseDeposit = {
    id: 'mix-dep-0',
    referenceNo: 'DEP-MIX-0',
    date: '2026-01-01',
    factoryId,
    factory: 'SINGALAND',
    type: 'deposit' as const,
    quantityMt: 0,
    unitPriceIdrPerKg: null,
    ppnRate: 11,
    subtotalIdr: null,
    ppnAmountIdr: null,
    totalAmountIdr: null,
    deliveryId: null,
  }
  const newDeposit = {
    ...baseDeposit,
    id: 'mix-dep-1',
    referenceNo: 'DEP-MIX-1',
    date: '2026-01-10',
    quantityMt: 50,
  }
  const mkDelivery = (id: string, ref: string, qtyMt: number, day: string) => ({
    id,
    referenceNo: ref,
    deliveryCode: ref,
    sequenceNumber: null,
    commodityCode: 'PKS',
    date: `2026-01-${day}`,
    year: 2026,
    month: '2026-01',
    week: 1,
    weekOfMonth: 1,
    factoryId,
    factory: 'SINGALAND',
    buyerId: 'b1',
    buyer: 'BUYER',
    supplierId: factoryId,
    supplier: 'SINGALAND',
    originId: 'o1',
    originCode: 'ORG',
    origin: 'ORIGIN',
    destination: 'DEST',
    truckPlate: 'B1',
    quantityMt: qtyMt,
    quantityKg: qtyMt * 1000,
    orderedQtyMt: null,
    dispatchedQtyMt: qtyMt,
    receivedQtyMt: qtyMt,
    acceptedQtyMt: qtyMt,
    status: 'delivered' as const,
    purchasePriceIdrPerMt: null,
    salesPriceIdrPerMt: null,
    truckingCostIdr: null,
    operationalCostIdr: null,
    notes: null,
    source: 'manual' as const,
    createdAt: `2026-01-${day}T00:00:00.000Z`,
    updatedAt: null,
  })
  // 5 MT deposit then deliveries 5.48 + 2.99 = 8.47 → 3.47 MT over-delivery,
  // but we need the two entries to be 5.48 and 2.99 individually. Use a 0 base
  // deposit so each delivery is fully an over-delivery entry.
  const deliveries = [mkDelivery('mix-dA', 'DEL-MIX-A', 5.48, '02'), mkDelivery('mix-dB', 'DEL-MIX-B', 2.99, '03')]
  const deposits = [baseDeposit]
  const first = computeDepositLedger(deposits, deliveries, [])
  const entryA = first.overloading.find((e) => e.deliveryId === 'mix-dA')!
  const entryB = first.overloading.find((e) => e.deliveryId === 'mix-dB')!
  assert.ok(entryA && entryB, 'both over-delivery entries derived')
  const settlements = [
    { factoryId, overloadingEntryId: entryA.id, type: 'paid' as const, settlementDate: '2026-01-04', referenceNo: 'SET-A' },
    { factoryId, overloadingEntryId: entryB.id, type: 'deduct_from_next_deposit' as const, settlementDate: '2026-01-04', referenceNo: 'DED-B' },
  ]
  // Add the new 50 MT deposit AFTER the deliveries/settlements.
  const result = computeDepositLedger([...deposits, newDeposit], deliveries, settlements)
  check('A marked Paid is never deducted', () => near(result.totals.overloadingPaidMt, 5.48, 'paid'))
  check('Only B deducted from new deposit', () => near(result.totals.overloadingDeductedMt, 2.99, 'deducted'))
  check('New deposit 50 reduced by 2.99 only → available 47.01', () =>
    near(result.totals.availableBalanceMt, 47.01, 'available'))
  check('Nothing outstanding after mixed settlement', () =>
    near(result.totals.outstandingOverloadingMt, 0, 'outstanding'))

  // Scenario 4: a second later deposit must NOT re-apply B's deduction.
  const laterDeposit = { ...baseDeposit, id: 'mix-dep-2', referenceNo: 'DEP-MIX-2', date: '2026-02-01', quantityMt: 30 }
  const result2 = computeDepositLedger([...deposits, newDeposit, laterDeposit], deliveries, settlements)
  check('Second deposit not reduced again (47.01 + 30 = 77.01)', () =>
    near(result2.totals.availableBalanceMt, 77.01, 'no double deduction'))
  check('Deducted total still 2.99 (no double)', () =>
    near(result2.totals.overloadingDeductedMt, 2.99, 'deducted once'))

  // Scenario 5: a different factory with its own deduct stays independent.
  const otherFactoryDelivery = { ...mkDelivery('mix-dC', 'DEL-MIX-C', 4, '05'), factoryId: 'f-other', factory: 'OTHER', supplierId: 'f-other' }
  const otherDeposit = { ...baseDeposit, id: 'mix-dep-o', referenceNo: 'DEP-O', date: '2026-01-01', factoryId: 'f-other', factory: 'OTHER', quantityMt: 0 }
  const otherNew = { ...otherDeposit, id: 'mix-dep-o2', referenceNo: 'DEP-O2', date: '2026-01-10', quantityMt: 20 }
  const firstOther = computeDepositLedger([otherDeposit], [otherFactoryDelivery], [])
  const entryC = firstOther.overloading.find((e) => e.deliveryId === 'mix-dC')!
  const otherSettle = [{ factoryId: 'f-other', overloadingEntryId: entryC.id, type: 'deduct_from_next_deposit' as const, settlementDate: '2026-01-06', referenceNo: 'DED-C' }]
  const resultOther = computeDepositLedger([otherDeposit, otherNew], [otherFactoryDelivery], otherSettle)
  check('Other factory: its own 4 MT deducted (20 − 4 = 16)', () =>
    near(resultOther.totals.availableBalanceMt, 16, 'independent factory'))
}

console.log('Settlement keyed by deliveryId survives deposit shifting over-delivery')
{
  // Regression: a delivery is over-delivering, user marks it PAID, THEN a deposit
  // is posted that absorbs the over-delivery. The paid decision must stay
  // attached (keyed by stable deliveryId) and never become a deposit deduction.
  const f = 'f-deliv'
  const delivery = {
    id: 'd-deliv', referenceNo: 'REF-D', deliveryCode: 'REF-D', date: '2026-12-01',
    factoryId: f, factory: 'X', quantityMt: 5,
  }
  const deposit = { id: 'dep-deliv', referenceNo: 'DEP-D', date: '2026-12-10', factoryId: f, factory: 'X', type: 'deposit' as const, quantityMt: 50 }
  // Settlement keyed by deliveryId (new format).
  const paidByDelivery = [{ factoryId: f, overloadingEntryId: 'ol-d-deliv', deliveryId: 'd-deliv', type: 'paid' as const, settlementDate: '2026-12-05', referenceNo: 'S-D' }]
  const res = computeDepositLedger([deposit], [delivery], paidByDelivery)
  check('paid stays paid (5), deducted 0', () => {
    near(res.totals.overloadingPaidMt, 5, 'paid')
    near(res.totals.overloadingDeductedMt, 0, 'deducted')
  })
  check('deposit available = 50 (paid never reduces deposit)', () =>
    near(res.totals.availableBalanceMt, 50, 'available'))

  // Legacy entry-id-only settlement still resolves (back-compat).
  const paidByEntry = [{ factoryId: f, overloadingEntryId: 'ol-d-deliv', type: 'paid' as const, settlementDate: '2026-12-05', referenceNo: 'S-D2' }]
  const res2 = computeDepositLedger([deposit], [delivery], paidByEntry)
  check('legacy entryId paid still works (deducted 0)', () =>
    near(res2.totals.overloadingDeductedMt, 0, 'legacy deducted'))
}

console.log('Same-day deposit + delivery: Paid leaves deposit whole, Deduct reduces it')
{
  // Regression: deposit and delivery share a date. The delivery must be
  // evaluated against the prior balance so the over-delivery exists and the
  // settlement decision applies.
  const f = 'f-sameday'
  const dep0 = { id: 'sd0', referenceNo: 'D0', date: '2026-11-20', factoryId: f, factory: 'X', type: 'deposit' as const, quantityMt: 25.33 }
  const del = { id: 'sd-del', referenceNo: 'SD', deliveryCode: 'SD', date: '2026-12-01', factoryId: f, factory: 'X', quantityMt: 31.73 }
  const dep1 = { id: 'sd1', referenceNo: 'D1', date: '2026-12-01', factoryId: f, factory: 'X', type: 'deposit' as const, quantityMt: 50 }
  const entry = computeDepositLedger([dep0, dep1], [del], []).overloading.find(e=>e.factoryId===f)!
  check('over-delivery 6.4 derived despite same-day deposit', () => near(entry.quantityMt, 6.4, 'over'))

  const paid = computeDepositLedger([dep0, dep1], [del], [{ factoryId:f, overloadingEntryId:entry.id, deliveryId:'sd-del', type:'paid', settlementDate:'2026-12-01', referenceNo:'S' }])
  check('PAID same-day → available 50000 Kg (50 MT)', () => near(paid.totals.availableBalanceMt, 50, 'paid available'))
  check('PAID same-day → deducted 0', () => near(paid.totals.overloadingDeductedMt, 0, 'paid deducted'))

  const deduct = computeDepositLedger([dep0, dep1], [del], [{ factoryId:f, overloadingEntryId:entry.id, deliveryId:'sd-del', type:'deduct_from_next_deposit', settlementDate:'2026-12-01', referenceNo:'D' }])
  check('DEDUCT same-day → available 43600 Kg (43.6 MT)', () => near(deduct.totals.availableBalanceMt, 43.6, 'deduct available'))
  check('DEDUCT same-day → deducted 6.4', () => near(deduct.totals.overloadingDeductedMt, 6.4, 'deduct amount'))
}

console.log('Ledger integrity')
check('paid ledger has deposit+delivery+settlement rows', () => {
  const types = new Set(paid.ledger.map((row) => row.type))
  assert.ok(types.has('deposit') && types.has('delivery') && types.has('settlement'))
})
check('deduct ledger records a deposit_deduction settlement', () => {
  assert.ok(deduct.settlements.some((s) => s.type === 'deposit_deduction'))
})
check('paid available equals gross − funded deliveries', () => {
  const funded = paid.ledger
    .filter((r) => r.type === 'delivery')
    .reduce((s, r) => s + r.deliveryDeductionMt, 0)
  near(paid.totals.grossDepositsMt - funded, paid.totals.availableBalanceMt, 'balance identity')
})
check('running balance ends at available balance', () => {
  const lastDepositRow = [...paid.ledger].reverse().find((r) => r.type === 'deposit')
  near(lastDepositRow!.balanceMt, paid.totals.availableBalanceMt, 'final balance')
})

console.log('Per-month opening/closing breakdown (carry-over, unified engine)')
{
  const f = 'f-monthly'
  const dep = { id: 'm0', referenceNo: 'D0', date: '2026-11-05', factoryId: f, factory: 'STD', type: 'deposit' as const, quantityMt: 30 }
  const nov = { id: 'm-nov', referenceNo: 'N', deliveryCode: 'N', date: '2026-11-20', factoryId: f, factory: 'STD', quantityMt: 9.5 }
  const dec = { id: 'm-dec', referenceNo: 'DE', deliveryCode: 'DE', date: '2026-12-10', factoryId: f, factory: 'STD', quantityMt: 10.5 }
  const r = computeDepositLedger([dep], [nov, dec], [])
  const novRow = r.monthly.find((m) => m.factoryId === f && m.month === '2026-11')!
  const decRow = r.monthly.find((m) => m.factoryId === f && m.month === '2026-12')!
  check('Nov opening 0, closing 20.5 (30 − 9.5)', () => {
    near(novRow.openingMt, 0, 'nov open')
    near(novRow.closingMt, 20.5, 'nov close')
  })
  check('Dec opening = Nov closing (20.5 carried over)', () => near(decRow.openingMt, 20.5, 'dec open'))
  check('Dec delivery 10.5 deducts from carried-over → closing 10', () => {
    near(decRow.deliveryDeductionsMt, 10.5, 'dec deduct')
    near(decRow.closingMt, 10, 'dec close')
    near(decRow.overloadingExcessMt, 0, 'no overloading')
  })
  check('no overloading created for carried-over-funded delivery', () => near(r.totals.totalOverloadingMt, 0, 'ol zero'))

  // Scenario C: delivery exceeds carried-over balance → only excess overloads.
  const decBig = { id: 'm-decb', referenceNo: 'DB', deliveryCode: 'DB', date: '2026-12-10', factoryId: f, factory: 'STD', quantityMt: 25 }
  const r2 = computeDepositLedger([dep], [nov, decBig], [])
  const decBigRow = r2.monthly.find((m) => m.factoryId === f && m.month === '2026-12')!
  check('excess-only overloading (25 − 20.5 = 4.5)', () => {
    near(decBigRow.overloadingExcessMt, 4.5, 'excess')
    near(decBigRow.closingMt, 0, 'zero balance')
    near(r2.totals.totalOverloadingMt, 4.5, 'ol 4.5')
  })

  // Idempotent: recomputing yields identical breakdown.
  const r3 = computeDepositLedger([dep], [nov, dec], [])
  check('recompute is idempotent (no duplicate carry-over)', () => {
    near(r3.monthly.find((m) => m.month === '2026-12')!.closingMt, decRow.closingMt, 'idempotent close')
    assert.equal(r3.monthly.length, r.monthly.length)
  })

  // Year boundary Dec→Jan.
  const jan = { id: 'm-jan', referenceNo: 'J', deliveryCode: 'J', date: '2027-01-10', factoryId: f, factory: 'STD', quantityMt: 10 }
  const r4 = computeDepositLedger([dep], [nov, dec, jan], [])
  check('Dec→Jan year boundary carries 10 into Jan, closing 0', () => {
    const j = r4.monthly.find((m) => m.month === '2027-01')!
    near(j.openingMt, 10, 'jan open')
    near(j.closingMt, 0, 'jan close')
  })
}

console.log(`\nAll ${passed} checks passed.`)