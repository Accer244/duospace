import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { useLive } from '@/hooks/useLive'
import { listEvents, listTasks } from '@/services/plannerService'
import { formatTime } from '@/utils/datetime'
import { addDays, fromLocalInput } from '@/utils/jakarta'

export function PlannerSummary({ workspaceId, userId, today }: { workspaceId: string; userId: string; today: string }) {
  const taskFetcher = useCallback(() => listTasks(workspaceId), [workspaceId])
  const eventFetcher = useCallback(
    () => listEvents(workspaceId, fromLocalInput(`${today}T00:00`), fromLocalInput(`${addDays(today, 1)}T00:00`)),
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

  const failure = (message: string, retry: () => Promise<void>) => (
    <div role="alert" className="mt-3">
      <p className="text-sm text-bad">{message}</p>
      <Button variant="secondary" className="mt-2" onClick={() => void retry()}>Coba lagi</Button>
    </div>
  )

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <h2><Link to="/tasks" className="hover:underline">Tugas</Link></h2>
        {tasks.error ? failure(tasks.error, tasks.reload) : !tasks.data ? <Skeleton className="mt-4 h-14" /> : (
          <dl className="mt-4 grid grid-cols-3 gap-2">
            {stats.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-ink-soft">{label}</dt>
                <dd className="text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </Card>
      <Card>
        <h2><Link to="/calendar" className="hover:underline">Agenda hari ini</Link></h2>
        {events.error ? failure(events.error, events.reload) : !events.data ? <Skeleton className="mt-4 h-14" /> : events.data.length === 0 ? (
          <p className="mt-3 text-ink-soft">Tidak ada agenda hari ini.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {events.data.map((e) => (
              <li key={e.id} className="break-words">
                <span className="font-semibold">{formatTime(new Date(e.starts_at))}</span> {e.title}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
