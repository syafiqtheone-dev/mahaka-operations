import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dataset, Expedition } from '../types'
import snapshot from '../data/reference-snapshot.json'
import { synchronizeDeliveryCodes } from '../lib/referenceCode'
import { fetchCloudDataset, isSupabaseConfigured, saveCloudDataset, clearCloudDataset } from '../lib/supabaseClient'

const STORAGE_KEY = 'bbm-ops-pro-dataset-v1'
const SEQUENCE_STORAGE_KEY = 'bbm-pks-bi-sequence-v1'

type Setter = (updater: Dataset | ((prev: Dataset) => Dataset)) => void

const DEFAULT_EXPEDITIONS: Expedition[] = [
  { id: 'exp-salam-pacific', name: 'Salam Pacific', prefix: 'SPNU' },
]

/** Ensures module collections exist, seeding the default expedition. */
function withDefaults(dataset: Dataset): Dataset {
  return {
    ...dataset,
    expeditions: dataset.expeditions ?? DEFAULT_EXPEDITIONS,
    containers: dataset.containers ?? [],
    containerHistory: dataset.containerHistory ?? [],
    pudTransactions: dataset.pudTransactions ?? [],
    pudPayments: dataset.pudPayments ?? [],
    overloadingSettlements: dataset.overloadingSettlements ?? [],
    depositHistory: dataset.depositHistory ?? [],
    editHistory: dataset.editHistory ?? [],
  }
}

const initialDataset = withDefaults(snapshot as unknown as Dataset)

function loadDataset(): Dataset {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return withDefaults(synchronizeDeliveryCodes(initialDataset).dataset)
    const parsed = JSON.parse(saved) as Dataset
    if (!parsed.deliveries || !parsed.factories || !parsed.buyers) {
      return withDefaults(synchronizeDeliveryCodes(initialDataset).dataset)
    }
    return withDefaults(synchronizeDeliveryCodes(parsed).dataset)
  } catch {
    return withDefaults(synchronizeDeliveryCodes(initialDataset).dataset)
  }
}

export function useDataset(canEdit: boolean) {
  const [dataset, setDatasetState] = useState<Dataset>(loadDataset)
  const [storageError, setStorageError] = useState('')
  const [cloudState, setCloudState] = useState<'local' | 'synced' | 'syncing' | 'error'>(
    isSupabaseConfigured ? 'local' : 'local',
  )
  const hydrated = useRef(false)

  // In preview (read-only) mode, all writes are blocked at the source so no
  // module can mutate the dataset even if an edit control slips through.
  const setDataset = useCallback<Setter>((updater) => {
    if (!canEdit) return
    setDatasetState((prev) => (typeof updater === 'function' ? updater(prev) : updater))
  }, [canEdit])

  // Persist to localStorage on every change (local-first). Skip in preview so a
  // visitor's empty local copy never overwrites the cached cloud dataset.
  useEffect(() => {
    if (!canEdit) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset))
      setStorageError('')
    } catch {
      setStorageError('Browser storage is full. Export your data before adding more records.')
    }
  }, [dataset, canEdit])

  // On mount, pull the cloud document once when Supabase is configured.
  useEffect(() => {
    if (!isSupabaseConfigured || hydrated.current) return
    hydrated.current = true
    fetchCloudDataset()
      .then((cloud) => {
        if (cloud && cloud.deliveries) {
          setDataset(withDefaults(synchronizeDeliveryCodes(cloud).dataset))
        }
        setCloudState('synced')
      })
      .catch(() => setCloudState('error'))
  }, [])

  // Debounced push to the cloud after local changes settle (editors only).
  useEffect(() => {
    if (!isSupabaseConfigured || !hydrated.current || !canEdit) return
    setCloudState('syncing')
    const handle = setTimeout(() => {
      saveCloudDataset(dataset)
        .then(() => setCloudState('synced'))
        .catch(() => setCloudState('error'))
    }, 1200)
    return () => clearTimeout(handle)
  }, [dataset, canEdit])

  const resetToSnapshot = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(SEQUENCE_STORAGE_KEY)
    setDataset(initialDataset)
  }, [])

  // Wipes ALL operational records (deliveries, deposits, containers, overloading,
  // PUD, audit trails) while keeping master data + settings. Also clears the
  // cloud copy when configured so a stale synced dataset cannot reappear, and
  // resets the daily reference-code sequence.
  const clearAllData = useCallback(() => {
    localStorage.removeItem(SEQUENCE_STORAGE_KEY)
    setDataset((prev) => {
      const empty: Dataset = {
        ...prev,
        deliveries: [],
        factoryTransactions: [],
        overloadingRecords: [],
        overloadingSettlements: [],
        depositHistory: [],
        editHistory: [],
        containers: [],
        containerHistory: [],
        pudTransactions: [],
        pudPayments: [],
      }
      if (isSupabaseConfigured) {
        clearCloudDataset().catch(() => {})
      }
      return empty
    })
  }, [])

  return { dataset, setDataset, storageError, resetToSnapshot, clearAllData, cloudState }
}