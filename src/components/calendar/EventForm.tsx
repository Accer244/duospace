import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Select, Textarea } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import type { CalendarEvent, EventInput } from '@/types/planner'
import { authErrorMessage } from '@/utils/authErrors'
import { fromLocalInput, toLocalInput } from '@/utils/jakarta'

interface EventFormProps {
  event: CalendarEvent | null
  defaultDate: string
  /** Agenda milik pasangan tidak bisa dijadikan pribadi. */
  canBePrivate: boolean
  onSubmit: (input: EventInput) => Promise<void>
}

export function EventForm({ event, defaultDate, canBePrivate, onSubmit }: EventFormProps) {
  const [title, setTitle] = useState(event?.title ?? '')
  const [description, setDescription] = useState(event?.description ?? '')
  const [category, setCategory] = useState(event?.category ?? '')
  const [start, setStart] = useState(event ? toLocalInput(event.starts_at) : `${defaultDate}T09:00`)
  const [end, setEnd] = useState(event ? toLocalInput(event.ends_at) : `${defaultDate}T10:00`)
  const [reminder, setReminder] = useState(event?.reminder_minutes?.toString() ?? '')
  const [isPrivate, setPrivate] = useState(event?.is_private ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const invalid = end < start

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit({
        title: title.trim(),
        description,
        category: category.trim(),
        starts_at: fromLocalInput(start),
        ends_at: fromLocalInput(end),
        reminder_minutes: reminder === '' ? null : Number(reminder),
        is_private: isPrivate,
      })
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Input label="Judul" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Input label="Mulai (WIB)" type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} />
      <Input
        label="Selesai (WIB)"
        type="datetime-local"
        required
        value={end}
        error={invalid ? 'Waktu selesai harus setelah waktu mulai.' : undefined}
        onChange={(e) => setEnd(e.target.value)}
      />
      <Select label="Pengingat" value={reminder} onChange={(e) => setReminder(e.target.value)}>
        <option value="">Tanpa pengingat</option>
        <option value="0">Saat mulai</option>
        <option value="10">10 menit sebelum</option>
        <option value="30">30 menit sebelum</option>
        <option value="60">1 jam sebelum</option>
        <option value="1440">1 hari sebelum</option>
      </Select>
      {reminder !== '' && <p className="text-sm text-ink-soft">Pengingat hanya muncul selama DUOSPACE sedang terbuka.</p>}
      <Input label="Kategori" maxLength={40} value={category} onChange={(e) => setCategory(e.target.value)} />
      <Textarea label="Deskripsi" maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
      {canBePrivate && (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5" checked={isPrivate} onChange={(e) => setPrivate(e.target.checked)} />
          Pribadi (hanya kamu yang bisa melihat)
        </label>
      )}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <Button type="submit" className="w-full" loading={busy} disabled={!title.trim() || !start || !end || invalid}>
        Simpan
      </Button>
    </form>
  )
}
