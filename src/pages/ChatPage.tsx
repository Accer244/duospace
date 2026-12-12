import { MessagesSquare, SendHorizontal, Sparkles, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { IconButton } from '@/components/ui/IconButton'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useToast } from '@/hooks/useToast'
import { askBot, BOT_MENTION, deleteMessage, listMessages, markRead, sendMessage } from '@/services/chatService'
import type { Membership } from '@/types/auth'
import type { Message } from '@/types/goals'
import { newId } from '@/utils/id'
import { authErrorMessage } from '@/utils/authErrors'
import { formatTime } from '@/utils/datetime'
import { dateKey, formatDateKey } from '@/utils/jakarta'

const PAGE = 50

export function ChatPage() {
  const { membership } = useAuth()
  return membership ? <Chat membership={membership} /> : null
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
  const [busy, setBusy] = useState(false)
  // Satu id per isi pesan: kirim ulang setelah gagal tidak membuat pesan ganda.
  const pending = useRef<{ id: string; body: string } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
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
  const lastMine = [...(list ?? [])].reverse().find((m) => m.sender_id === me.id)?.id

  return (
    <>
      <PageHeader title="Obrolan" description={partner ? `Percakapan pribadi kamu dan ${partner.display_name}.` : 'Percakapan pribadi kalian berdua.'} />

      {error && (
        <Card role="alert" className="mb-4">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void reload()}>Coba lagi</Button>
        </Card>
      )}

      {!partner && (
        <p className="mb-4 rounded-2xl bg-lilac/15 p-4 text-sm">Pasanganmu belum bergabung. Pesan yang kamu tulis akan terbaca setelah dia masuk ke ruang ini.</p>
      )}

      {!list ? (
        !error && <Skeleton className="h-64" aria-busy="true" />
      ) : (
        <div className="flex flex-col overflow-hidden rounded-3xl border border-line bg-surface">
          <div
            ref={scroller}
            onScroll={(e) => {
              const el = e.currentTarget
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
            }}
            role="log"
            aria-label="Riwayat obrolan"
            className="h-[calc(100dvh-28rem)] min-h-40 overflow-y-auto lg:h-[55dvh] p-4"
          >
            {list.length === 0 ? (
              <div className="grid h-full place-items-center">
                <EmptyState icon={MessagesSquare} title="Belum ada percakapan" description="Kirim pesan pertama untuk memulai." />
              </div>
            ) : (
              <>
                {list.length >= limit && (
                  <div className="mb-4 text-center">
                    <Button variant="quiet" onClick={() => setLimit(limit + PAGE)}>Muat pesan lebih lama</Button>
                  </div>
                )}
                {days.map(([day, msgs]) => (
                  <section key={day} className="mb-4">
                    <h2 className="mb-3 text-center text-xs font-semibold text-ink-soft">
                      {formatDateKey(day, { weekday: 'long', day: 'numeric', month: 'long' })}
                    </h2>
                    <ul className="space-y-2">
                      {msgs.map((m) => {
                        const mine = m.sender_id === me.id
                        if (m.is_bot) {
                          return (
                            <li key={m.id} className="flex justify-start">
                              <div className="flex max-w-[85%] items-end gap-1">
                                <div className="min-w-0 rounded-2xl rounded-bl-md bg-lilac/20 px-3.5 py-2">
                                  <p className="mb-0.5 flex items-center gap-1 text-xs font-semibold text-lilac-deep">
                                    <Sparkles className="size-3.5" aria-hidden="true" /> Bot
                                  </p>
                                  <p className="break-words whitespace-pre-wrap">{m.body}</p>
                                  <p className="mt-0.5 text-xs text-ink-soft">{formatTime(new Date(m.created_at))}</p>
                                </div>
                                <IconButton label="Hapus pesan bot" className="size-8 opacity-60" onClick={() => setRemoving(m)}>
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </IconButton>
                              </div>
                            </li>
                          )
                        }
                        return (
                          <li key={m.id} className={mine ? 'flex justify-end' : 'flex justify-start'}>
                            <div className="flex max-w-[85%] items-end gap-1">
                              {mine && (
                                <IconButton label="Hapus pesan" className="size-8 opacity-60" onClick={() => setRemoving(m)}>
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </IconButton>
                              )}
                              <div className={mine ? 'min-w-0 rounded-2xl rounded-br-md bg-sky-deep px-3.5 py-2 text-on-accent' : 'min-w-0 rounded-2xl rounded-bl-md bg-surface-2 px-3.5 py-2'}>
                                <p className="break-words whitespace-pre-wrap">{m.body}</p>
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
          <form onSubmit={send} className="border-t border-line p-3">
            {botBusy && <p role="status" className="mb-2 text-sm text-ink-soft">Bot sedang menulis…</p>}
            {sendError && <p role="alert" className="mb-2 text-sm text-bad">{sendError}</p>}
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor="pesan">Tulis pesan</label>
              <textarea
                id="pesan"
                rows={1}
                maxLength={2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                placeholder="Tulis pesan atau @bot…"
                className="max-h-32 min-h-11 w-full min-w-0 resize-none rounded-2xl border border-line bg-surface px-4 py-2.5 text-ink focus:border-sky-deep focus:outline-none"
              />
              <Button type="submit" loading={sending} disabled={!text.trim()} aria-label="Kirim pesan" className="size-11 shrink-0 px-0">
                <SendHorizontal className="size-5" aria-hidden="true" />
              </Button>
            </div>
          </form>
        </div>
      )}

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
    </>
  )
}
