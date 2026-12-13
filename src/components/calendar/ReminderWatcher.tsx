import { useCallback, useEffect } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/useToast'
import { listEvents } from '@/services/plannerService'
import { formatTime } from '@/utils/datetime'
import { addDays, dateKey, fromLocalInput } from '@/utils/jakarta'
import { countdown, isReminderDue } from '@/utils/upcoming'

const KEY = 'duospace-reminded'

/** Menampilkan pengingat agenda selama aplikasi terbuka (tanpa push server). */
export function ReminderWatcher() {
  const { membership } = useAuth()
  const workspaceId = membership?.workspaceId ?? ''
  const now = useNow()
  const today = dateKey(now)
  const fetcher = useCallback(
    () => listEvents(workspaceId, fromLocalInput(`${today}T00:00`), fromLocalInput(`${addDays(today, 3)}T00:00`)),
    [workspaceId, today],
  )
  const { data } = useLive(fetcher, 'events')
  const toast = useToast()

  useEffect(() => {
    for (const event of data ?? []) {
      if (!isReminderDue(event.starts_at, event.reminder_minutes, now)) continue
      const start = Date.parse(event.starts_at)
      const mark = `${event.id}:${start - (event.reminder_minutes ?? 0) * 60_000}`
      try {
        const seen: string[] = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
        if (seen.includes(mark)) continue
        sessionStorage.setItem(KEY, JSON.stringify([...seen, mark]))
      } catch {
        /* penyimpanan diblokir: pengingat tetap ditampilkan */
      }
      const when = countdown(event.starts_at, event.ends_at, now)
      const label = when?.label ?? 'Sudah dimulai'
      toast({
        title: `Pengingat: ${event.title}`,
        description: when?.urgency === 'live' || when?.urgency === 'soon' ? `${label} · ${formatTime(new Date(start))} WIB` : label,
        duration: 20_000,
      })
    }
  }, [data, now, toast])

  return null
}
