import { ChevronLeft, ChevronRight, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EventForm } from '@/components/calendar/EventForm'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { IconButton } from '@/components/ui/IconButton'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { UrgencyBadge } from '@/components/ui/UrgencyBadge'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/useToast'
import { deleteEvent, listEvents, saveEvent } from '@/services/plannerService'
import type { Membership } from '@/types/auth'
import type { CalendarEvent, EventInput } from '@/types/planner'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'
import { formatTime } from '@/utils/datetime'
import { addDays, addMonths, dateKey, formatDateKey, fromLocalInput, weekStart } from '@/utils/jakarta'
import { countdown } from '@/utils/upcoming'

export function CalendarPage() {
  const { membership } = useAuth()
  return membership ? <Calendar membership={membership} /> : null
}

function Calendar({ membership }: { membership: Membership }) {
  const { workspaceId, me, partner } = membership
  const now = useNow()
  const today = dateKey(now)
  const [selected, setSelected] = useState(today)
  const [view, setView] = useState<'month' | 'week'>('month')

  // Bulanan: 6 minggu mulai Senin; mingguan: 7 hari.
  const gridStart = weekStart(view === 'month' ? `${selected.slice(0, 7)}-01` : selected)
  const length = view === 'month' ? 42 : 7
  const days = Array.from({ length }, (_, i) => addDays(gridStart, i))
  const gridEnd = addDays(gridStart, length)

  const fetcher = useCallback(
    () => listEvents(workspaceId, fromLocalInput(`${gridStart}T00:00`), fromLocalInput(`${gridEnd}T00:00`)),
    [workspaceId, gridStart, gridEnd],
  )
  const { data, error, reload } = useLive(fetcher, 'events')
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<CalendarEvent | null>(null)
  const [removing, setRemoving] = useState<CalendarEvent | null>(null)
  const [busy, setBusy] = useState(false)

  const creating = params.has('new')
  const close = () => {
    setEditing(null)
    if (creating) setParams({}, { replace: true })
  }

  const eventsOn = (day: string) => (data ?? []).filter((e) => dateKey(e.starts_at) <= day && dateKey(e.ends_at) >= day)
  const move = (step: number) => setSelected(view === 'month' ? addMonths(selected, step) : addDays(selected, step * 7))
  const nameOf = (id: string) => (id === me.id ? 'Kamu' : (partner?.display_name ?? 'Anggota'))

  const submit = async (input: EventInput) => {
    // Error ditampilkan di dalam formulir (toast tertutup modal).
    await saveEvent(workspaceId, input, editing?.id)
    toast({ tone: 'success', title: editing ? 'Agenda diperbarui' : 'Agenda ditambahkan' })
    setSelected(dateKey(input.starts_at))
    close()
    await reload()
  }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteEvent(removing!.id)
      toast({ tone: 'success', title: 'Agenda dihapus' })
      await reload()
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(e) })
    }
    setBusy(false)
    setRemoving(null)
  }

  const renderEvent = (e: CalendarEvent) => {
    const when = countdown(e.starts_at, e.ends_at, now)
    return (
      <li key={e.id} className="flex items-start gap-2 rounded-2xl border border-line bg-surface p-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-semibold break-words">
            {e.is_private && <Lock className="size-4 shrink-0" aria-label="Pribadi" />}
            {e.title}
          </p>
          <p className="text-sm text-ink-soft">
            {dateKey(e.starts_at) === dateKey(e.ends_at)
              ? `${formatTime(new Date(e.starts_at))} – ${formatTime(new Date(e.ends_at))} WIB`
              : `${formatDateKey(dateKey(e.starts_at), { day: 'numeric', month: 'short' })} – ${formatDateKey(dateKey(e.ends_at), { day: 'numeric', month: 'short' })}`}
          </p>
          {when && (
            <p className="mt-1">
              <UrgencyBadge urgency={when.urgency}>{when.label}</UrgencyBadge>
            </p>
          )}
          <p className="text-sm break-words text-ink-soft">
            {[e.category, `Dibuat oleh ${nameOf(e.created_by)}`].filter(Boolean).join(' · ')}
          </p>
          {e.description && <p className="mt-1 text-sm break-words whitespace-pre-wrap">{e.description}</p>}
        </div>
        <IconButton label={`Ubah ${e.title}`} onClick={() => setEditing(e)}>
          <Pencil className="size-4.5" aria-hidden="true" />
        </IconButton>
        <IconButton label={`Hapus ${e.title}`} onClick={() => setRemoving(e)}>
          <Trash2 className="size-4.5" aria-hidden="true" />
        </IconButton>
      </li>
    )
  }

  return (
    <>
      <PageHeader
        title="Kalender"
        description="Agenda bersama dan pribadi, waktu Asia/Jakarta."
        actions={
          <Button onClick={() => setParams({ new: '1' })}>
            <Plus className="size-4.5" aria-hidden="true" /> Tambah agenda
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <IconButton label="Sebelumnya" onClick={() => move(-1)}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </IconButton>
          <h2 aria-live="polite" className="min-w-40 text-center">
            {view === 'month'
              ? formatDateKey(selected, { month: 'long', year: 'numeric' })
              : `${formatDateKey(gridStart, { day: 'numeric', month: 'short' })} – ${formatDateKey(addDays(gridStart, 6), { day: 'numeric', month: 'short' })}`}
          </h2>
          <IconButton label="Berikutnya" onClick={() => move(1)}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
        <div className="flex gap-1">
          <Button variant="quiet" onClick={() => setSelected(today)}>Hari ini</Button>
          <Button variant="secondary" onClick={() => setView(view === 'month' ? 'week' : 'month')}>
            {view === 'month' ? 'Lihat mingguan' : 'Lihat bulanan'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.slice(0, 7).map((d) => (
          <p key={d} className="py-1 text-center text-xs font-semibold text-ink-soft">
            {formatDateKey(d, { weekday: 'short' })}
          </p>
        ))}
        {days.map((d) => {
          const count = eventsOn(d).length
          const outside = view === 'month' && d.slice(0, 7) !== selected.slice(0, 7)
          return (
            <button
              key={d}
              type="button"
              onClick={() => setSelected(d)}
              aria-pressed={d === selected}
              aria-label={`${formatDateKey(d, { day: 'numeric', month: 'long' })}${d === today ? ' (hari ini)' : ''}, ${count} agenda`}
              className={cn(
                'flex min-h-12 flex-col items-center justify-center rounded-xl border text-sm',
                d === selected ? 'border-sky-deep bg-sky/15 font-semibold' : 'border-line bg-surface hover:bg-surface-2',
                outside && 'opacity-45',
              )}
            >
              <span className={cn('grid size-7 place-items-center rounded-full', d === today && 'bg-sky-deep font-semibold text-on-accent')}>
                {Number(d.slice(8))}
              </span>
              <span className="flex h-1.5 gap-0.5" aria-hidden="true">
                {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                  <span key={i} className="size-1.5 rounded-full bg-sky-deep" />
                ))}
              </span>
            </button>
          )
        })}
      </div>

      {view === 'week' ? (
        <div className="mt-6 space-y-6">
          {days.map((d) => (
            <section key={d} aria-label={formatDateKey(d, { weekday: 'long', day: 'numeric', month: 'long' })}>
              <h2 className={cn(d === today && 'text-sky-deep')}>
                {formatDateKey(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                {d === today && <span className="ml-2 text-sm font-medium">hari ini</span>}
              </h2>
              {eventsOn(d).length === 0 ? (
                <p className="mt-1 text-sm text-ink-soft">Tidak ada agenda.</p>
              ) : (
                <ul className="mt-2 space-y-3">{eventsOn(d).map(renderEvent)}</ul>
              )}
            </section>
          ))}
          {error && (
            <Card role="alert">
              <p className="text-bad">{error}</p>
              <Button variant="secondary" className="mt-3" onClick={() => void reload()}>Coba lagi</Button>
            </Card>
          )}
        </div>
      ) : (
        <section className="mt-6">
          <h2>{formatDateKey(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          {error && (
            <Card role="alert" className="mt-3">
              <p className="text-bad">{error}</p>
              <Button variant="secondary" className="mt-3" onClick={() => void reload()}>Coba lagi</Button>
            </Card>
          )}
          {!data ? (
            !error && <Skeleton className="mt-3 h-20" />
          ) : eventsOn(selected).length === 0 ? (
            <p className="mt-2 text-ink-soft">Belum ada agenda di tanggal ini.</p>
          ) : (
            <ul className="mt-3 space-y-3">{eventsOn(selected).map(renderEvent)}</ul>
          )}
        </section>
      )}

      <Modal open={creating || editing !== null} onClose={close} title={editing ? 'Ubah agenda' : 'Agenda baru'}>
        {(creating || editing) && (
          <EventForm
            key={editing?.id ?? 'new'}
            event={editing}
            defaultDate={selected}
            canBePrivate={!editing || editing.created_by === me.id}
            onSubmit={submit}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Hapus agenda ini?"
        description={`"${removing?.title ?? ''}" akan dihapus permanen.`}
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void remove()}
      />
    </>
  )
}
