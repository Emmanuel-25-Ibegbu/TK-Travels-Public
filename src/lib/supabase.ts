/**
 * The one connection to Supabase (login + database).
 *
 * The URL and publishable key are public by design: they end up in the
 * website either way. What keeps each user's data private is Row Level Security
 * in the database (see supabase/*.sql), not these values.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()

/** False until both settings are filled in with real values. */
export const isSupabaseConfigured =
  url.startsWith('https://') && !url.includes('YOUR-PROJECT') && key.length > 20 && !key.includes('PASTE-HERE')

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null
