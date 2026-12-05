import type { Dataset } from '../types'

/* ============================================================================
 * MASTER DATA — extended reference collections.
 * Factories, Buyers, Origins, Destinations, Expeditions already exist on the
 * Dataset type. Suppliers, Truck Plates, Drivers and Product Types are stored
 * in a single `masterExtras` bag so the core Dataset type stays unchanged.
 * ========================================================================== */

export interface NamedRef {
  id: string
  name: string
  code?: string
  status: 'active' | 'inactive'
}

export interface MasterExtras {
  suppliers: NamedRef[]
  trucks: NamedRef[]
  drivers: NamedRef[]
  products: NamedRef[]
}

export const EMPTY_EXTRAS: MasterExtras = {
  suppliers: [],
  trucks: [],
  drivers: [],
  products: [],
}

export function getExtras(dataset: Dataset): MasterExtras {
  return (dataset as Dataset & { masterExtras?: MasterExtras }).masterExtras ?? EMPTY_EXTRAS
}

export function withExtras(dataset: Dataset, extras: MasterExtras): Dataset {
  return { ...dataset, masterExtras: extras } as Dataset
}