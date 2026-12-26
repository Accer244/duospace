import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { getSupabase } from '@/lib/supabase'
import { newId } from '@/utils/id'
import { authErrorMessage } from '@/utils/authErrors'

/**
 * Data yang dimuat ulang saat tabel berubah (realtime) atau tab dibuka lagi.
 * `fetcher` harus stabil (useCallback); data lama dibuang saat fetcher berganti.
 */
export function useLive<T>(fetcher: () => Promise<T>, table: string, pollMs = 0) {
  const [state, setState] = useState<{ source: () => Promise<T>; data: T | null; error: string | null } | null>(null)
  const channelId = useId()
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const ticket = ++latest.current
    try {
      const data = await fetcher()
      if (ticket === latest.current) setState({ source: fetcher, data, error: null })
    } catch (e) {
      if (ticket !== latest.current) return
      const error = authErrorMessage(e)
      setState((prev) => ({ source: fetcher, data: prev?.source === fetcher ? prev.data : null, error }))
    }
  }, [fetcher])

  useEffect(() => {
    void reload()
    const db = getSupabase()
    const channel = db
      // Nama unik: channel lama yang sedang ditutup tidak boleh dipakai ulang.
      .channel(`live-${table}-${channelId}-${newId()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, () => void reload())
      .subscribe((status) => {
        // Ambil perubahan yang terjadi sebelum langganan aktif.
        if (status === 'SUBSCRIBED') void reload()
      })
    // Cadangan jika realtime terputus.
    const timer = pollMs ? window.setInterval(() => document.visibilityState === 'visible' && void reload(), pollMs) : 0
    const onVisible = () => document.visibilityState === 'visible' && void reload()
    document.addEventListener('visibilitychange', onVisible)
    // Sinyal HP kembali setelah putus: muat ulang segera.
    const onOnline = () => void reload()
    window.addEventListener('online', onOnline)
    window.addEventListener('duospace-reload', onOnline)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('duospace-reload', onOnline)
      void db.removeChannel(channel)
    }
  }, [reload, table, channelId, pollMs])

  const current = state?.source === fetcher ? state : null
  return { data: current?.data ?? null, error: current?.error ?? null, reload }
}
