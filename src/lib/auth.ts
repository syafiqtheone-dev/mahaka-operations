import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabaseClient'

/* ============================================================================
 * AUTH — Supabase email/password sign-in.
 * ----------------------------------------------------------------------------
 * Security model:
 *   • Preview (not signed in): the dataset is READ-ONLY. The database RLS only
 *     grants `select` to anon, so a visitor cannot write even via the API.
 *   • Editor (signed in): can read + write. RLS grants write to `authenticated`.
 * The UI hides edit affordances in preview, but the real enforcement is RLS.
 * ========================================================================== */

export type AuthStatus = 'loading' | 'preview' | 'editor'

/** Subscribe to auth state changes. Returns an unsubscribe fn. */
export function onAuthChange(cb: (session: Session | null) => void): () => void {
  if (!supabase) {
    // No cloud configured → local-only app behaves as an editor (offline mode).
    cb(null)
    return () => {}
  }
  const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session))
  return () => data.subscription.unsubscribe()
}

export async function signIn(email: string, password: string): Promise<void> {
  if (!supabase) throw new Error('Cloud sign-in is not configured.')
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signUp(email: string, password: string): Promise<void> {
  if (!supabase) throw new Error('Cloud sign-in is not configured.')
  const { error } = await supabase.auth.signUp({ email, password })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}