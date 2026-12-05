import assert from 'node:assert/strict'
import {
  allocateDeliveryReferences,
  allocateDeliveryReference,
  buildDeliveryCode,
  formatDeliveryDateCode,
  formatSequence,
  getDeliveryCode,
  peekDeliveryCode,
  peekNextSequence,
  rebuildDeliveryCode,
  synchronizeDeliveryCodes,
} from '../src/lib/referenceCode.ts'
import type { Dataset, Delivery } from '../src/types.ts'

// Mock localStorage for Node.js test environment
const store = new Map<string, string>()
globalThis.localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value) },
  removeItem: (key: string) => { store.delete(key) },
  clear: () => { store.clear() },
  length: 0,
  key: () => null,
} as unknown as Storage

let passed = 0
function check(label: string, fn: () => void) {
  fn()
  passed += 1
  console.log('  ok -', label)
}

function emptyDataset(): Dataset {
  return {
    meta: {
      name: 'test', source: 'test', sourceUrl: 'test', fetchedAt: '2026-11-24T00:00:00Z',
      recordCount: 0, firstDate: null, lastDate: null, quantityUnit: 'KG', notes: 'test',
    },
    factories: [], buyers: [], originRegions: [], destinations: [], localDestinations: [],
    deliveries: [], factoryTransactions: [], overloadingRecords: [],
    settings: { monthlyTargetMt: 0, currency: 'IDR', companyName: 'BBM' },
  }
}

function makeDelivery(overrides: Partial<Delivery>): Delivery {
  return {
    id: 'd', referenceNo: '', deliveryCode: null, sequenceNumber: null, commodityCode: 'PKS',
    date: '2026-12-01', year: 2026, month: '2026-12', week: 1, weekOfMonth: 1,
    factoryId: 'f', factory: 'WNL', buyerId: 'b', buyer: 'Buyer', buyerCode: 'BMBS',
    supplierId: '', supplier: '', originId: 'o', originCode: 'SPT', origin: 'Sampit',
    destination: '', truckPlate: 'A', vehicleCode: null, quantityMt: 1, quantityKg: 1000,
    orderedQtyMt: null, dispatchedQtyMt: null, receivedQtyMt: null, acceptedQtyMt: null,
    status: 'delivered', purchasePriceIdrPerMt: null, salesPriceIdrPerMt: null,
    truckingCostIdr: null, operationalCostIdr: null, notes: null, source: 'manual',
    createdAt: '2026-12-01T00:00:00Z', updatedAt: null, ...overrides,
  }
}

console.log('Format helpers')
check('formatSequence pads to 3 digits (001)', () => assert.equal(formatSequence(1), '001'))
check('formatSequence (042)', () => assert.equal(formatSequence(42), '042'))
check('formatSequence does not truncate > 999', () => assert.equal(formatSequence(1234), '1234'))
check('formatDeliveryDateCode 2026-12-01 -> 011226', () =>
  assert.equal(formatDeliveryDateCode('2026-12-01'), '011226'))

console.log('buildDeliveryCode new format [SEQ]-[FACTORY]-[BUYER]-[ORIGIN]-[DDMMYY]')
check('full: 001-WNL-BMBS-SPT-011226', () => {
  assert.equal(
    buildDeliveryCode({ sequence: 1, factoryCode: 'WNL', buyerCode: 'BMBS', originCode: 'SPT', date: '2026-12-01' }),
    '001-WNL-BMBS-SPT-011226',
  )
})
check('missing factory -> FAC', () => {
  assert.equal(
    buildDeliveryCode({ sequence: 1, factoryCode: '', buyerCode: 'BMBS', originCode: 'SPT', date: '2026-12-01' }),
    '001-FAC-BMBS-SPT-011226',
  )
})
check('missing buyer -> BUY', () => {
  assert.equal(
    buildDeliveryCode({ sequence: 1, factoryCode: 'WNL', buyerCode: '', originCode: 'SPT', date: '2026-12-01' }),
    '001-WNL-BUY-SPT-011226',
  )
})
check('missing origin -> ORG', () => {
  assert.equal(
    buildDeliveryCode({ sequence: 1, factoryCode: 'WNL', buyerCode: 'BMBS', originCode: '', date: '2026-12-01' }),
    '001-WNL-BMBS-ORG-011226',
  )
})
check('sanitizes special chars', () => {
  assert.equal(
    buildDeliveryCode({ sequence: 1, factoryCode: 'wnl !', buyerCode: 'bm bs', originCode: 'spt', date: '2026-12-01' }),
    '001-WNL-BMBS-SPT-011226',
  )
})

console.log('peek helpers')
check('peekNextSequence returns 1 for empty', () => assert.equal(peekNextSequence(emptyDataset(), '2026-12-01'), 1))
check('peekDeliveryCode builds from peeked sequence', () => {
  assert.equal(
    peekDeliveryCode(emptyDataset(), { factoryCode: 'WNL', buyerCode: 'BMBS', originCode: 'SPT', date: '2026-12-01' }),
    '001-WNL-BMBS-SPT-011226',
  )
})

console.log('getDeliveryCode fallbacks')
check('uses deliveryCode when present', () =>
  assert.equal(getDeliveryCode({ deliveryCode: '001-WNL-BMBS-SPT-011226' } as never), '001-WNL-BMBS-SPT-011226'))
check('falls back to referenceNo', () =>
  assert.equal(getDeliveryCode({ deliveryCode: null, referenceNo: 'REF-9' } as never), 'REF-9'))

console.log('rebuildDeliveryCode preserves sequence, updates parts')
check('buyer change keeps sequence 001', () => {
  assert.equal(
    rebuildDeliveryCode({ sequenceNumber: 1, factoryCode: 'WNL', buyerCode: 'VAN', originCode: 'SPT', date: '2026-12-01' }),
    '001-WNL-VAN-SPT-011226',
  )
})
check('origin + date change keeps sequence 001', () => {
  assert.equal(
    rebuildDeliveryCode({ sequenceNumber: 1, factoryCode: 'WNL', buyerCode: 'VAN', originCode: 'BJM', date: '2026-12-02' }),
    '001-WNL-VAN-BJM-021226',
  )
})

console.log(`\nAll ${passed} sync reference code checks passed.`)

;(async () => {
  localStorage.clear()

  const r1 = await allocateDeliveryReference(emptyDataset(), { factoryCode: 'WNL', buyerCode: 'BMBS', originCode: 'SPT', date: '2026-12-01' })
  assert.equal(r1.sequence, 1)
  assert.equal(r1.code, '001-WNL-BMBS-SPT-011226')
  console.log('  ok - allocate first of day -> 001')

  const rBlock = await allocateDeliveryReferences(emptyDataset(), { factoryCode: 'PMK', buyerCode: 'BMBS', originCode: 'SPT', date: '2026-12-01' }, 2)
  assert.equal(rBlock[0].sequence, 2)
  assert.equal(rBlock[1].sequence, 3)
  console.log('  ok - daily sequence increments across factories')

  // Different day resets to 001
  localStorage.clear()
  const rNextDay = await allocateDeliveryReference(emptyDataset(), { factoryCode: 'WNL', buyerCode: 'BMBS', originCode: 'SPT', date: '2026-12-02' })
  assert.equal(rNextDay.sequence, 1)
  assert.equal(rNextDay.code, '001-WNL-BMBS-SPT-021226')
  console.log('  ok - new day resets to 001')

  // Synchronization
  localStorage.clear()
  const sync = synchronizeDeliveryCodes({
    ...emptyDataset(),
    deliveries: [makeDelivery({ id: 'x', referenceNo: 'LEGACY-REF', deliveryCode: null, sequenceNumber: null })],
  })
  assert.equal(sync.synced, 1)
  assert.equal(sync.dataset.deliveries[0].deliveryCode, 'LEGACY-REF')
  console.log('  ok - sync backfills from referenceNo')

  const syncGen = synchronizeDeliveryCodes({
    ...emptyDataset(),
    deliveries: [makeDelivery({ id: 'y', referenceNo: '', deliveryCode: null, sequenceNumber: null })],
  })
  assert.equal(syncGen.dataset.deliveries[0].deliveryCode, '001-WNL-BMBS-SPT-011226')
  assert.equal(syncGen.dataset.deliveries[0].sequenceNumber, 1)
  console.log('  ok - sync generates new code when both missing')

  console.log('All reference code checks passed.')
})()