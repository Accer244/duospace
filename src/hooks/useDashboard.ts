import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { fetchDashboard, touchSeen, watchActivities, type DashboardData } from '@/services/activityService'
import { authErrorMessage } from '@/utils/authErrors'

export function useDashboard(workspaceId: string, partnerId: string | null) {
  const { refresh } = useAuth()
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    fetchDashboard(workspaceId, partnerId).then(
      (next) => {
        setData(next)
        setError(null)
      },
      (e) => setError(authErrorMessage(e)),
    )
  }, [workspaceId, partnerId])

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState !== 'visible') return
      void touchSeen()
      load()
    }
    sync()
    // Pasangan yang baru bergabung atau mengganti nama ikut dimuat ulang.
    const unwatch = watchActivities(workspaceId, () => {
      load()
      void refresh()
    })
    const timer = window.setInterval(sync, 60_000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      unwatch()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [workspaceId, load, refresh])

  return { data, error, retry: load }
}
