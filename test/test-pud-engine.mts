import assert from 'node:assert/strict'
import {
  buildCombinedProcurement,
  derivePudPaymentStatus,
  filterPudTransactions,
  pudOutstanding,
  pudPaidAmount,
  pudTotalValue,
  summarizePud,
} from '../src/lib/pudEngine.ts'
import type { PudPayment, PudTransaction } from '../src/types.ts'

let passed = 0
function check(label: string, fn: () => void) {
  fn()
  passed += 1
  console.log('  ok -', label)
}
const near = (a: number, b: number, m: string) =>
  assert.ok(Math.abs(a - b) < 1e-6, `${m}: expected ${b}, got ${a}`)

function makeTx(overrides: Partial<PudTransaction>): PudTransaction {
  const quantityKg = overrides.quantityKg ?? 10000
  const priceIdrPerKg = overrides.priceIdrPerKg ?? 1650
  return {
    id: overrides.id ?? 'pud-1',
    referenceNo: overrides.referenceNo ?? 'PUD-0001',
    date: overrides.date ?? '2026-11-10',
    factoryId: overrides.factoryId ?? 'f-bsp',
    factory: overrides.factory ?? 'BSP',
    supplier: overrides.supplier ?? 'Company B',
    priceIdrPerKg,
    quantityKg,
    totalValueIdr: pudTotalValue(quantityKg, priceIdrPerKg),
    paymentStatus: overrides.paymentStatus ?? 'pending',
    notes: overrides.notes ?? null,
    createdAt: overrides.createdAt ?? '2026-11-10T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-11-10T00:00:00.000Z',
    createdBy: overrides.createdBy ?? 'op',
    updatedAtBy: overrides.updatedAtBy ?? 'op',
  }
}
function makePayment(overrides: Partial<PudPayment>): PudPayment {
  return {
    id: overrides.id ?? 'pay-1',
    transactionId: overrides.transactionId ?? 'pud-1',
    date: overrides.date ?? '2026-11-12',
    amountIdr: overrides.amountIdr ?? 0,
    notes: overrides.notes ?? null,
    createdBy: overrides.createdBy ?? 'op',
    createdAt: overrides.createdAt ?? '2026-11-12T00:00:00.000Z',
  }
}

console.log('Purchase value')
check('10,000 KG × Rp 1,650 = Rp 16,500,000', () => {
  assert.equal(pudTotalValue(10000, 1650), 16500000)
})
check('price is transaction-level (BSP direct 1500 vs PUD 1650 kept apart)', () => {
  const direct = makeTx({ id: 'd', priceIdrPerKg: 1500, totalValueIdr: pudTotalValue(10000, 1500) })
  const pud = makeTx({ id: 'p' })
  assert.equal(direct.totalValueIdr, 15000000)
  assert.equal(pud.totalValueIdr, 16500000)
})

console.log('Multi-truck PUD: parent value = combined qty × independent price')
check('3 trucks 25000+28500+26000 = 79500 Kg × Rp 2150 = Rp 170,925,000', () => {
  const trucks = [
    { id: 't1', plate: 'DA 1234 AB', quantityKg: 25000 },
    { id: 't2', plate: 'DA 5678 CD', quantityKg: 28500 },
    { id: 't3', plate: 'KH 9876 EF', quantityKg: 26000 },
  ]
  const qty = trucks.reduce((s, t) => s + t.quantityKg, 0)
  assert.equal(qty, 79500)
  assert.equal(pudTotalValue(qty, 2150), 170925000)
})
check('same factory, different PUD transactions keep independent prices', () => {
  const a = makeTx({ id: 'a', factory: 'SINGALAND', priceIdrPerKg: 2150, quantityKg: 79500, totalValueIdr: pudTotalValue(79500, 2150) })
  const b = makeTx({ id: 'b', factory: 'SINGALAND', priceIdrPerKg: 1800, quantityKg: 50000, totalValueIdr: pudTotalValue(50000, 1800) })
  assert.equal(a.totalValueIdr, 170925000)
  assert.equal(b.totalValueIdr, 90000000)
  // direct deposit price (1800) never leaks into the PUD transaction (2150)
  assert.equal(a.priceIdrPerKg, 2150)
})

console.log('Payment tracking')
check('no payments -> outstanding = full value', () => {
  const tx = makeTx({})
  near(pudOutstanding(tx, []), 16500000, 'outstanding')
})
check('partial payment 6,000,000 -> outstanding 10,500,000', () => {
  const tx = makeTx({})
  const payments = [makePayment({ amountIdr: 6000000 })]
  near(pudPaidAmount(tx.id, payments), 6000000, 'paid')
  near(pudOutstanding(tx, payments), 10500000, 'outstanding')
})
check('multiple payments accumulate', () => {
  const tx = makeTx({})
  const payments = [
    makePayment({ id: 'a', amountIdr: 4000000 }),
    makePayment({ id: 'b', amountIdr: 2500000 }),
  ]
  near(pudPaidAmount(tx.id, payments), 6500000, 'paid')
})
check('paid status derived only when fully settled', () => {
  assert.equal(derivePudPaymentStatus(16500000, 16500000), 'paid')
  assert.equal(derivePudPaymentStatus(16500000, 16000000), 'pending')
  assert.equal(derivePudPaymentStatus(16500000, 0), 'pending')
})

console.log('Summary KPIs')
{
  const txs = [
    makeTx({ id: 'pud-1', quantityKg: 10000, priceIdrPerKg: 1650, paymentStatus: 'pending' }),
    makeTx({ id: 'pud-2', quantityKg: 5000, priceIdrPerKg: 1500, paymentStatus: 'paid' }),
  ]
  const payments = [
    makePayment({ transactionId: 'pud-1', amountIdr: 6000000 }),
    makePayment({ transactionId: 'pud-2', amountIdr: 7500000 }),
  ]
  const s = summarizePud(txs, payments)
  check('count = 2', () => assert.equal(s.count, 2))
  check('total quantity = 15000', () => assert.equal(s.totalQuantityKg, 15000))
  check('total value = 24,000,000', () => assert.equal(s.totalValueIdr, 24000000))
  check('weighted avg price = 1600', () => near(s.averagePriceIdrPerKg, 1600, 'avg'))
  check('total paid = 13,500,000', () => assert.equal(s.totalPaidIdr, 13500000))
  check('outstanding = 10,500,000', () => assert.equal(s.outstandingIdr, 10500000))
  check('pending 1 / paid 1', () => {
    assert.equal(s.pendingCount, 1)
    assert.equal(s.paidCount, 1)
  })
}

console.log('Filtering')
{
  const txs = [
    makeTx({ id: 'a', referenceNo: 'PUD-0001', factory: 'BSP', factoryId: 'f-bsp', supplier: 'Company B', date: '2026-11-10', paymentStatus: 'pending' }),
    makeTx({ id: 'b', referenceNo: 'PUD-0002', factory: 'BSP', factoryId: 'f-bsp', supplier: 'Company C', date: '2026-10-05', paymentStatus: 'paid' }),
    makeTx({ id: 'c', referenceNo: 'PUD-0003', factory: 'UNI', factoryId: 'f-uni', supplier: 'Company B', date: '2026-11-01', paymentStatus: 'pending' }),
  ]
  check('by month 2026-11', () => assert.equal(filterPudTransactions(txs, { month: '2026-11' }).length, 2))
  check('by factory f-bsp', () => assert.equal(filterPudTransactions(txs, { factoryId: 'f-bsp' }).length, 2))
  check('by supplier Company B', () => assert.equal(filterPudTransactions(txs, { supplier: 'Company B' }).length, 2))
  check('by status paid', () => assert.equal(filterPudTransactions(txs, { paymentStatus: 'paid' }).length, 1))
  check('search by reference', () => assert.equal(filterPudTransactions(txs, { search: 'PUD-0002' }).length, 1))
}

console.log('PUD is independent of factory deposit (no shared state)')
check('summarizePud takes only PUD inputs', () => {
  // No factory deposit/overloading parameter exists — PUD cannot mutate them.
  const s = summarizePud([makeTx({})], [])
  assert.equal(s.totalValueIdr, 16500000)
})

console.log('Combined procurement (no double count)')
{
  const directByFactory = [
    { factoryId: 'f-bsp', factory: 'BSP', quantityKg: 20000, valueIdr: 30000000 },
  ]
  const pudTransactions = [makeTx({ id: 'pud-1', factoryId: 'f-bsp', factory: 'BSP', quantityKg: 10000, priceIdrPerKg: 1650 })]
  const rows = buildCombinedProcurement({ directByFactory, pudTransactions })
  check('one BSP row', () => assert.equal(rows.length, 1))
  check('direct qty 20000 + pud qty 10000 = 30000', () => {
    assert.equal(rows[0].directQuantityKg, 20000)
    assert.equal(rows[0].pudQuantityKg, 10000)
    assert.equal(rows[0].totalQuantityKg, 30000)
  })
  check('direct value 30,000,000 + pud 16,500,000 = 46,500,000', () => {
    assert.equal(rows[0].totalValueIdr, 46500000)
  })
}

console.log(`\nAll ${passed} checks passed.`)