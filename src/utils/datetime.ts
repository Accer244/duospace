export const TIMEZONE = 'Asia/Jakarta'

export function formatLongDate(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TIMEZONE,
  }).format(date)
}

export function formatTime(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: TIMEZONE }).format(date)
}

/** Sapaan berdasarkan jam di Asia/Jakarta. */
export function greetingFor(date: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: TIMEZONE }).format(date),
  )
  if (hour < 11) return 'Selamat pagi'
  if (hour < 15) return 'Selamat siang'
  if (hour < 18) return 'Selamat sore'
  return 'Selamat malam'
}

/** "baru saja", "5 menit yang lalu", "kemarin". */
export function formatRelative(iso: string, now: Date): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000)
  if (seconds > -60) return 'baru saja'
  const rtf = new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' })
  if (seconds > -3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (seconds > -86400) return rtf.format(Math.round(seconds / 3600), 'hour')
  return rtf.format(Math.round(seconds / 86400), 'day')
}
