import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env } from './env'

/**
 * Satu-satunya instance Supabase client.
 * null jika konfigurasi belum valid, agar aplikasi tetap bisa menampilkan pesan yang jelas.
 */
export const supabase: SupabaseClient | null = env.isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        // implicit: tautan reset tetap berlaku walau dibuka di browser/perangkat lain.
        flowType: 'implicit',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function getSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(env.configProblem ?? 'Supabase belum dikonfigurasi.')
  }
  return supabase
}
