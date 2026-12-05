import type { Dataset } from '../types'

/** Generates a stable unique id with a prefix. */
export function newId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/** Compact deposit reference, e.g. DEP-251205-AB12. */
export function depositReference(date: string): string {
  const compact = /^\d{4}-\d{2}-\d{2}/.test(date) ? date.replace(/-/g, '').slice(2) : '000000'
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `DEP-${compact}-${rand}`
}

/** Active master-data option helpers used across module forms. */
export function activeFactories(dataset: Dataset) {
  return dataset.factories.filter((f) => f.status === 'active')
}
export function activeBuyers(dataset: Dataset) {
  return dataset.buyers.filter((b) => b.status === 'active')
}