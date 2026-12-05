import assert from 'node:assert/strict'
import {
  applyContainerStatusUpdate,
  buildFullContainerNumber,
  containerMonthTag,
  currentMonthKey,
  findExpeditionCollision,
  isActiveInMonth,
  isContainerComplete,
  normalizeContainerNumber,
  sanitizePrefix,
  selectMonthView,
  shiftMonth,
  summarizeContainers,
  validateContainerParts,
  validateCustomExpedition,
} from '../src/lib/containerEngine.ts'
import type { Container, ContainerCondition, Expedition, QuarantineStatus, TravelStatus } from '../src/types.ts'

let passed = 0
function check(label: string, fn: () => void) {
  fn()
  passed += 1
  console.log('  ok -', label)
}

function makeContainer(overrides: Partial<Container>): Container {
  const prefix = overrides.prefix ?? 'SPNU'
  const containerNumber = overrides.containerNumber ?? '2870621'
  return {
    id: overrides.id ?? `c-${containerNumber}`,
    expeditionId: overrides.expeditionId ?? 'exp-sp',
    expedition: overrides.expedition ?? 'Salam Pacific',
    prefix,
    containerNumber,
    fullContainerNumber: buildFullContainerNumber(prefix, containerNumber),
    origin: overrides.origin ?? 'SAMPIT',
    destination: overrides.destination ?? 'SURABAYA',
    travelStatus: overrides.travelStatus ?? 'planned',
    quarantineStatus: overrides.quarantineStatus ?? 'not_yet',
    condition: overrides.condition ?? 'stuffing',
    blNumber: overrides.blNumber ?? 'BL123',
    shipName: overrides.shipName ?? 'KM BBM 1',
    finalQuantityKg: overrides.finalQuantityKg ?? null,
    operationalMonth: overrides.operationalMonth ?? '2026-11',
    completionDate: overrides.completionDate ?? null,
    createdAt: overrides.createdAt ?? '2026-11-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-11-01T00:00:00.000Z',
    createdBy: overrides.createdBy ?? 'op',
    updatedAtBy: overrides.updatedAtBy ?? 'op',
  }
}

console.log('Container number generation & validation')
check('Salam Pacific SPNU + 2870621 -> SPNU2870621', () => {
  assert.equal(buildFullContainerNumber('spnu', '2870621'), 'SPNU2870621')
})
check('leading zeros preserved (0007123)', () => {
  assert.equal(normalizeContainerNumber('0007123'), '0007123')
  assert.equal(buildFullContainerNumber('SPNU', '0007123'), 'SPNU0007123')
})
check('prefix sanitized to letters only, upper-cased', () => {
  assert.equal(sanitizePrefix(' spnu-1 '), 'SPNU')
})
check('valid parts produce full number with no error', () => {
  const v = validateContainerParts('SPNU', '2870621')
  assert.equal(v.error, '')
  assert.equal(v.fullContainerNumber, 'SPNU2870621')
})
check('missing prefix rejected', () => {
  assert.match(validateContainerParts('', '2870621').error, /prefix is required/i)
})
check('non-letter prefix rejected', () => {
  assert.match(validateContainerParts('S1', '2870621').error, /2–4 letters/i)
})
check('too-few digits rejected', () => {
  assert.match(validateContainerParts('SPNU', '123').error, /6–10 digits/i)
})
check('non-digit number rejected', () => {
  assert.match(validateContainerParts('SPNU', '12a4567').error, /6–10 digits/i)
})

console.log('Completion rule (Condition = Completed only)')
check('Completed condition => complete (regardless of travel)', () => {
  assert.equal(isContainerComplete({ travelStatus: 'planned', condition: 'completed' }), true)
})
check('Arrived + Completed => complete', () => {
  assert.equal(isContainerComplete({ travelStatus: 'arrived', condition: 'completed' }), true)
})
check('Arrived + Full => not complete (carries over)', () => {
  assert.equal(isContainerComplete({ travelStatus: 'arrived', condition: 'full' }), false)
})
check('On Board + Completed => complete (travel ignored)', () => {
  assert.equal(isContainerComplete({ travelStatus: 'on_board', condition: 'completed' }), true)
})
check('Stuffing / Full => not complete', () => {
  assert.equal(isContainerComplete({ travelStatus: 'planned', condition: 'stuffing' }), false)
  assert.equal(isContainerComplete({ travelStatus: 'arrived', condition: 'full' }), false)
})

console.log('Monthly active view & carry-forward')
{
  const nov = '2026-11'
  const dec = '2026-12'
  const a = makeContainer({ containerNumber: '2870621', travelStatus: 'on_board', condition: 'full' }) // carry
  const b = makeContainer({
    containerNumber: '2870622',
    travelStatus: 'arrived',
    condition: 'completed',
    completionDate: '2026-11-20T00:00:00.000Z',
  }) // completed in Nov
  const c = makeContainer({ containerNumber: '2870623', travelStatus: 'planned', condition: 'stuffing' }) // carry
  const containers = [a, b, c]

  check('Nov active view shows all three', () => {
    assert.equal(isActiveInMonth(a, nov) && isActiveInMonth(b, nov) && isActiveInMonth(c, nov), true)
  })
  check('Dec active view excludes completed-in-Nov container', () => {
    assert.equal(isActiveInMonth(a, dec), true, 'a visible')
    assert.equal(isActiveInMonth(c, dec), true, 'c visible')
    assert.equal(isActiveInMonth(b, dec), false, 'b hidden')
  })
  check('completed container still reachable historically (Nov)', () => {
    assert.equal(isActiveInMonth(b, nov), true)
  })
  check('operational month never changes on carry-forward', () => {
    assert.equal(a.operationalMonth, nov)
    assert.equal(containerMonthTag(a, dec), 'carried')
    assert.equal(containerMonthTag(a, nov), 'new')
  })
  check('no duplicate records: containers length stays 3', () => {
    assert.equal(containers.length, 3)
    const decView = selectMonthView(containers, { month: dec })
    assert.equal(decView.length, 2)
  })
}

console.log('Completion recalculated when conditions met later')
{
  const container = makeContainer({
    containerNumber: '2870621',
    travelStatus: 'on_board',
    condition: 'full',
    operationalMonth: '2026-11',
  })
  check('unfinished container carries into Dec', () => {
    assert.equal(isActiveInMonth(container, '2026-12'), true)
  })
  // Simulate the container completing in December.
  container.travelStatus = 'arrived'
  container.condition = 'completed'
  container.completionDate = '2026-12-05T00:00:00.000Z'
  check('after completing in Dec it leaves Jan active view', () => {
    assert.equal(isActiveInMonth(container, '2026-12'), true)
    assert.equal(isActiveInMonth(container, '2027-01'), false)
  })
  check('original operational month preserved (2026-11)', () => {
    assert.equal(container.operationalMonth, '2026-11')
  })
}

console.log('Quick filters')
{
  const nov = '2026-11'
  const dec = '2026-12'
  const containers = [
    makeContainer({ containerNumber: '2870621', travelStatus: 'on_board', condition: 'full' }),
    makeContainer({
      containerNumber: '2870622',
      travelStatus: 'arrived',
      condition: 'completed',
      completionDate: '2026-11-20T00:00:00.000Z',
    }),
    makeContainer({ containerNumber: '2870623', travelStatus: 'planned', condition: 'stuffing' }),
  ]
  check('quick=new returns only containers registered in month', () => {
    const rows = selectMonthView(containers, { month: nov, quick: 'new' })
    assert.equal(rows.length, 3)
    const carried = selectMonthView(containers, { month: dec, quick: 'new' })
    assert.equal(carried.length, 0)
  })
  check('quick=carried returns only carried-forward in Dec', () => {
    const rows = selectMonthView(containers, { month: dec, quick: 'carried' })
    assert.equal(rows.length, 2)
  })
  check('quick=completed in Nov returns the completed one', () => {
    const rows = selectMonthView(containers, { month: nov, quick: 'completed' })
    assert.equal(rows.length, 1)
    assert.equal(rows[0].containerNumber, '2870622')
  })
  check('quick=pending excludes completed', () => {
    const rows = selectMonthView(containers, { month: nov, quick: 'pending' })
    assert.equal(rows.length, 2)
  })
  check('search matches full container number / BL / ship', () => {
    assert.equal(selectMonthView(containers, { month: nov, search: 'SPNU2870623' }).length, 1)
    assert.equal(selectMonthView(containers, { month: nov, search: 'bl123' }).length, 3)
  })
  check('expedition + status filters compose', () => {
    const rows = selectMonthView(containers, {
      month: nov,
      travelStatus: 'planned' as TravelStatus,
      condition: 'stuffing' as ContainerCondition,
    })
    assert.equal(rows.length, 1)
  })
}

console.log('KPI summary (no double counting)')
{
  const containers = [
    makeContainer({ containerNumber: '2870621', travelStatus: 'on_board', finalQuantityKg: 20000 }),
    makeContainer({
      containerNumber: '2870622',
      travelStatus: 'arrived',
      condition: 'completed',
      quarantineStatus: 'done' as QuarantineStatus,
      finalQuantityKg: 19500,
      completionDate: '2026-11-20T00:00:00.000Z',
    }),
    makeContainer({ containerNumber: '2870623', travelStatus: 'planned', finalQuantityKg: null }),
  ]
  const s = summarizeContainers(containers)
  check('total = 3 unique', () => assert.equal(s.total, 3))
  check('planned/onBoard/arrived = 1/1/1', () => {
    assert.equal(s.planned, 1)
    assert.equal(s.onBoard, 1)
    assert.equal(s.arrived, 1)
  })
  check('pending quarantine = 2 (only one Done)', () => assert.equal(s.pendingQuarantine, 2))
  check('completed = 1', () => assert.equal(s.completed, 1))
  check('total final quantity = 39500', () => assert.equal(s.totalFinalQuantityKg, 39500))
}

console.log('Month helpers')
check('shiftMonth +1', () => assert.equal(shiftMonth('2026-11', 1), '2026-12'))
check('shiftMonth -1 across year', () => assert.equal(shiftMonth('2027-01', -1), '2026-12'))
check('currentMonthKey format', () => assert.match(currentMonthKey(), /^\d{4}-\d{2}$/))

console.log('Custom expedition validation & dedupe')
check('valid custom expedition name + prefix', () => {
  const v = validateCustomExpedition('Custom Expedition A', 'mrtu')
  assert.equal(v.error, '')
  assert.equal(v.prefix, 'MRTU')
  assert.equal(v.name, 'Custom Expedition A')
})
check('empty name rejected', () => {
  assert.match(validateCustomExpedition('  ', 'MRTU').error, /name is required/i)
})
check('bad prefix rejected', () => {
  assert.match(validateCustomExpedition('Foo', 'M1').error, /2–4 letters/i)
})
check('collision on same prefix detected', () => {
  const existing: Expedition[] = [{ id: 'e1', name: 'Salam Pacific', prefix: 'SPNU' }]
  const hit = findExpeditionCollision(existing, 'Brand New', 'spnu')
  assert.equal(hit?.id, 'e1')
})
check('collision on same name detected (case-insensitive)', () => {
  const existing: Expedition[] = [{ id: 'e1', name: 'Salam Pacific', prefix: 'SPNU' }]
  const hit = findExpeditionCollision(existing, 'salam pacific', 'XXXX')
  assert.equal(hit?.id, 'e1')
})
check('unique pair returns null', () => {
  const existing: Expedition[] = [{ id: 'e1', name: 'Salam Pacific', prefix: 'SPNU' }]
  assert.equal(findExpeditionCollision(existing, 'Custom A', 'MRTU'), null)
})
check('edit ignores its own record', () => {
  const existing: Expedition[] = [{ id: 'e1', name: 'Salam Pacific', prefix: 'SPNU' }]
  assert.equal(findExpeditionCollision(existing, 'Salam Pacific', 'SPNU', 'e1'), null)
})

console.log('Inline status update (applyContainerStatusUpdate)')
check('origin-only change preserves other fields', () => {
  const c = makeContainer({ origin: 'SAMPIT', travelStatus: 'on_board' })
  const next = applyContainerStatusUpdate(c, { originId: 'o2' } as any, '2026-12-01T00:00:00.000Z')
  assert.equal(next.originId, 'o2')
  assert.equal(next.travelStatus, 'on_board', 'travel untouched')
  assert.equal(next.containerNumber, c.containerNumber, 'number untouched')
  assert.equal(next.updatedAt, '2026-12-01T00:00:00.000Z')
})
check('arriving + completed sets completionDate once', () => {
  const c = makeContainer({ travelStatus: 'on_board', condition: 'full' })
  const step1 = applyContainerStatusUpdate(c, { travelStatus: 'arrived' }, '2026-12-02T00:00:00.000Z')
  assert.equal(step1.completionDate, null, 'travel change alone does not complete')
  const step2 = applyContainerStatusUpdate(step1, { condition: 'completed' }, '2026-12-03T00:00:00.000Z')
  assert.equal(step2.completionDate, '2026-12-03T00:00:00.000Z')
  // A later unrelated change must not move the completionDate.
  const step3 = applyContainerStatusUpdate(step2, { quarantineStatus: 'done' }, '2026-12-04T00:00:00.000Z')
  assert.equal(step3.completionDate, '2026-12-03T00:00:00.000Z')
})
check('completed while still On Board (condition only)', () => {
  const c = makeContainer({ travelStatus: 'on_board', condition: 'stuffing' })
  const next = applyContainerStatusUpdate(c, { condition: 'completed' }, '2026-12-03T00:00:00.000Z')
  assert.equal(next.completionDate, '2026-12-03T00:00:00.000Z')
  assert.equal(isContainerComplete(next), true)
})
check('leaving completed clears completionDate (re-enters active view)', () => {
  const c = makeContainer({ travelStatus: 'arrived', condition: 'completed', completionDate: '2026-12-03T00:00:00.000Z' })
  const next = applyContainerStatusUpdate(c, { condition: 'full' }, '2026-12-05T00:00:00.000Z')
  assert.equal(next.completionDate, null)
  assert.equal(isContainerComplete(next), false)
})

console.log(`\nAll ${passed} checks passed.`)