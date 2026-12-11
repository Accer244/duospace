// Pembatas kirim tautan reset di sisi aplikasi: maks 3 kali per 5 jam per browser.
// Hanya pengaman kenyamanan; batas yang mengikat ada di pengaturan Supabase.
const KEY = 'duospace-reset-log'
export const RESET_MAX = 3
export const RESET_WINDOW_MS = 5 * 60 * 60 * 1000

function recent(now: number): number[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((t): t is number => typeof t === 'number' && now - t < RESET_WINDOW_MS) : []
  } catch {
    return []
  }
}

/** Waktu (ms) kirim berikutnya diizinkan, atau null jika masih boleh kirim. */
export function resetBlockedUntil(now = Date.now()): number | null {
  const list = recent(now)
  return list.length >= RESET_MAX ? Math.min(...list) + RESET_WINDOW_MS : null
}

export function recordReset(now = Date.now()): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...recent(now), now]))
  } catch {
    // penyimpanan tidak tersedia: batas Supabase tetap berlaku
  }
}
