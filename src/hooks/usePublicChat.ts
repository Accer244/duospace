import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChatError,
  fetchChat,
  pingOnline,
  pickChatName,
  rollChatName,
  type ChatMe,
  type ChatMessage,
  type ChatNameState,
  type ChatReminder,
} from '@/services/publicChatService'
import { authErrorMessage } from '@/utils/authErrors'

const OPEN_MS = 5_000
const CLOSED_MS = 10_000
const FULL_EVERY = 6
const SEEN_KEY = 'duospace-chat-seen'

/** Pesan terakhir yang sudah dilihat di perangkat ini, agar lencana tetap menghitung pesan yang masuk saat halaman ditutup. */
function readSeen(): { has: boolean; id: number; rem: number } {
  try {
    const j = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null') as { id?: unknown; rem?: unknown } | null
    if (j && typeof j === 'object') return { has: true, id: Number(j.id) || 0, rem: Number(j.rem) || 0 }
  } catch {
    /* penyimpanan tidak tersedia: anggap pengunjung baru */
  }
  return { has: false, id: 0, rem: 0 }
}
function writeSeen(id: number, rem: number): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ id, rem }))
  } catch {
    /* tidak masalah; lencana hanya tidak bertahan setelah muat ulang */
  }
}

/**
 * Nama samaran perangkat ini. Nama dibuat dan dikunci oleh server; di sini hanya meminta tawaran acak dan memilih salah satunya.
 * Perangkat tanpa nama otomatis diberi satu saat panel dibuka.
 */
export function useChatName(me: ChatMe | null, receivedAt: number, open: boolean) {
  const [local, setLocal] = useState<ChatNameState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const auto = useRef(false)
  // Kunci mulai saat pesan pertama dikirim dan dipaksa di server; di sini hanya untuk menyembunyikan tombol dan menampilkan sisa waktu.
  const lockedUntil = me && me.locked_seconds > 0 ? receivedAt + me.locked_seconds * 1000 : 0
  const locked = lockedUntil > Date.now()
  const name = locked && me ? me.name : (local?.name ?? me?.name ?? null)

  const run = useCallback(async (job: () => Promise<ChatNameState>) => {
    setBusy(true)
    setError(null)
    try {
      setLocal(await job())
    } catch (err) {
      setError(err instanceof ChatError ? err.message : authErrorMessage(err))
    }
    setBusy(false)
  }, [])
  const roll = useCallback(() => run(rollChatName), [run])
  const pick = useCallback((n: string) => run(async () => ({ name: await pickChatName(n), options: [] })), [run])

  useEffect(() => {
    if (open && receivedAt > 0 && !me?.name && !auto.current) {
      auto.current = true
      void roll()
    }
  }, [open, receivedAt, me, roll])

  return { name, options: local?.options ?? [], locked, lockedUntil, busy, error, roll, pick }
}

/**
 * Pesan obrolan umum lewat polling: terbuka tiap 5 detik (tambahan saja, muat penuh tiap ±30 detik agar pesan yang
 * dihapus atau dilaporkan ikut hilang), tertutup tiap 10 detik hanya untuk lencana. Berhenti saat tab tersembunyi.
 */
export function usePublicChat(open: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [unread, setUnread] = useState(0)
  const [online, setOnline] = useState<number | null>(null)
  const [me, setMe] = useState<ChatMe | null>(null)
  const [reminders, setReminders] = useState<ChatReminder[]>([])
  const [unreadRem, setUnreadRem] = useState(0)
  const seenRem = useRef(0)
  const latestRem = useRef(0)
  const remBaseline = useRef(false)
  const [receivedAt, setReceivedAt] = useState(0)
  const lastId = useRef(0)
  const seenId = useRef(0)
  const tick = useRef(0)
  const openRef = useRef(open)

  useEffect(() => {
    openRef.current = open
    if (open) {
      seenId.current = lastId.current
      setUnread(0)
      seenRem.current = latestRem.current
      setUnreadRem(0)
      writeSeen(seenId.current, seenRem.current)
    }
  }, [open])

  const load = useCallback(async (full: boolean) => {
    const firstLoad = lastId.current === 0
    const snap = await fetchChat(full ? 0 : lastId.current)
    if (!snap) {
      setUnavailable(true)
      return
    }
    setUnavailable(false)
    setEnabled(snap.enabled)
    setMe(snap.me)
    setReceivedAt(Date.now())
    setMessages((prev) => {
      if (full) return snap.messages
      if (snap.messages.length === 0) return prev
      const known = new Set(prev.map((m) => m.id))
      return [...prev, ...snap.messages.filter((m) => !known.has(m.id))].slice(-100)
    })
    // Pengingat hanya ikut pada muat penuh; muat tambahan tidak mengubahnya.
    if (snap.reminders) {
      setReminders(snap.reminders)
      const newestRem = snap.reminders.reduce((a, r) => Math.max(a, Date.parse(r.at)), 0)
      latestRem.current = newestRem
      if (openRef.current) {
        seenRem.current = newestRem
        setUnreadRem(0)
      } else if (!remBaseline.current) {
        // Dibuka lagi setelah pergi: hitung pengingat yang muncul sejak terakhir dilihat. Pengunjung baru: tidak ada yang baru.
        const st = readSeen()
        seenRem.current = st.has && st.rem > 0 ? st.rem : newestRem
        setUnreadRem(snap.reminders.filter((r) => Date.parse(r.at) > seenRem.current).length)
      } else setUnreadRem(snap.reminders.filter((r) => Date.parse(r.at) > seenRem.current).length)
      remBaseline.current = true
    }
    const newest = snap.messages.reduce((a, m) => Math.max(a, m.id), full ? 0 : lastId.current)
    lastId.current = Math.max(newest, full ? newest : lastId.current)
    if (openRef.current) {
      seenId.current = lastId.current
      writeSeen(seenId.current, seenRem.current)
    } else if (firstLoad) {
      // Belum pernah membuka panel di perangkat ini: semua pesan orang lain yang masih tampil dihitung belum dibaca.
      const st = readSeen()
      seenId.current = st.has ? Math.min(st.id, lastId.current) : 0
      setUnread(snap.messages.filter((m) => m.id > seenId.current && !m.mine).length)
    } else {
      const fresh = snap.messages.filter((m) => m.id > seenId.current && !m.mine).length
      setUnread((u) => (full ? fresh : u + fresh))
    }
  }, [])

  useEffect(() => {
    let stopped = false
    let timer: number | undefined
    const run = async () => {
      if (stopped) return
      if (document.visibilityState === 'visible') {
        tick.current += 1
        await Promise.all([
          load(lastId.current === 0 || tick.current % FULL_EVERY === 0),
          pingOnline().then((n) => !stopped && setOnline(n)).catch(() => undefined),
        ])
      }
      if (!stopped) timer = window.setTimeout(run, openRef.current ? OPEN_MS : CLOSED_MS)
    }
    void run()
    const wake = () => {
      window.clearTimeout(timer)
      void run()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    window.addEventListener('focus', wake)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      window.removeEventListener('focus', wake)
    }
  }, [load])

  // Buka panel: segera segarkan supaya tidak menunggu giliran polling berikutnya.
  useEffect(() => {
    if (open) {
      void load(true)
      void pingOnline().then(setOnline).catch(() => undefined)
    }
  }, [open, load])

  return { messages, reminders, enabled, unavailable, online, unread: unread + unreadRem, me, receivedAt, refresh: (full = false) => load(full) }
}
