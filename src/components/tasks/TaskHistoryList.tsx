import { useCallback } from 'react'
import { useLive } from '@/hooks/useLive'
import { listTaskHistory } from '@/services/plannerService'
import type { Profile } from '@/types/auth'
import { STATUS_LABEL } from '@/types/planner'
import { formatRelative } from '@/utils/datetime'

export function TaskHistoryList({ taskId, members }: { taskId: string; members: Profile[] }) {
  const fetcher = useCallback(() => listTaskHistory(taskId), [taskId])
  const { data, error } = useLive(fetcher, 'tasks')
  const now = new Date()

  return (
    <section className="mt-6 border-t border-line pt-4">
      <h3 className="text-sm font-semibold">Riwayat status</h3>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      {!data ? (
        !error && <p className="mt-2 text-sm text-ink-soft">Memuat…</p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-sm text-ink-soft">
          {data.map((h) => (
            <li key={h.id}>
              {members.find((m) => m.id === h.actor_id)?.display_name ?? 'Anggota'}:{' '}
              {h.from_status ? `${STATUS_LABEL[h.from_status]} ke ${STATUS_LABEL[h.to_status]}` : `dibuat (${STATUS_LABEL[h.to_status]})`}
              {' · '}
              {formatRelative(h.created_at, now)}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
