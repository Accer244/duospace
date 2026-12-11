import { useCallback, useEffect, useState } from 'react'
import { env } from '@/lib/env'
import { checkSupabaseHealth } from '@/services/healthService'
import type { HealthState } from '@/types/system'

export function useSupabaseHealth() {
  const [state, setState] = useState<HealthState>(() =>
    env.isSupabaseConfigured
      ? { status: 'loading', message: 'Menghubungi Supabase…', checkedAt: null }
      : { status: 'unconfigured', message: env.configProblem ?? '', checkedAt: null },
  )

  const run = useCallback(async () => {
    if (!env.isSupabaseConfigured) return
    setState({ status: 'loading', message: 'Menghubungi Supabase…', checkedAt: null })
    const result = await checkSupabaseHealth()
    setState(
      result.ok
        ? { status: 'success', message: 'Terhubung ke project Supabase.', checkedAt: new Date() }
        : { status: 'error', message: result.message, checkedAt: new Date() },
    )
  }, [])

  // Pengecekan awal saat halaman dibuka.
  useEffect(() => {
    void run()
  }, [run])

  return { ...state, recheck: run }
}
