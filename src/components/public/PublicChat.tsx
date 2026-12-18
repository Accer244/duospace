import { Flag, MessageCircle, Send, Shuffle, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { randomAlias, useAlias, usePublicChat } from '@/hooks/usePublicChat'
import { useToast } from '@/hooks/useToast'
import { ChatError, deleteChatMessage, lockText, reportChat, sendChat, type ChatMessage } from '@/services/publicChatService'
import { authErrorMessage } from '@/utils/authErrors'
import { formatTime } from '@/utils/datetime'
import { cn } from '@/utils/cn'

const TINTS = ['bg-sky-deep', 'bg-lilac-deep', 'bg-ok', 'bg-warn', 'bg-bad']
const tintFor = (name: string) => TINTS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length]!

/**
 * Widget obrolan umum: tombol kecil di kanan bawah, panel kecil melayang di atas halaman.
 * Posisi fixed, jadi tidak menggeser atau mengubah tata letak halaman. Hilang sendiri bila dimatikan atau migrasi 019 belum jalan.
 */
export function PublicChat({ canModerate = false }: { canModerate?: boolean }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const { messages, enabled, unavailable, unread, me, receivedAt, refresh } = usePublicChat(open)
  const { alias, setAlias, locked, lockedUntil } = useAlias(me, receivedAt)
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reported, setReported] = useState<Set<number>>(new Set())
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const stick = useRef(true)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    inputRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // Gulir ke pesan terbaru, kecuali pembaca sedang membaca pesan lama.
  useEffect(() => {
    const el = listRef.current
    if (open && el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages, open])

  if (unavailable || enabled === false || enabled === null) return null

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    setError(null)
    try {
      await sendChat(alias, body)
      setText('')
      stick.current = true
      await refresh()
    } catch (err) {
      setError(err instanceof ChatError ? err.message : authErrorMessage(err))
    }
    setBusy(false)
  }

  const report = async (m: ChatMessage) => {
    try {
      await reportChat(m.id)
      setReported((s) => new Set(s).add(m.id))
      toast({ tone: 'success', title: 'Terima kasih, laporan terkirim' })
    } catch (err) {
      toast({ tone: 'error', title: 'Gagal melapor', description: err instanceof ChatError ? err.message : authErrorMessage(err) })
    }
  }

  const remove = async (m: ChatMessage) => {
    try {
      await deleteChatMessage(m.id)
      await refresh(true)
      toast({ tone: 'success', title: 'Pesan dihapus' })
    } catch (err) {
      toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(err) })
    }
  }

  const saveName = () => {
    const n = draftName.trim().replace(/\s+/g, ' ')
    if (n.length >= 2 && n.length <= 24) setAlias(n)
    setEditing(false)
  }

  return (
    <div className="pointer-events-none fixed right-3 bottom-3 z-40 sm:right-5 sm:bottom-5" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {open ? (
        <section
          role="dialog"
          aria-label="Obrolan umum"
          className="chat-pop pointer-events-auto flex h-[min(27rem,70dvh)] w-[min(20.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[1.4rem] border border-line bg-surface shadow-2xl"
        >
          <header className="flex items-center justify-between bg-linear-to-r from-sky/25 to-lilac/25 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold">Obrolan umum</h2>
              <p className="flex items-center gap-1.5 text-xs text-ink-soft">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-ok" />
                Langsung · tanpa akun
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup obrolan"
              className="grid size-9 place-items-center rounded-full bg-surface/70 text-ink-soft transition-colors hover:bg-surface"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>

          <div
            ref={listRef}
            role="log"
            aria-live="polite"
            aria-label="Pesan"
            onScroll={(e) => {
              const el = e.currentTarget
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
            }}
            className="flex flex-1 flex-col gap-2.5 overflow-y-auto bg-surface-2 px-3 py-3"
          >
            <p className="self-center rounded-full border border-line bg-surface px-3 py-1 text-[0.7rem] text-ink-soft">Pesan hilang setelah 24 jam</p>
            {messages.length === 0 && <p className="my-auto text-center text-sm text-ink-soft">Belum ada pesan. Sapa duluan.</p>}
            {messages.map((m) => (
              <div key={m.id} className={cn('group flex max-w-[92%] gap-2', m.mine && 'flex-row-reverse self-end')}>
                <span aria-hidden="true" className={cn('grid size-6 flex-none place-items-center rounded-full text-[0.65rem] font-bold text-on-accent', tintFor(m.name))}>
                  {[...m.name][0]?.toUpperCase()}
                </span>
                <div className={cn('rounded-2xl border px-3 py-1.5 text-[0.82rem] leading-snug', m.mine ? 'rounded-tr-sm border-transparent bg-sky/25' : 'rounded-tl-sm border-line bg-surface')}>
                  <p className="text-[0.68rem] font-bold text-ink-soft">{m.mine ? `${m.name} (kamu)` : m.name}</p>
                  <p className="break-words whitespace-pre-wrap">{m.body}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-[0.65rem] text-ink-soft/80">
                    <time dateTime={m.at}>{formatTime(new Date(m.at))}</time>
                    {!m.mine && !canModerate && (
                      <button
                        type="button"
                        onClick={() => void report(m)}
                        disabled={reported.has(m.id)}
                        aria-label={`Laporkan pesan dari ${m.name}`}
                        className="inline-flex items-center gap-0.5 rounded p-0.5 hover:text-bad disabled:opacity-60"
                      >
                        <Flag className="size-3" aria-hidden="true" />
                        {reported.has(m.id) ? 'Dilaporkan' : 'Laporkan'}
                      </button>
                    )}
                    {canModerate && (
                      <button type="button" onClick={() => void remove(m)} aria-label={`Hapus pesan dari ${m.name}`} className="inline-flex items-center gap-0.5 rounded p-0.5 text-bad">
                        <Trash2 className="size-3" aria-hidden="true" />
                        Hapus
                      </button>
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={send} className="border-t border-line bg-surface p-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs text-ink-soft">
              <span>Nama samaran:</span>
              {locked ? (
                <p className="min-w-0 flex-1 leading-tight">
                  <span className="font-bold text-ink">{alias}</span>
                  <span className="block text-[0.65rem]">Terkunci, bisa diganti dalam {lockText(Math.max(60, Math.round((lockedUntil - Date.now()) / 1000)))}</span>
                </p>
              ) : editing ? (
                <input
                  autoFocus
                  value={draftName}
                  maxLength={24}
                  aria-label="Nama samaran"
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={saveName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      saveName()
                    }
                  }}
                  className="min-w-0 flex-1 rounded-lg border border-sky-deep bg-surface px-2 py-0.5 text-ink focus:outline-none"
                />
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(alias)
                      setEditing(true)
                    }}
                    aria-label="Ubah nama samaran"
                    className="max-w-[9rem] truncate font-bold text-sky-deep hover:underline"
                  >
                    {alias} ✎
                  </button>
                  <button type="button" onClick={() => setAlias(randomAlias())} aria-label="Acak nama samaran" className="inline-flex items-center gap-1 font-semibold text-sky-deep hover:underline">
                    <Shuffle className="size-3" aria-hidden="true" />
                    Acak
                  </button>
                </>
              )}
            </div>
            {error && (
              <p role="alert" className="mb-2 text-xs text-bad">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <input
                ref={inputRef}
                value={text}
                maxLength={300}
                onChange={(e) => setText(e.target.value)}
                placeholder="Tulis pesan…"
                aria-label="Tulis pesan"
                autoComplete="off"
                enterKeyHint="send"
                className="min-h-10 min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-4 text-sm text-ink placeholder:text-ink-soft/70 focus:border-sky-deep focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || text.trim() === ''}
                aria-label="Kirim pesan"
                className="grid size-10 flex-none place-items-center rounded-full bg-sky-deep text-on-accent transition-opacity disabled:opacity-50"
              >
                <Send className="size-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1.5 text-[0.65rem] leading-tight text-ink-soft/80">Jangan bagikan data pribadi. Tautan tidak diizinkan.</p>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={unread > 0 ? `Buka obrolan umum, ${unread} pesan baru` : 'Buka obrolan umum'}
          className="pointer-events-auto relative grid size-13 place-items-center rounded-full bg-linear-to-br from-sky to-lilac text-on-accent shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-deep"
        >
          <MessageCircle className="size-6" aria-hidden="true" />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full border-2 border-mist bg-bad px-1 text-[0.65rem] leading-4 font-bold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      )}
    </div>
  )
}
