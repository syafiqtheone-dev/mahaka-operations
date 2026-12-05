import assert from 'node:assert/strict'
import { buildWeeklyPeriods, getDefaultFilters } from '../src/lib/dataEngine.ts'
import { currentMonth, shiftMonth, weekOfMonth } from '../src/lib/format.ts'

let passed = 0
const check = (label: string, fn: () => void) => { fn(); passed += 1; console.log('  ok -', label) }

const deliveries = [
  { id: '1', date: '2026-11-03', week: 45, month: '2026-11', quantityMt: 10, acceptedQtyMt: 10 },
  { id: '2', date: '2026-11-07', week: 45, month: '2026-11', quantityMt: 20, acceptedQtyMt: 20 },
  { id: '3', date: '2026-11-08', week: 46, month: '2026-11', quantityMt: 30, acceptedQtyMt: 30 },
  { id: '4', date: '2026-11-14', week: 46, month: '2026-11', quantityMt: 40, acceptedQtyMt: 40 },
  { id: '5', date: '2026-11-15', week: 47, month: '2026-11', quantityMt: 50, acceptedQtyMt: 50 },
  { id: '6', date: '2026-11-21', week: 47, month: '2026-11', quantityMt: 60, acceptedQtyMt: 60 },
  { id: '7', date: '2026-11-22', week: 48, month: '2026-11', quantityMt: 70, acceptedQtyMt: 70 },
  { id: '8', date: '2026-11-30', week: 48, month: '2026-11', quantityMt: 80, acceptedQtyMt: 80 },
  // A December delivery (should be excluded from November).
  { id: '9', date: '2026-12-05', week: 49, month: '2026-12', quantityMt: 0, acceptedQtyMt: null },
] as any[]

console.log('== Monthly reporting verification ==')

check('weekly periods: exactly 4 entries Week 1-4', () => {
  const result = buildWeeklyPeriods(deliveries, 1500)
  assert.equal(result.length, 4)
  assert.deepEqual(result.map((p) => p.label), ['Week 1', 'Week 2', 'Week 3', 'Week 4'])
})

const novOnly = deliveries.filter((d) => d.month === '2026-11')

check('weekly period boundaries (1-7, 8-14, 15-21, 22-30)', () => {
  const result = buildWeeklyPeriods(novOnly, 1500)
  assert.equal(result[0].quantityMt, 30) // Nov 3 + Nov 7
  assert.equal(result[1].quantityMt, 70) // Nov 8 + Nov 14
  assert.equal(result[2].quantityMt, 110) // Nov 15 + Nov 21
  assert.equal(result[3].quantityMt, 150) // Nov 22 + Nov 30
})

check('weekly periods sum to monthly total', () => {
  const result = buildWeeklyPeriods(novOnly, 1500)
  const sum = result.reduce((a, p) => a + p.quantityMt, 0)
  const monthTotal = deliveries.filter((d) => d.month === '2026-11').reduce((a, d) => a + d.quantityMt, 0)
  assert.equal(sum, monthTotal)
})

check('December (no November data) returns zeros', () => {
  const result = buildWeeklyPeriods(deliveries.filter((d) => d.month === '2026-12'), 1500)
  assert.equal(result.length, 4)
  assert.ok(result.every((p) => p.quantityMt === 0))
})

check('weekly target = monthlyTarget / 4', () => {
  const result = buildWeeklyPeriods(novOnly, 1500)
  assert.ok(result.every((p) => p.targetMt === 375))
})

check('no ISO week labels used', () => {
  const result = buildWeeklyPeriods(novOnly, 1500)
  assert.ok(!result.some((p) => /^W\d/.test(p.label)))
})

check('empty month -> all zero', () => {
  const result = buildWeeklyPeriods([], 1500)
  assert.equal(result.length, 4)
  assert.ok(result.every((p) => p.quantityMt === 0 && p.trips === 0))
})

check('default filters month = current month', () => {
  const filters = getDefaultFilters({ deliveries: [] })
  assert.equal(filters.month, currentMonth())
})

check('shiftMonth year rollover', () => {
  assert.equal(shiftMonth('2026-11', 1), '2026-12')
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.equal(shiftMonth('2026-11', 0), '2026-11')
})

check('currentMonth returns YYYY-MM', () => {
  assert.match(currentMonth(), /^\d{4}-\d{2}$/)
})

check('weekOfMonth maps day ranges 1-7..22-end to 1-4', () => {
  assert.equal(weekOfMonth('2026-11-01'), 1)
  assert.equal(weekOfMonth('2026-11-07'), 1)
  assert.equal(weekOfMonth('2026-11-08'), 2)
  assert.equal(weekOfMonth('2026-11-14'), 2)
  assert.equal(weekOfMonth('2026-11-15'), 3)
  assert.equal(weekOfMonth('2026-11-21'), 3)
  assert.equal(weekOfMonth('2026-11-22'), 4)
  assert.equal(weekOfMonth('2026-11-30'), 4)
})

console.log(`\nAll ${passed} monthly reporting checks passed.`)
