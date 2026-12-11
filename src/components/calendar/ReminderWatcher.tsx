import { useCallback, useEffect } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/useToast'
import { listEvents } from '@/services/plannerService'
import { formatTime } from '@/utils/datetime'
import { addDays, dateKey, fromLocalInput } from '@/utils/jakarta'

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
      if (event.reminder_minutes === null) continue
      const start = Date.parse(event.starts_at)
      const due = start - event.reminder_minutes * 60_000
      // Toleransi 5 menit setelah mulai agar pengingat "saat mulai" tidak terlewat.
      if (now.getTime() < due || now.getTime() > start + 300_000) continue
      const mark = `${event.id}:${due}`
      let seen: string[] = []
      try {
        seen = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
        if (seen.includes(mark)) continue
        sessionStorage.setItem(KEY, JSON.stringify([...seen, mark]))
      } catch {
        /* penyimpanan diblokir: pengingat tetap ditampilkan */
      }
      toast({ title: `Pengingat: ${event.title}`, description: `Mulai ${formatTime(new Date(start))} WIB.` })
    }
  }, [data, now, toast])

  return null
}
