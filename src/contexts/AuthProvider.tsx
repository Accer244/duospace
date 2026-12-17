import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { clearLoginPass } from '@/lib/loginPass'
import { retry } from '@/lib/resilience'
import { supabase } from '@/lib/supabase'
import { fetchMembership } from '@/services/workspaceService'
import type { Membership } from '@/types/auth'
import { authErrorMessage } from '@/utils/authErrors'
import { AuthContext } from './auth-context'

interface Loaded {
  userId: string
  membership: Membership | null
  error: string | null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(supabase === null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const userId = session?.user.id ?? null
  const latest = useRef(userId)

  useEffect(() => {
    if (!supabase) return
    // Jangan memanggil Supabase di dalam callback ini (bisa deadlock).
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const load = useCallback(async (id: string) => {
    let result: Loaded
    try {
      result = { userId: id, membership: await retry(() => fetchMembership(id), 3, 700), error: null }
    } catch (e) {
      result = { userId: id, membership: null, error: authErrorMessage(e) }
    }
    // Abaikan jawaban lama jika pengguna sudah berganti.
    if (latest.current !== id) return
    // Kegagalan muat ulang tidak menghapus data yang sudah ada.
    setLoaded((prev) =>
      result.error && prev?.userId === id && prev.membership ? { ...prev, error: result.error } : result,
    )
  }, [])

  useEffect(() => {
    latest.current = userId
    if (!userId) return
    void load(userId)
    // Muat ulang saat kembali ke tab, agar pasangan yang baru bergabung terlihat.
    const onFocus = () => void load(userId)
    window.addEventListener('focus', onFocus)
    // Sinyal kembali setelah putus: ambil ulang tanpa menunggu pengguna menekan apa pun.
    window.addEventListener('online', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onFocus)
    }
  }, [userId, load])

  const refresh = useCallback(async () => {
    if (userId) await load(userId)
  }, [userId, load])

  const signOut = useCallback(async () => {
    const { error } = (await supabase?.auth.signOut({ scope: 'local' })) ?? { error: null }
    if (error) throw error
    clearLoginPass()
  }, [])

  const current = loaded && loaded.userId === userId ? loaded : null
  const value = useMemo(
    () => ({
      loading: !ready || (userId !== null && current === null),
      session,
      membership: current?.membership ?? null,
      error: current?.error ?? null,
      refresh,
      signOut,
    }),
    [ready, userId, current, session, refresh, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
