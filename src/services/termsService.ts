import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'
import { DEFAULT_TERMS, type Terms } from '@/types/terms'

function parse(d: unknown): Terms | null {
  const t = d as Partial<Terms> | null
  if (!t || typeof t.enabled !== 'boolean' || typeof t.title !== 'string' || typeof t.body !== 'string' || typeof t.agree_label !== 'string') return null
  if (t.frequency !== 'once' && t.frequency !== 'session' && t.frequency !== 'every5h') return null
  if (typeof t.version !== 'number' || t.version < 1) return null
  return { enabled: t.enabled, title: t.title, body: t.body, agree_label: t.agree_label, frequency: t.frequency, version: t.version }
}

let cached: Promise<Terms> | null = null

/**
 * Persyaratan untuk tamu. Server tidak terjangkau atau migrasi 027 belum jalan = teks bawaan yang aktif:
 * pemberitahuan kerahasiaan lebih baik tampil daripada hilang diam-diam.
 */
export function fetchTerms(): Promise<Terms> {
  if (!env.isSupabaseConfigured) return Promise.resolve(DEFAULT_TERMS)
  cached ??= (async () => {
    try {
      const { data, error } = await getSupabase().rpc('public_terms')
      return (!error && parse(data)) || DEFAULT_TERMS
    } catch {
      return DEFAULT_TERMS
    }
  })()
  return cached
}

// ---- Khusus anggota ruang ----

export async function getTerms(): Promise<Terms> {
  const { data, error } = await getSupabase().rpc('terms_get')
  const t = parse(data)
  if (error || !t) throw error ?? new Error('Respons persyaratan tidak dikenal.')
  return t
}

export async function saveTerms(t: Omit<Terms, 'version'>, reask: boolean): Promise<number> {
  const { data, error } = await getSupabase().rpc('terms_save', {
    p_enabled: t.enabled,
    p_title: t.title,
    p_body: t.body,
    p_agree: t.agree_label,
    p_frequency: t.frequency,
    p_reask: reask,
  })
  if (error) throw error
  cached = null
  return data as number
}
