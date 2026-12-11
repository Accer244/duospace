/*
 * Perhitungan tanggal Asia/Jakarta (UTC+7 tetap, tanpa daylight saving),
 * agar hasilnya sama walau perangkat memakai zona waktu lain.
 */
const OFFSET = 7 * 3_600_000
const DAY = 86_400_000

/** ISO ke "YYYY-MM-DDTHH:mm" waktu Jakarta (nilai input datetime-local). */
export const toLocalInput = (iso: string | Date) => new Date(new Date(iso).getTime() + OFFSET).toISOString().slice(0, 16)
export const fromLocalInput = (value: string) => new Date(`${value}:00+07:00`).toISOString()
export const dateKey = (iso: string | Date) => toLocalInput(iso).slice(0, 10)

const keyTime = (key: string) => Date.parse(`${key}T00:00:00Z`)
export const addDays = (key: string, days: number) => new Date(keyTime(key) + days * DAY).toISOString().slice(0, 10)

export function addMonths(key: string, months: number): string {
  const d = new Date(keyTime(key))
  d.setUTCMonth(d.getUTCMonth() + months, 1)
  return d.toISOString().slice(0, 10)
}

/** Senin pada minggu yang memuat tanggal itu. */
export const weekStart = (key: string) => addDays(key, -((new Date(keyTime(key)).getUTCDay() + 6) % 7))

export function formatDateKey(key: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('id-ID', { ...options, timeZone: 'UTC' }).format(keyTime(key))
}
