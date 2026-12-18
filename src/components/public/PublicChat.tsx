import { BellRing, Flag, MessageCircle, Reply, Send, Shuffle, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useChatName, usePublicChat } from '@/hooks/usePublicChat'
import { useToast } from '@/hooks/useToast'
import { ChatError, deleteChatMessage, lockText, reportChat, sendChat, type ChatMessage, type ChatReminder } from '@/services/publicChatService'
import { authErrorMessage } from '@/utils/authErrors'
import { formatTime } from '@/utils/datetime'
import { cn } from '@/utils/cn'

const TINTS = ['bg-sky-deep', 'bg-lilac-deep', 'bg-ok', 'bg-warn', 'bg-bad']
type Item = { kind: 'msg'; at: number; m: ChatMessage } | { kind: 'rem'; at: number; r: ChatReminder }

const tintFor = (name: string) => TINTS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length]!

/**
 * Widget obrolan umum: tombol kecil di kanan bawah, panel kecil melayang di atas halaman.
 * Posisi fixed, jadi tidak menggeser atau mengubah tata letak halaman. Hilang sendiri bila dimatikan atau migrasi 019 belum jalan.
 */
export function PublicChat({ canModerate = false }: { canModerate?: boolean }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const { messages, reminders, enabled, unavailable, unread, me, receivedAt, refresh } = usePublicChat(open)
  const nm = useChatName(me, receivedAt, open)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reported, setReported] = useState<Set<number>>(new Set())
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [flash, setFlash] = useState<number | null>(null)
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

  // Pesan pengunjung dan pesan pengingat digabung menurut waktu.
  const items = useMemo<Item[]>(
    () =>
      [
        ...messages.map((m): Item => ({ kind: 'msg', at: Date.parse(m.at), m })),
        ...reminders.map((r): Item => ({ kind: 'rem', at: Date.parse(r.at), r })),
      ].sort((a, b) => a.at - b.at),
    [messages, reminders],
  )

  // Gulir ke pesan terbaru, kecuali pembaca sedang membaca pesan lama.
  useEffect(() => {
    const el = listRef.current
    if (open && el && stick.current) el.scrollTop = el.scrollHeight
  }, [items, open])

  useEffect(() => {
    if (flash === null) return
    const t = window.setTimeout(() => setFlash(null), 1400)
    return () => window.clearTimeout(t)
  }, [flash])

  if (unavailable || enabled === false || enabled === null) return null

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    setError(null)
    try {
      await sendChat(body, replyTo?.id ?? null)
      setText('')
      setReplyTo(null)
      stick.current = true
      await refresh()
    } catch (err) {
      setError(err instanceof ChatError ? err.message : authErrorMessage(err))
      // Pesan yang dibalas sudah hilang: lepas balasan agar pesan bisa dikirim biasa.
      if (err instanceof ChatError && /sudah hilang/.test(err.message)) setReplyTo(null)
    }
    setBusy(false)
  }

  const startReply = (m: ChatMessage) => {
    setReplyTo(m)
    inputRef.current?.focus()
  }

  const jump = (id: number) => {
    const el = listRef.current?.querySelector<HTMLElement>(`#chat-msg-${id}`)
    if (!el) return
    stick.current = false
    el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    setFlash(id)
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
            {items.length === 0 && <p className="my-auto text-center text-sm text-ink-soft">Belum ada pesan. Sapa duluan.</p>}
            {items.map((it) =>
              it.kind === 'rem' ? (
                <div
                  key={it.r.key}
                  role="note"
                  aria-label="Pesan pengingat"
                  className="chat-remind w-[92%] max-w-[17.5rem] self-center rounded-2xl border border-dashed border-lilac-deep/50 bg-lilac/15 px-3.5 py-2 text-center"
                >
                  <p className="inline-flex items-center justify-center gap-1 text-[0.65rem] font-bold tracking-wider text-lilac-deep uppercase">
                    <BellRing className="size-3" aria-hidden="true" />
                    Pengingat · <time dateTime={it.r.at}>{formatTime(new Date(it.r.at))}</time>
                  </p>
                  <p className="mt-0.5 text-[0.82rem] leading-snug break-words whitespace-pre-wrap">{it.r.text}</p>
                </div>
              ) : (
                (() => {
                  const m = it.m
                  return (
                    <div id={`chat-msg-${m.id}`} key={m.id} className={cn('group flex max-w-[92%] gap-2', m.mine && 'flex-row-reverse self-end')}>
                      <span aria-hidden="true" className={cn('grid size-6 flex-none place-items-center rounded-full text-[0.65rem] font-bold text-on-accent', tintFor(m.name))}>
                        {[...m.name][0]?.toUpperCase()}
                      </span>
                      <div
                        className={cn(
                          'min-w-0 rounded-2xl border px-3 py-1.5 text-[0.82rem] leading-snug transition-shadow',
                          m.mine ? 'rounded-tr-sm border-transparent bg-sky/25' : 'rounded-tl-sm border-line bg-surface',
                          flash === m.id && 'ring-2 ring-sky-deep',
                        )}
                      >
                        <p className="text-[0.68rem] font-bold text-ink-soft">{m.mine ? `${m.name} (kamu)` : m.name}</p>
                        {m.reply && (
                          <button
                            type="button"
                            onClick={() => jump(m.reply!.id)}
                            disabled={!m.reply.name}
                            aria-label={m.reply.name ? `Balasan untuk ${m.reply.name}: ${m.reply.body ?? ''}. Buka pesan asli` : 'Balasan untuk pesan yang sudah hilang'}
                            className="my-1 block w-full rounded-lg border-l-2 border-sky-deep/70 bg-surface/60 px-2 py-1 text-left text-[0.7rem] leading-snug text-ink-soft enabled:hover:bg-surface"
                          >
                            {m.reply.name ? (
                              <>
                                <span className="block font-bold">{m.reply.name}</span>
                                <span className="line-clamp-2 break-words">{m.reply.body}</span>
                              </>
                            ) : (
                              <span className="italic">Pesan asli sudah hilang</span>
                            )}
                          </button>
                        )}
                        <p className="break-words whitespace-pre-wrap">{m.body}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.65rem] text-ink-soft/80">
                          <time dateTime={m.at}>{formatTime(new Date(m.at))}</time>
                          {!m.mine && (
                            <button
                              type="button"
                              onClick={() => startReply(m)}
                              aria-label={`Balas pesan dari ${m.name}`}
                              className="inline-flex items-center gap-0.5 rounded p-0.5 font-semibold text-sky-deep hover:underline"
                            >
                              <Reply className="size-3" aria-hidden="true" />
                              Balas
                            </button>
                          )}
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
                  )
                })()
              ),
            )}
          </div>

          <form onSubmit={send} className="border-t border-line bg-surface p-2.5">
            <div className="mb-2 text-xs text-ink-soft">
              <div className="flex items-center gap-1.5">
                <span>Nama samaran:</span>
                {nm.locked ? (
                  <p className="min-w-0 flex-1 leading-tight">
                    <span className="font-bold text-ink">{nm.name}</span>
                    <span className="block text-[0.65rem]">Terkunci, sisa {lockText(Math.max(1, Math.round((nm.lockedUntil - Date.now()) / 1000)))}</span>
                  </p>
                ) : (
                  <>
                    <span className="max-w-[9rem] min-w-0 truncate font-bold text-ink">{nm.name ?? '…'}</span>
                    <button
                      type="button"
                      onClick={() => void nm.roll()}
                      disabled={nm.busy}
                      aria-label="Acak nama samaran"
                      className="inline-flex items-center gap-1 font-semibold text-sky-deep hover:underline disabled:opacity-60"
                    >
                      <Shuffle className="size-3" aria-hidden="true" />
                      {nm.options.length > 0 ? 'Acak lagi' : 'Acak'}
                    </button>
                  </>
                )}
              </div>
              {!nm.locked && nm.options.length > 0 && (
                <div role="group" aria-label="Pilih nama samaran" className="mt-1.5 flex flex-wrap gap-1.5">
                  {nm.options.map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => void nm.pick(o)}
                      disabled={nm.busy}
                      aria-pressed={o === nm.name}
                      className={cn(
                        'rounded-full border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60',
                        o === nm.name ? 'border-sky-deep bg-sky/15 text-sky-deep' : 'border-line text-ink hover:bg-surface-2',
                      )}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              )}
              {!nm.locked && nm.options.length === 0 && <p className="mt-0.5 text-[0.65rem]">Dibuat otomatis. Terkunci 24 jam setelah pesan pertama.</p>}
              {nm.error && (
                <p role="alert" className="mt-1 text-bad">
                  {nm.error}
                </p>
              )}
            </div>
            {error && (
              <p role="alert" className="mb-2 text-xs text-bad">
                {error}
              </p>
            )}
            {replyTo && (
              <div className="mb-2 flex items-start gap-2 rounded-xl border-l-2 border-sky-deep bg-surface-2 py-1.5 pr-1.5 pl-2.5 text-xs">
                <p className="min-w-0 flex-1 leading-snug">
                  <span className="block font-bold text-sky-deep">Membalas {replyTo.name}</span>
                  <span className="line-clamp-1 break-words text-ink-soft">{replyTo.body}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  aria-label="Batalkan balasan"
                  className="grid size-6 flex-none place-items-center rounded-full text-ink-soft hover:bg-line"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <input
                ref={inputRef}
                value={text}
                maxLength={300}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  // Esc pertama hanya membatalkan balasan; Esc berikutnya menutup obrolan.
                  if (e.key === 'Escape' && replyTo) {
                    e.stopPropagation()
                    setReplyTo(null)
                  }
                }}
                placeholder={replyTo ? `Balas ${replyTo.name}…` : 'Tulis pesan…'}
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
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      )}
    </div>
  )
}
