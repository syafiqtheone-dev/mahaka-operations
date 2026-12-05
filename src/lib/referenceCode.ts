import type { Dataset, Delivery } from '../types'

export const COMPANY_CODE = 'BBM'

export const PRIMARY_COMMODITY = 'PKS'

export const COMMODITY_CODES: Record<string, string> = {
  PKS: 'Palm Kernel Shell',
  PKE: 'Palm Kernel Expeller',
  COL: 'Coal',
  CHR: 'Charcoal',
}

const SEQUENCE_STORAGE_KEY = 'bbm-pks-bi-sequence-v2'
const SEQUENCE_LOCK_NAME = 'bbm-pks-bi-sequence-lock-v2'

// Daily sequence store: { 'YYYY-MM-DD': lastAllocatedSequence }
type SequenceStore = Record<string, number>

function readSequenceStore(): SequenceStore {
  try {
    const raw = localStorage.getItem(SEQUENCE_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return {}
    return parsed as SequenceStore
  } catch {
    return {}
  }
}

function writeSequenceStore(store: SequenceStore) {
  localStorage.setItem(SEQUENCE_STORAGE_KEY, JSON.stringify(store))
}

function sanitizeSegment(value: string | null | undefined) {
  return (value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Three-digit zero-padded sequence (001, 002, …). */
export function formatSequence(sequence: number) {
  return String(sequence).padStart(3, '0')
}

/**
 * Formats an ISO date (YYYY-MM-DD) into the DDMMYY segment used by the code.
 * Parsed component-wise so the result is stable regardless of timezone.
 */
export function formatDeliveryDateCode(date: string | null | undefined) {
  if (!date) return '000000'
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date.trim())
  if (!match) return '000000'
  const [, year, month, day] = match
  return `${day}${month}${year.slice(-2)}`
}

export interface DeliveryCodeParts {
  sequence: number
  factoryCode: string
  buyerCode: string
  originCode: string
  date: string
}

/**
 * New reference code format: `[SEQ]-[FACTORY]-[BUYER]-[ORIGIN]-[DDMMYY]`
 * e.g. `001-WNL-BMBS-SPT-011226`.
 */
export function buildDeliveryCode(parts: DeliveryCodeParts) {
  return [
    formatSequence(parts.sequence),
    sanitizeSegment(parts.factoryCode) || 'FAC',
    sanitizeSegment(parts.buyerCode) || 'BUY',
    sanitizeSegment(parts.originCode) || 'ORG',
    formatDeliveryDateCode(parts.date),
  ].join('-')
}

/** Effective reference code for a record: the standardized code, else the legacy reference. */
export function getDeliveryCode(delivery: Delivery) {
  return delivery.deliveryCode ?? delivery.referenceNo
}

/** The calendar-day key (YYYY-MM-DD) a sequence is scoped to. */
function dayKey(date: string | null | undefined) {
  return (date ?? '').slice(0, 10) || 'unknown'
}

/** Highest sequence already used by existing records created on `date`. */
function maxExistingSequenceForDay(dataset: Dataset, date: string) {
  const key = dayKey(date)
  let max = 0
  for (const delivery of dataset.deliveries) {
    if (dayKey(delivery.date) !== key) continue
    if (typeof delivery.sequenceNumber === 'number' && delivery.sequenceNumber > max) {
      max = delivery.sequenceNumber
    }
  }
  return max
}

/** The sequence a new delivery on `date` would receive. Does not mutate state. */
export function peekNextSequence(dataset: Dataset, date: string) {
  const key = dayKey(date)
  const stored = readSequenceStore()[key] ?? 0
  return Math.max(stored, maxExistingSequenceForDay(dataset, date)) + 1
}

/** Provisional code shown in the form preview. Confirmed on save. */
export function peekDeliveryCode(
  dataset: Dataset,
  parts: Omit<DeliveryCodeParts, 'sequence'>,
) {
  return buildDeliveryCode({
    ...parts,
    sequence: peekNextSequence(dataset, parts.date),
  })
}

export interface AllocateResult {
  sequence: number
  code: string
}

async function withSequenceLock<T>(fn: () => T): Promise<T> {
  const hasLocks =
    typeof navigator !== 'undefined' &&
    typeof navigator.locks?.request === 'function'
  if (hasLocks) {
    const holder: { value?: T } = {}
    await navigator.locks.request(SEQUENCE_LOCK_NAME, { mode: 'exclusive' }, () => {
      holder.value = fn()
    })
    return holder.value as T
  }
  return fn()
}

/**
 * Atomically allocates a contiguous block of `count` sequence numbers scoped to
 * the creation date and builds one reference code per truck. The whole block is
 * reserved under a single exclusive lock and persisted with one write, so a
 * multi-truck submission can never hand out duplicate codes even when several
 * users submit concurrently. The counter is monotonic per day; deleted
 * deliveries never free a number.
 */
export async function allocateDeliveryReferences(
  dataset: Dataset,
  parts: Omit<DeliveryCodeParts, 'sequence'>,
  count: number,
): Promise<AllocateResult[]> {
  const total = Math.max(1, Math.floor(count))
  const key = dayKey(parts.date)
  const compute = (): AllocateResult[] => {
    const store = readSequenceStore()
    const stored = store[key] ?? 0
    const existing = maxExistingSequenceForDay(dataset, parts.date)
    const base = Math.max(stored, existing)
    const results: AllocateResult[] = []
    for (let offset = 1; offset <= total; offset += 1) {
      const sequence = base + offset
      results.push({ sequence, code: buildDeliveryCode({ ...parts, sequence }) })
    }
    store[key] = base + total
    writeSequenceStore(store)
    return results
  }
  return withSequenceLock(compute)
}

export async function allocateDeliveryReference(
  dataset: Dataset,
  parts: Omit<DeliveryCodeParts, 'sequence'>,
): Promise<AllocateResult> {
  const [result] = await allocateDeliveryReferences(dataset, parts, 1)
  return result
}

/**
 * Rebuilds a record's reference code from its current parts while PRESERVING
 * its permanently-assigned sequence. Only the factory / buyer / origin / date
 * components change; the sequence never does.
 */
export function rebuildDeliveryCode(
  delivery: Pick<Delivery, 'sequenceNumber' | 'originCode' | 'date'> & {
    factoryCode?: string
    factory?: string
    buyerCode?: string
    buyer?: string
  },
): string {
  const sequence = delivery.sequenceNumber ?? 1
  return buildDeliveryCode({
    sequence,
    factoryCode: delivery.factoryCode ?? delivery.factory ?? '',
    buyerCode: delivery.buyerCode ?? delivery.buyer ?? '',
    originCode: delivery.originCode,
    date: delivery.date,
  })
}

/* ------------------------------------------------------------------ *
 * Delivery Recap Synchronization
 * ------------------------------------------------------------------ */
export interface SyncResult {
  dataset: Dataset
  synced: number
  newMaxSequence: number
}

/**
 * Ensures every delivery has a consistent deliveryCode / referenceNo /
 * sequenceNumber triplet. Existing codes are preserved; only records missing a
 * code get one generated. The sequence counter is advanced to cover any newly
 * allocated sequences so future allocations never collide.
 */
export function synchronizeDeliveryCodes(dataset: Dataset): SyncResult {
  let synced = 0
  let maxSequence = 0

  for (const d of dataset.deliveries) {
    if (typeof d.sequenceNumber === 'number' && d.sequenceNumber > maxSequence) {
      maxSequence = d.sequenceNumber
    }
  }

  const deliveries = dataset.deliveries.map((delivery) => {
    let code = delivery.deliveryCode
    let reference = delivery.referenceNo
    let sequence = delivery.sequenceNumber
    let changed = false

    if (code) {
      if (reference !== code) {
        reference = code
        changed = true
      }
    } else if (reference) {
      code = reference
      changed = true
    } else {
      maxSequence += 1
      sequence = maxSequence
      code = buildDeliveryCode({
        sequence,
        factoryCode: delivery.factory,
        buyerCode: delivery.buyerCode ?? delivery.buyer ?? '',
        originCode: delivery.originCode,
        date: delivery.date,
      })
      reference = code
      changed = true
    }

    if (sequence == null) {
      const match = /^(\d+)-/.exec(code)
      if (match) {
        sequence = Number(match[1])
        changed = true
      }
    }
    if (typeof sequence === 'number' && sequence > maxSequence) {
      maxSequence = sequence
    }

    if (changed) {
      synced += 1
      return { ...delivery, deliveryCode: code, referenceNo: reference, sequenceNumber: sequence }
    }
    return delivery
  })

  return {
    dataset: { ...dataset, deliveries },
    synced,
    newMaxSequence: maxSequence,
  }
}