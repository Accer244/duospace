import { Bot, ChevronDown, MessagesSquare, SendHorizontal, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { IconButton } from '@/components/ui/IconButton'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/useToast'
import { askBot, BOT_MENTION, deleteMessage, listMessages, markRead, sendMessage } from '@/services/chatService'
import type { Membership } from '@/types/auth'
import type { Message } from '@/types/goals'
import { newId } from '@/utils/id'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'
import { formatTime } from '@/utils/datetime'
import { dateKey, formatDateKey } from '@/utils/jakarta'

const PAGE = 50
/** Pesan beruntun dari pengirim yang sama dalam selang ini dikelompokkan. */
const GROUP_MS = 5 * 60_000

export function ChatPage() {
  const { membership } = useAuth()
  return membership ? <Chat membership={membership} /> : null
}

/** Menandai "@bot" di dalam pesan supaya jelas bahwa pesan itu ditujukan ke bot. */
function MessageText({ body, mine }: { body: string; mine: boolean }) {
  return (
    <p className="break-words whitespace-pre-wrap">
      {body.split(/((?:^|\s)@bot\b)/i).map((part, i) =>
        /^\s?@bot$/i.test(part) ? (
          <strong key={i} className={mine ? 'rounded bg-white/20 px-1' : 'rounded bg-lilac/30 px-1'}>
            {part}
          </strong>
        ) : (
          part
        ),
      )}
    </p>
  )
}

function Chat({ membership }: { membership: Membership }) {
  const { workspaceId, me, partner } = membership
  const toast = useToast()
  const [limit, setLimit] = useState(PAGE)
  const fetcher = useCallback(() => listMessages(workspaceId, limit), [workspaceId, limit])
  const { data, error, reload } = useLive(fetcher, 'messages', 4000)
  // Pesan lama tetap tampil saat memuat halaman yang lebih panjang.
  const last = useRef<Message[] | null>(null)
  if (data) last.current = data
  const list = data ?? last.current

  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Message | null>(null)
  const [botBusy, setBotBusy] = useState(false)
  const now = useNow(5000)
  const [busy, setBusy] = useState(false)
  // Satu id per isi pesan: kirim ulang setelah gagal tidak membuat pesan ganda.
  const pending = useRef<{ id: string; body: string } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const [atBottom, setAtBottom] = useState(true)
  const box = useRef<HTMLTextAreaElement>(null)
  const marking = useRef(false)

  useLayoutEffect(() => {
    const el = scroller.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [list])

  const unread = partner && list ? list.some((m) => m.sender_id === partner.id && m.read_at === null) : false
  useEffect(() => {
    if (!unread || !partner || marking.current || document.visibilityState !== 'visible') return
    marking.current = true
    markRead(workspaceId, partner.id)
      .then(() => reload())
      .catch(() => undefined)
      .finally(() => {
        marking.current = false
      })
  }, [unread, partner, workspaceId, reload])

  // Kotak ketik tumbuh sesuai isi (maks. ±8 baris), kembali satu baris setelah terkirim.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 184)}px`
  }, [text])

  // Menekan tombol tidak boleh melepas fokus kotak ketik: di HP keyboard menutup dan tata letak bergeser.
  const keepFocus = (e: MouseEvent) => e.preventDefault()

  const askBotHere = () => {
    if (!BOT_MENTION.test(text)) setText(`@bot ${text}`.trimEnd() + ' ')
    box.current?.focus()
  }

  const jumpToLatest = () => {
    const el = scroller.current
    if (!el) return
    stick.current = true
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }

  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    if (pending.current?.body !== body) pending.current = { id: newId(), body }
    setSending(true)
    setSendError(null)
    let sentId: string | null = null
    try {
      await sendMessage(workspaceId, pending.current.id, body)
      sentId = pending.current.id
      pending.current = null
      setText('')
      stick.current = true
      await reload()
    } catch (err) {
      setSendError(authErrorMessage(err))
    }
    setSending(false)
    if (sentId && BOT_MENTION.test(body)) {
      setBotBusy(true)
      try {
        await askBot(sentId)
        await reload()
      } catch {
        toast({ tone: 'error', title: 'Bot tidak menjawab', description: 'Fungsi bot belum terpasang atau sedang bermasalah.' })
      }
      setBotBusy(false)
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  const days = (list ?? []).reduce<[string, Message[]][]>((acc, m) => {
    const key = dateKey(m.created_at)
    const tail = acc[acc.length - 1]
    if (tail && tail[0] === key) tail[1].push(m)
    else acc.push([key, [m]])
    return acc
  }, [])
  // Pertanyaan @bot yang belum dijawab: tampil untuk KEDUA pengguna, lengkap dengan siapa penanyanya.
  const answered = new Set((list ?? []).filter((m) => m.is_bot && m.reply_to).map((m) => m.reply_to))
  const asking = (list ?? []).find(
    (m) => !m.is_bot && BOT_MENTION.test(m.body) && !answered.has(m.id) && now.getTime() - new Date(m.created_at).getTime() < 90_000,
  )
  const askerName = asking ? (asking.sender_id === me.id ? 'kamu' : (partner?.display_name ?? 'pasanganmu')) : null
  const lastMine = [...(list ?? [])].reverse().find((m) => m.sender_id === me.id)?.id

  const partnerName = partner?.display_name ?? 'Pasangan'
  const shell = 'flex min-h-0 flex-1 flex-col overflow-hidden bg-surface sm:rounded-3xl sm:border sm:border-line sm:shadow-sm'

  return (
    <div className={shell}>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-6">
        <Avatar name={partner?.display_name} src={partner?.avatar} className="size-10" />
        <div className="min-w-0">
          <h1 className="truncate text-base leading-tight font-bold">Obrolan</h1>
          <p className="truncate text-sm text-ink-soft">
            {partner ? `Kamu dan ${partner.display_name}` : 'Pasangan belum bergabung'}
            <span className="hidden sm:inline"> · ketik <strong className="font-semibold">@bot</strong> untuk bertanya ke bot</span>
          </p>
        </div>
      </div>

      {error && (
        <Card role="alert" className="m-4">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void reload()}>Coba lagi</Button>
        </Card>
      )}

      {!partner && (
        <p className="mx-4 mt-3 rounded-2xl bg-lilac/15 p-3 text-sm sm:mx-6">
          Pasanganmu belum bergabung. Pesan yang kamu tulis akan terbaca setelah dia masuk ke ruang ini.
        </p>
      )}

      {!list ? (
        <div className="flex-1 p-4 sm:p-6">{!error && <Skeleton className="h-full min-h-40" aria-busy="true" />}</div>
      ) : (
        <div className="relative min-h-0 flex-1">
          <div
            ref={scroller}
            onScroll={(e) => {
              const el = e.currentTarget
              const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80
              stick.current = near
              setAtBottom(near)
            }}
            role="log"
            aria-label="Riwayat obrolan"
            className="h-full overflow-y-auto overscroll-contain px-3 pb-3 sm:px-6"
          >
            {list.length === 0 ? (
              <div className="grid h-full place-items-center">
                <EmptyState icon={MessagesSquare} title="Belum ada percakapan" description="Kirim pesan pertama untuk memulai." />
              </div>
            ) : (
              <>
                {list.length >= limit && (
                  <div className="pt-3 text-center">
                    <Button variant="quiet" onClick={() => setLimit(limit + PAGE)}>Muat pesan lebih lama</Button>
                  </div>
                )}
                {days.map(([day, msgs]) => (
                  <section key={day}>
                    <h2 className="sticky top-0 z-10 flex justify-center py-3">
                      <span className="rounded-full bg-surface-2/95 px-3 py-1 text-xs font-semibold text-ink-soft shadow-sm">
                        {formatDateKey(day, { weekday: 'long', day: 'numeric', month: 'long' })}
                      </span>
                    </h2>
                    <ul className="flex flex-col">
                      {msgs.map((m, i) => {
                        const mine = m.sender_id === me.id
                        const prev = msgs[i - 1]
                        const grouped =
                          !!prev && !m.is_bot && !prev.is_bot && prev.sender_id === m.sender_id &&
                          new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < GROUP_MS
                        const gap = i === 0 ? '' : grouped ? 'mt-0.5' : 'mt-3'
                        const trash = 'size-8 shrink-0 opacity-60 lg:opacity-0 lg:group-hover/msg:opacity-60 lg:focus-visible:opacity-100'

                        if (m.is_bot) {
                          const asker = list.find((x) => x.id === m.reply_to)?.sender_id
                          const to = asker ? (asker === me.id ? 'kamu' : partnerName) : null
                          return (
                            <li key={m.id} className={cn('group/msg flex justify-center', gap || 'mt-3')}>
                              <div className="flex w-full max-w-[96%] items-start gap-1 sm:max-w-[80%] lg:max-w-[70%]">
                                <div className="min-w-0 flex-1 rounded-2xl border border-dashed border-lilac-deep/60 bg-lilac/15 px-4 py-3">
                                  <p className="mb-1 flex flex-wrap items-center gap-x-1.5 text-xs font-semibold text-lilac-deep">
                                    <Bot className="size-4" aria-hidden="true" />
                                    <span className="sr-only">Pesan dari </span>Bot
                                    {to && <span className="font-normal text-ink-soft">· menjawab {to}</span>}
                                  </p>
                                  <p className="break-words whitespace-pre-wrap">{m.body}</p>
                                  <p className="mt-1 text-xs text-ink-soft">{formatTime(new Date(m.created_at))} · Jawaban AI, bisa keliru</p>
                                </div>
                                <IconButton label="Hapus pesan bot" className={trash} onClick={() => setRemoving(m)}>
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </IconButton>
                              </div>
                            </li>
                          )
                        }

                        return (
                          <li key={m.id} className={cn('group/msg flex', mine ? 'justify-end' : 'justify-start', gap)}>
                            <div className="flex max-w-[88%] items-end gap-1.5 sm:max-w-[75%] lg:max-w-[65%]">
                              {!mine &&
                                (grouped ? (
                                  <span className="size-8 shrink-0" aria-hidden="true" />
                                ) : (
                                  <Avatar name={partner?.display_name} src={partner?.avatar} className="size-8 text-xs" />
                                ))}
                              {mine && (
                                <IconButton label="Hapus pesan" className={trash} onClick={() => setRemoving(m)}>
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </IconButton>
                              )}
                              <div
                                className={cn(
                                  'min-w-0 rounded-2xl px-3.5 py-2',
                                  mine ? 'bg-sky-deep text-on-accent' : 'bg-surface-2',
                                  mine ? (grouped ? 'rounded-br-2xl' : 'rounded-br-md') : grouped ? 'rounded-bl-2xl' : 'rounded-bl-md',
                                )}
                              >
                                {!mine && !grouped && <p className="mb-0.5 text-xs font-semibold text-ink-soft">{partnerName}</p>}
                                <MessageText body={m.body} mine={mine} />
                                <p className={mine ? 'mt-0.5 text-right text-xs opacity-80' : 'mt-0.5 text-xs text-ink-soft'}>
                                  {formatTime(new Date(m.created_at))}
                                  {mine && m.id === lastMine && <> · {m.read_at ? 'Dibaca' : 'Terkirim'}</>}
                                </p>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ))}
              </>
            )}
          </div>
          {!atBottom && list.length > 0 && (
            <button
              type="button"
              onClick={jumpToLatest}
              className="absolute right-4 bottom-3 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-medium shadow-md hover:bg-surface-2"
            >
              <ChevronDown className="size-4" aria-hidden="true" /> Pesan terbaru
            </button>
          )}
        </div>
      )}

      <form onSubmit={send} className="border-t border-line bg-surface p-3 sm:p-4">
        {(botBusy || asking) && (
          <p role="status" className="mb-2 flex items-center gap-1.5 text-sm text-lilac-deep">
            <Bot className="size-4" aria-hidden="true" />
            {askerName ? `Bot sedang menjawab pertanyaan ${askerName}…` : 'Bot sedang menulis…'}
          </p>
        )}
        {sendError && <p role="alert" className="mb-2 text-sm text-bad">{sendError}</p>}
        <div className="flex items-end gap-2">
          <IconButton label="Tanya bot" className="size-11 text-lilac-deep" onMouseDown={keepFocus} onClick={askBotHere}>
            <Bot className="size-5" aria-hidden="true" />
          </IconButton>
          <label className="sr-only" htmlFor="pesan">Tulis pesan</label>
          <textarea
            ref={box}
            id="pesan"
            rows={1}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            placeholder="Tulis pesan atau @bot…"
            className="max-h-[11.5rem] min-h-11 w-full min-w-0 resize-none rounded-3xl border border-line bg-mist px-4 py-2.5 text-base text-ink focus:border-sky-deep focus:outline-none"
          />
          <Button type="submit" loading={sending} disabled={!text.trim()} aria-label="Kirim pesan" onMouseDown={keepFocus} className="size-11 shrink-0 rounded-full px-0! disabled:bg-surface-2 disabled:text-ink-soft disabled:opacity-100!">
            <SendHorizontal className="size-5" aria-hidden="true" />
          </Button>
        </div>
        <p className="mt-1.5 hidden px-2 text-xs text-ink-soft sm:block">Enter kirim · Shift+Enter baris baru</p>
      </form>

      <ConfirmDialog
        open={removing !== null}
        title="Hapus pesan ini?"
        description="Pesan akan terhapus untuk kalian berdua."
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          setBusy(true)
          try {
            await deleteMessage(removing!.id)
            await reload()
          } catch (e) {
            toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(e) })
          }
          setBusy(false)
          setRemoving(null)
        }}
      />
    </div>
  )
}
