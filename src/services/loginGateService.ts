import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'

/** Teks sisa waktu kunci login: jam bila di atas satu jam, selain itu menit. */
export function lockLeftText(seconds: number): string {
  return seconds >= 3600 ? `${Math.ceil(seconds / 3600)} jam` : `${Math.max(1, Math.ceil(seconds / 60))} menit`
}

export const lockMessage = (seconds: number) => `Login terkunci karena 3 kali salah. Coba lagi dalam ${lockLeftText(seconds)}.`

/** Sisa detik terkunci untuk email ini; 0 bila boleh mencoba. Gagal (mis. migrasi 026 belum jalan) dianggap 0 agar login tetap bisa dipakai. */
export async function loginLockSeconds(email: string): Promise<number> {
  if (!env.isSupabaseConfigured) return 0
  const { data, error } = await getSupabase().rpc('login_gate_status', { p_email: email })
  return error || typeof data !== 'number' ? 0 : data
}

/** Lapor kata sandi salah. Mengembalikan sisa detik terkunci setelah hitungan ini (0 = belum terkunci). */
export async function reportLoginFailure(email: string): Promise<number> {
  if (!env.isSupabaseConfigured) return 0
  const { data, error } = await getSupabase().rpc('login_gate_fail', { p_email: email })
  return error || typeof data !== 'number' ? 0 : data
}

/** Setelah berhasil masuk: hapus hitungan salah untuk akun ini. Kegagalan diabaikan. */
export async function clearLoginFailures(): Promise<void> {
  try {
    await getSupabase().rpc('login_gate_reset')
  } catch {
    /* tidak penting: hitungan lama hilang sendiri setelah 5 jam */
  }
}
