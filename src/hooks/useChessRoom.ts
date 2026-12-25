import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ROOM_ERRORS,
  createRoom,
  fetchRoom,
  joinRoom,
  loadSession,
  newToken,
  resignRoom,
  saveSession,
  sendMove,
  type RoomReply,
  type RoomState,
} from '@/services/chessRoomService'

const POLL_MS = 2_000

/** Room catur online: membuat, bergabung, mengirim langkah, dan memantau perubahan dari lawan (polling tiap 2 detik saat tab terlihat). */
export function useChessRoom(active: boolean) {
  const [session, setSession] = useState(loadSession)
  const [room, setRoom] = useState<RoomState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState(false)
  const ver = useRef<number | null>(null)

  const accept = useCallback((r: RoomReply): boolean => {
    if (!r.ok) {
      if (r.error === 'network') return false
      setError(ROOM_ERRORS[r.error] ?? ROOM_ERRORS.network!)
      return false
    }
    if ('room' in r) {
      ver.current = r.room.ver
      setRoom(r.room)
      setError(null)
    }
    return true
  }, [])

  const begin = useCallback(
    async (run: (token: string) => Promise<RoomReply>) => {
      setBusy(true)
      setError(null)
      const token = session?.token ?? newToken()
      const r = await run(token)
      setBusy(false)
      if (r.ok && 'room' in r) {
        ver.current = null
        const next = { code: r.room.code, token }
        saveSession(next)
        setSession(next)
      }
      accept(r)
      if (!r.ok && r.error === 'network') setError(ROOM_ERRORS.network!)
      return r.ok
    },
    [accept, session],
  )

  const create = useCallback(() => begin((t) => createRoom(t)), [begin])
  const join = useCallback((code: string) => begin((t) => joinRoom(code, t)), [begin])

  const leave = useCallback(() => {
    saveSession(null)
    setSession(null)
    setRoom(null)
    setError(null)
    ver.current = null
  }, [])

  // Pantau room: satu permintaan pada satu waktu, berhenti saat tab tersembunyi, langsung ambil lagi saat kembali terlihat.
  useEffect(() => {
    if (!active || !session) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      if (!live) return
      if (document.visibilityState === 'visible') {
        const r = await fetchRoom(session.code, session.token, ver.current)
        if (!live) return
        if (!r.ok && r.error === 'network') setOffline(true)
        else {
          setOffline(false)
          if (!r.ok && r.error === 'not_found') {
            // Room sudah dihapus (kedaluwarsa): lepaskan supaya tidak mengulang terus.
            saveSession(null)
            setSession(null)
            setRoom(null)
            ver.current = null
          }
          accept(r)
        }
      }
      if (live) timer = setTimeout(tick, POLL_MS)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        clearTimeout(timer)
        void tick()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    void tick()
    return () => {
      live = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, session, accept])

  const move = useCallback(
    async (san: string, ply: number) => {
      if (!session) return false
      setBusy(true)
      const r = await sendMove(session.code, session.token, san, ply)
      setBusy(false)
      if (!r.ok && r.error === 'network') {
        setError(ROOM_ERRORS.network!)
        return false
      }
      return accept(r)
    },
    [accept, session],
  )

  const resign = useCallback(async () => {
    if (!session) return false
    const r = await resignRoom(session.code, session.token)
    return accept(r)
  }, [accept, session])

  return { session, room, error, busy, offline, create, join, leave, move, resign, clearError: () => setError(null) }
}
