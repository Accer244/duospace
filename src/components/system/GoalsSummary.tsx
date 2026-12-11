import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { useLive } from '@/hooks/useLive'
import { listGoals, listLogs } from '@/services/goalService'
import { PERIOD_NOW } from '@/types/goals'
import { isDoneNow, progress } from '@/utils/goals'

export function GoalsSummary({ workspaceId, today }: { workspaceId: string; today: string }) {
  const goalsFetcher = useCallback(() => listGoals(workspaceId), [workspaceId])
  const logsFetcher = useCallback(() => listLogs(workspaceId), [workspaceId])
  const goals = useLive(goalsFetcher, 'goals')
  const logs = useLive(logsFetcher, 'goal_logs')
  const error = goals.error ?? logs.error
  const active = (goals.data ?? []).filter((g) => !g.achieved_at)
  const all = logs.data ?? []
  const waiting = active.filter((g) => g.cadence !== 'once' && !isDoneNow(g, all, today))

  return (
    <Card>
      <h2><Link to="/goals" className="hover:underline">Target</Link></h2>
      {error ? (
        <div role="alert" className="mt-3">
          <p className="text-sm text-bad">{error}</p>
          <Button variant="secondary" className="mt-2" onClick={() => void Promise.all([goals.reload(), logs.reload()])}>Coba lagi</Button>
        </div>
      ) : !goals.data || !logs.data ? (
        <Skeleton className="mt-4 h-14" />
      ) : active.length === 0 ? (
        <p className="mt-3 text-ink-soft">Belum ada target berjalan.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">{active.length} target berjalan</p>
          <ul className="mt-3 space-y-2">
            {waiting.slice(0, 3).map((g) => (
              <li key={g.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{g.title}</span>
                <span className="shrink-0 text-sm text-warn">Belum dicentang {PERIOD_NOW[g.cadence as 'daily']}</span>
              </li>
            ))}
            {active.filter((g) => progress(g, all) !== null).slice(0, 3 - Math.min(3, waiting.length)).map((g) => (
              <li key={g.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{g.title}</span>
                <span className="shrink-0 font-semibold">{progress(g, all)}%</span>
              </li>
            ))}
          </ul>
          {waiting.length === 0 && active.every((g) => progress(g, all) === null) && (
            <p className="mt-2 text-sm text-ok">Semua kebiasaan periode ini sudah dicentang.</p>
          )}
        </>
      )}
    </Card>
  )
}
