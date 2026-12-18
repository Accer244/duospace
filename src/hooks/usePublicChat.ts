import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchChat, type ChatMe, type ChatMessage, type ChatReminder } from '@/services/publicChatService'

const OPEN_MS = 5_000
const CLOSED_MS = 30_000
const FULL_EVERY = 6
const ALIAS_KEY = 'duospace-chat-alias'
const ALIASES = [
  'Kunang-kunang', 'Bintang Malam', 'Senja', 'Pelangi', 'Embun Pagi', 'Camar', 'Lentera', 'Rembulan', 'Fajar', 'Angin Laut',
  'Merpati', 'Jingga', 'Cahaya', 'Daun Jatuh', 'Ombak', 'Teduh', 'Kabut Tipis', 'Layang-layang', 'Gerimis', 'Sabit',
]

export function randomAlias(): string {
  return ALIASES[Math.floor(Math.random() * ALIASES.length)]!
}

/** Nama samaran: diingat di perangkat ini saja (bukan di server). */
export function useAlias(me: ChatMe | null, receivedAt: number) {
  const [alias, setAliasState] = useState(() => {
    try {
      const saved = localStorage.getItem(ALIAS_KEY)
      if (saved && saved.length >= 2 && saved.length <= 24) return saved
    } catch {
      /* penyimpanan tidak tersedia: pakai nama acak */
    }
    return randomAlias()
  })
  const setAlias = useCallback((next: string) => {
    setAliasState(next)
    try {
      localStorage.setItem(ALIAS_KEY, next)
    } catch {
      /* abaikan */
    }
  }, [])
  // Setelah pesan pertama, nama terikat ke perangkat selama 24 jam: tampilkan nama dari server dan hentikan perubahan.
  const lockedUntil = me && me.locked_seconds > 0 ? receivedAt + me.locked_seconds * 1000 : 0
  const locked = lockedUntil > Date.now()
  return { alias: locked && me ? me.name : alias, setAlias, locked, lockedUntil }
}

/**
 * Pesan obrolan umum lewat polling: terbuka tiap 5 detik (tambahan saja, muat penuh tiap ±30 detik agar pesan yang
 * dihapus atau dilaporkan ikut hilang), tertutup tiap 30 detik hanya untuk lencana. Berhenti saat tab tersembunyi.
 */
export function usePublicChat(open: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [unread, setUnread] = useState(0)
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
      // Pengingat yang sudah ada saat halaman dibuka bukan "pesan baru".
      if (openRef.current || !remBaseline.current) {
        seenRem.current = newestRem
        setUnreadRem(0)
      } else setUnreadRem(snap.reminders.filter((r) => Date.parse(r.at) > seenRem.current).length)
      remBaseline.current = true
    }
    const newest = snap.messages.reduce((a, m) => Math.max(a, m.id), full ? 0 : lastId.current)
    lastId.current = Math.max(newest, full ? newest : lastId.current)
    // Pesan yang sudah ada saat halaman dibuka bukan "pesan baru".
    if (openRef.current || firstLoad) seenId.current = lastId.current
    else {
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
        await load(lastId.current === 0 || tick.current % FULL_EVERY === 0)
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
    return () => {
      stopped = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [load])

  // Buka panel: segera segarkan supaya tidak menunggu giliran polling berikutnya.
  useEffect(() => {
    if (open) void load(true)
  }, [open, load])

  return { messages, reminders, enabled, unavailable, unread: unread + unreadRem, me, receivedAt, refresh: (full = false) => load(full) }
}
