import { createClient } from '@supabase/supabase-js'
import type { Dataset } from '../types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** True when both env vars are present, so the app knows to use the cloud. */
export const isSupabaseConfigured = Boolean(url && anonKey)

/** Shared client, or null when Supabase is not configured (local-only mode). */
export const supabase = isSupabaseConfigured && url && anonKey ? createClient(url, anonKey) : null

const DATASET_ID = 'primary'

export type CloudDatasetRow = {
  id: string
  name: string
  data: Dataset
  updated_at: string
}

/** Load the full dataset document from Supabase (null if absent/empty). */
export async function fetchCloudDataset(): Promise<Dataset | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('datasets')
    .select('id, name, data, updated_at')
    .eq('id', DATASET_ID)
    .maybeSingle()
  if (error) throw error
  const row = data as CloudDatasetRow | null
  if (!row || !row.data || !row.data.deliveries) return null
  return row.data
}

/** Upsert the full dataset document to Supabase. */
export async function saveCloudDataset(dataset: Dataset): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { error } = await supabase.from('datasets').upsert(
    {
      id: DATASET_ID,
      name: 'BBM Operations Pro',
      data: dataset,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  )
  if (error) throw error
}

/**
 * Overwrites the cloud document with an empty (records-cleared) dataset so a
 * stale synced copy cannot reappear after a local "Clear all". Keeps master data
 * + settings. No-op when Supabase is not configured.
 */
export async function clearCloudDataset(): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('datasets').delete().eq('id', DATASET_ID)
  if (error) throw error
}