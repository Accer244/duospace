import { env } from '@/lib/env'

export type HealthResult = { ok: true } | { ok: false; message: string }

/** Cek apakah project Supabase dapat dijangkau dengan anon key saat ini. */
export async function checkSupabaseHealth(timeoutMs = 8000): Promise<HealthResult> {
  if (!env.isSupabaseConfigured) {
    return { ok: false, message: env.configProblem ?? 'Supabase belum dikonfigurasi.' }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: env.supabaseAnonKey },
      signal: controller.signal,
    })
    if (res.ok) return { ok: true }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: 'Key ditolak Supabase. Periksa VITE_SUPABASE_ANON_KEY.' }
    }
    return { ok: false, message: `Supabase merespons dengan status ${res.status}.` }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, message: 'Supabase tidak merespons dalam 8 detik. Periksa koneksi atau URL project.' }
    }
    return { ok: false, message: 'Tidak dapat terhubung ke Supabase. Periksa koneksi atau URL project.' }
  } finally {
    clearTimeout(timer)
  }
}
