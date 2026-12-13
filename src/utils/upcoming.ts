import { formatTime } from './datetime'
import { dateKey, formatDateKey } from './jakarta'

/** Pengingat tetap tampil sampai 5 menit setelah agenda mulai (agar "saat mulai" tidak terlewat). */
export const REMINDER_GRACE_MS = 5 * 60_000

export type Urgency = 'live' | 'soon' | 'today' | 'tomorrow' | 'week' | 'later' | 'overdue'

export interface Countdown {
  urgency: Urgency
  label: string
}

const DAY = 86_400_000
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY)

/** Seberapa dekat sebuah agenda. null = agenda sudah selesai. Semua hitungan memakai tanggal Asia/Jakarta. */
export function countdown(startsAt: string, endsAt: string, now: Date): Countdown | null {
  const start = Date.parse(startsAt)
  const end = Date.parse(endsAt)
  const t = now.getTime()
  if (end <= t) return null
  if (start <= t) return { urgency: 'live', label: 'Sedang berlangsung' }
  const minutes = Math.ceil((start - t) / 60_000)
  if (minutes <= 1) return { urgency: 'soon', label: 'Mulai sebentar lagi' }
  if (minutes < 60) return { urgency: 'soon', label: `Mulai ${minutes} menit lagi` }
  const at = formatTime(new Date(start))
  const days = daysBetween(dateKey(now), dateKey(startsAt))
  if (days <= 0) return { urgency: 'today', label: `Hari ini ${at}` }
  if (days === 1) return { urgency: 'tomorrow', label: `Besok ${at}` }
  if (days <= 7) return { urgency: 'week', label: `${days} hari lagi` }
  return { urgency: 'later', label: formatDateKey(dateKey(startsAt), { day: 'numeric', month: 'short' }) }
}

/** True bila waktu pengingat sudah tiba dan agenda belum lewat 5 menit dari mulainya. */
export function isReminderDue(startsAt: string, reminderMinutes: number | null, now: Date): boolean {
  if (reminderMinutes === null) return false
  const start = Date.parse(startsAt)
  const t = now.getTime()
  return t >= start - reminderMinutes * 60_000 && t <= start + REMINDER_GRACE_MS
}

/** Kedekatan tenggat tugas. null = masih jauh (lebih dari `within` hari). */
export function dueCountdown(dueDate: string, today: string, within = 2): Countdown | null {
  const days = daysBetween(today, dueDate)
  if (days < 0) return { urgency: 'overdue', label: days === -1 ? 'Terlambat 1 hari' : `Terlambat ${-days} hari` }
  if (days === 0) return { urgency: 'soon', label: 'Tenggat hari ini' }
  if (days === 1) return { urgency: 'tomorrow', label: 'Tenggat besok' }
  if (days <= within) return { urgency: 'week', label: `Tenggat ${days} hari lagi` }
  return null
}
