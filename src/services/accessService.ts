import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'

export type AccessMode = 'open' | 'pin' | 'hidden'
export interface PublicAccess {
  mode: AccessMode
  pin: boolean
}

const OPEN: PublicAccess = { mode: 'open', pin: false }
let cached: Promise<PublicAccess> | null = null

/** Mode tombol Masuk untuk tamu. Gagal (mis. migrasi 017 belum jalan) = tombol tampil biasa, supaya kamu tidak terkunci. */
export function fetchPublicAccess(): Promise<PublicAccess> {
  if (!env.isSupabaseConfigured) return Promise.resolve(OPEN)
  cached ??= (async () => {
    const { data, error } = await getSupabase().rpc('public_access')
    const d = data as Partial<PublicAccess> | null
    if (error || !d || !['open', 'pin', 'hidden'].includes(d.mode ?? '')) return OPEN
    return { mode: d.mode as AccessMode, pin: d.pin === true }
  })()
  return cached
}

export type PinResult = 'ok' | 'wrong' | { locked: number }

export async function checkPin(pin: string): Promise<PinResult> {
  const { data, error } = await getSupabase().rpc('check_access_pin', { p_pin: pin })
  if (error) {
    const m = /terkunci:(\d+)/.exec(error.message)
    if (m) return { locked: Number(m[1]) }
    throw error
  }
  return data === true ? 'ok' : 'wrong'
}

export async function getAccess(): Promise<{ mode: AccessMode; has_pin: boolean }> {
  const { data, error } = await getSupabase().rpc('get_access')
  if (error) throw error
  return data as { mode: AccessMode; has_pin: boolean }
}

export async function saveAccess(mode: AccessMode, pin: string | null): Promise<void> {
  const { error } = await getSupabase().rpc('set_access', { p_mode: mode, p_pin: pin })
  if (error) throw error
  cached = null
}
