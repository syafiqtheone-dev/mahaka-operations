import type { Dataset } from '../types'

/* ============================================================================
 * SHARED HELPERS — ids, month math, master-data option lookups.
 * ========================================================================== */

export function newId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function currentMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!m) return monthKey
  const d = new Date(Number(m[1]), Number(m[2]) - 1 + delta, 1)
  return currentMonthKey(d)
}

export function monthKeyLabel(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!m) return monthKey
  const d = new Date(Number(m[1]), Number(m[2]) - 1, 1)
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(d)
}

/** All distinct YYYY-MM months across operational records, newest first. */
export function collectMonths(dataset: Dataset): string[] {
  const set = new Set<string>()
  for (const d of dataset.deliveries) if (d.month) set.add(d.month)
  for (const t of dataset.factoryTransactions) if (t.date) set.add(t.date.slice(0, 7))
  for (const c of dataset.containers ?? []) if (c.operationalMonth) set.add(c.operationalMonth)
  for (const p of dataset.pudTransactions ?? []) if (p.date) set.add(p.date.slice(0, 7))
  return [...set].sort((a, b) => (a < b ? 1 : -1))
}

export function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return iso
  return `${m[3]}/${m[2]}/${m[1]}`
}

export function formatMt(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value)
}

/**
 * STANDARD DISPLAY UNIT = KG. Quantities are stored in MT (engine source of
 * truth) and converted to KG only at the display boundary — never persisted —
 * so there is no double conversion and all balances stay exact.
 */
export function formatKg(valueMt: number | null | undefined, digits = 0): string {
  if (valueMt == null || !Number.isFinite(valueMt)) return '—'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(valueMt * 1000)
}

/** KG value + unit label, e.g. "79,500 Kg". */
export function kg(valueMt: number | null | undefined, digits = 0): string {
  return `${formatKg(valueMt, digits)} Kg`
}

export function formatIdr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value)
}

/** Active master-data option lists with safe fallbacks to core collections. */
export function masterOptions(dataset: Dataset) {
  return {
    factories: dataset.factories.filter((f) => f.status === 'active'),
    buyers: dataset.buyers.filter((b) => b.status === 'active'),
    suppliers: (dataset.suppliers ?? dataset.factories.map((f) => ({ id: f.id, name: f.name, status: f.status }))).filter(
      (s) => s.status === 'active',
    ),
    truckPlates: (dataset.truckPlates ?? []).filter((t) => t.status === 'active'),
    drivers: (dataset.drivers ?? []).filter((d) => d.status === 'active'),
    origins: (dataset.originRegions ?? []).filter((o) => o.status !== 'inactive'),
    destinations: dataset.destinations ?? [],
    expeditions: dataset.expeditions ?? [],
    productTypes: dataset.productTypes ?? [{ id: 'pks', code: 'PKS', name: 'Palm Kernel Shell', status: 'active' as const }],
  }
}

/** Compact debounce helper for search inputs. */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let handle: ReturnType<typeof setTimeout> | undefined
  return (...args: A) => {
    if (handle) clearTimeout(handle)
    handle = setTimeout(() => fn(...args), ms)
  }
}