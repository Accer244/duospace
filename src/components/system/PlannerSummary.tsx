import { BellRing } from 'lucide-react'
import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { UrgencyBadge } from '@/components/ui/UrgencyBadge'
import { useLive } from '@/hooks/useLive'
import { listEvents, listTasks } from '@/services/plannerService'
import { addDays, dateKey, fromLocalInput } from '@/utils/jakarta'
import { countdown, dueCountdown, isReminderDue } from '@/utils/upcoming'

const AGENDA_DAYS = 8
const AGENDA_LIMIT = 5
const TASK_LIMIT = 3

export function PlannerSummary({ workspaceId, userId, now }: { workspaceId: string; userId: string; now: Date }) {
  const today = dateKey(now)
  const taskFetcher = useCallback(() => listTasks(workspaceId), [workspaceId])
  const eventFetcher = useCallback(
    () => listEvents(workspaceId, fromLocalInput(`${today}T00:00`), fromLocalInput(`${addDays(today, AGENDA_DAYS)}T00:00`)),
    [workspaceId, today],
  )
  const tasks = useLive(taskFetcher, 'tasks')
  const events = useLive(eventFetcher, 'events')
  const open = tasks.data?.filter((t) => t.status !== 'done') ?? []
  const stats = [
    ['Belum selesai', open.length],
    ['Tugasmu', open.filter((t) => t.assignee_id === userId).length],
    ['Terlambat', open.filter((t) => t.due_date !== null && t.due_date < today).length],
  ] as const

  // Agenda yang belum selesai, paling dekat lebih dulu (sudah diurutkan dari server).
  const upcoming = (events.data ?? []).flatMap((e) => {
    const c = countdown(e.starts_at, e.ends_at, now)
    return c ? [{ e, c }] : []
  })
  const dueSoon = open
    .flatMap((t) => {
      const c = t.due_date ? dueCountdown(t.due_date, today) : null
      return c && t.due_date ? [{ t, c, due: t.due_date }] : []
    })
    .sort((a, b) => a.due.localeCompare(b.due))

  const failure = (message: string, retry: () => Promise<void>) => (
    <div role="alert" className="mt-3">
      <p className="text-sm text-bad">{message}</p>
      <Button variant="secondary" className="mt-2" onClick={() => void retry()}>Coba lagi</Button>
    </div>
  )

  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <h2><Link to="/tasks" className="hover:underline">Tugas</Link></h2>
          {tasks.error ? failure(tasks.error, tasks.reload) : !tasks.data ? <Skeleton className="mt-4 h-14" /> : (
            <>
              <dl className="mt-4 grid grid-cols-3 gap-2">
                {stats.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-sm text-ink-soft">{label}</dt>
                    <dd className={`text-4xl leading-tight font-medium tracking-tight ${label === 'Terlambat' && value > 0 ? 'text-bad' : ''}`}>{value}</dd>
                  </div>
                ))}
              </dl>
              {dueSoon.length > 0 && (
                <ul aria-label="Tenggat terdekat" className="mt-4 space-y-2 border-t border-line pt-4">
                  {dueSoon.slice(0, TASK_LIMIT).map(({ t, c }) => (
                    <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="min-w-0 break-words">{t.title}</span>
                      <UrgencyBadge urgency={c.urgency}>{c.label}</UrgencyBadge>
                    </li>
                  ))}
                  {dueSoon.length > TASK_LIMIT && (
                    <li className="text-sm text-ink-soft">+{dueSoon.length - TASK_LIMIT} tugas lain mendekati tenggat</li>
                  )}
                </ul>
              )}
            </>
          )}
        </Card>
        <Card>
          <h2><Link to="/calendar" className="hover:underline">Agenda mendatang</Link></h2>
          {events.error ? failure(events.error, events.reload) : !events.data ? <Skeleton className="mt-4 h-14" /> : upcoming.length === 0 ? (
            <p className="mt-3 text-ink-soft">Tidak ada agenda dalam {AGENDA_DAYS} hari ke depan.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {upcoming.slice(0, AGENDA_LIMIT).map(({ e, c }) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 break-words">
                  <span className="min-w-0 font-medium">{e.title}</span>
                  <UrgencyBadge urgency={c.urgency}>{c.label}</UrgencyBadge>
                </li>
              ))}
              {upcoming.length > AGENDA_LIMIT && (
                <li className="text-sm text-ink-soft">+{upcoming.length - AGENDA_LIMIT} agenda lain</li>
              )}
            </ul>
          )}
        </Card>
    </div>
  )
}

/** Pengingat yang sudah jatuh tempo, tampil di bagian atas Beranda sampai 5 menit setelah agenda mulai. */
export function ReminderBanner({ workspaceId, now }: { workspaceId: string; now: Date }) {
  const today = dateKey(now)
  const fetcher = useCallback(
    () => listEvents(workspaceId, fromLocalInput(`${today}T00:00`), fromLocalInput(`${addDays(today, 3)}T00:00`)),
    [workspaceId, today],
  )
  const { data } = useLive(fetcher, 'events')
  const due = (data ?? []).filter((e) => isReminderDue(e.starts_at, e.reminder_minutes, now))
  if (due.length === 0) return null
  return (
    <Card role="status" aria-label="Pengingat agenda" className="border-warn/50 bg-warn/10 p-5 sm:p-6">
      <h2 className="flex items-center gap-2">
        <BellRing className="size-5 text-warn" aria-hidden="true" /> Pengingat
      </h2>
      <ul className="mt-3 space-y-2">
        {due.map((e) => {
          const c = countdown(e.starts_at, e.ends_at, now)
          return (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link to="/calendar" className="font-medium break-words hover:underline">{e.title}</Link>
              {c && <UrgencyBadge urgency={c.urgency}>{c.label}</UrgencyBadge>}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

