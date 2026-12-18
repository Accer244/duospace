import { BellRing, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Select, Textarea } from '@/components/ui/Field'
import { useToast } from '@/hooks/useToast'
import { deleteReminder, getReminders, REMIND_EVERY, reminderHours, saveReminder, type ReminderRow } from '@/services/publicChatService'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'

const MAX = 10
const hh = (h: number) => `${String(h).padStart(2, '0')}.00`
const EVERY_LABEL: Record<number, string> = { 1: 'Setiap 1 jam', 2: 'Setiap 2 jam', 3: 'Setiap 3 jam', 4: 'Setiap 4 jam', 6: 'Setiap 6 jam', 8: 'Setiap 8 jam', 12: 'Setiap 12 jam', 24: 'Sekali sehari' }

/** Ringkasan jadwal, mis. "Setiap 3 jam · 07.00, 10.00, ... WIB". */
function scheduleText(every: number, start: number): string {
  const hours = reminderHours(every, start)
  if (every === 24) return `Sekali sehari · pukul ${hh(start)} WIB`
  return `${EVERY_LABEL[every]} · ${hours.map(hh).join(', ')} WIB`
}

interface Draft {
  id: string | null
  body: string
  every_hours: number
  start_hour: number
  enabled: boolean
}
const EMPTY: Draft = { id: null, body: '', every_hours: 1, start_hour: 0, enabled: true }

/** Pesan pengingat terjadwal di obrolan umum: tampil sebagai gelembung di tengah obrolan. */
export function ReminderManager() {
  const toast = useToast()
  const [rows, setRows] = useState<ReminderRow[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<ReminderRow | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = () =>
    getReminders().then(
      (r) => {
        setRows(r)
        setLoadError(null)
      },
      (e) => setLoadError(authErrorMessage(e)),
    )
  useEffect(() => {
    void load()
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft) return
    setSaving(true)
    setError(null)
    try {
      await saveReminder({ ...draft, body: draft.body.trim() })
      toast({ tone: 'success', title: draft.id ? 'Pengingat diperbarui' : 'Pengingat ditambahkan' })
      setDraft(null)
      await load()
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setSaving(false)
  }

  const toggle = async (r: ReminderRow) => {
    setBusyId(r.id)
    try {
      await saveReminder({ id: r.id, body: r.body, every_hours: r.every_hours, start_hour: r.start_hour, enabled: !r.enabled })
      await load()
    } catch (err) {
      toast({ tone: 'error', title: 'Gagal menyimpan', description: authErrorMessage(err) })
    }
    setBusyId(null)
  }

  return (
    <div className="border-t border-line pt-5">
      <h3 className="inline-flex items-center gap-2 text-lg">
        <BellRing className="size-5 text-lilac-deep" aria-hidden="true" />
        Pesan pengingat
      </h3>
      <p className="mt-1 text-sm text-ink-soft">
        Muncul otomatis sebagai gelembung di tengah obrolan umum (beda dari pesan pengunjung), pada jam bulat sesuai jadwal, zona WIB. Pengunjung tidak bisa membalas atau melaporkannya. Pengingat yang dimatikan atau dihapus ikut hilang dari obrolan, dan perubahan teks berlaku juga untuk kemunculan dalam 24 jam terakhir. Obrolan menyegarkan diri tiap ±30 detik, jadi pengingat baru bisa telat sebentar.
      </p>

      {loadError ? (
        <p role="alert" className="mt-3 text-sm text-bad">
          {loadError}
        </p>
      ) : !rows ? (
        <p className="mt-3 text-sm text-ink-soft">Memuat…</p>
      ) : (
        <>
          {rows.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">Belum ada pengingat.</p>
          ) : (
            <ul className="mt-3 space-y-2" aria-label="Daftar pengingat">
              {rows.map((r) => (
                <li key={r.id} className={cn('flex items-start gap-3 rounded-2xl border border-line bg-surface-2 p-3', !r.enabled && 'opacity-70')}>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold break-words">{r.body}</p>
                    <p className="mt-0.5 text-sm text-ink-soft">{scheduleText(r.every_hours, r.start_hour)}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={r.enabled}
                    aria-label={`Pengingat: ${r.body}`}
                    disabled={busyId === r.id}
                    onClick={() => void toggle(r)}
                    className={cn('relative mt-0.5 h-7 w-12 flex-none rounded-full transition-colors disabled:opacity-60', r.enabled ? 'bg-sky-deep' : 'bg-line')}
                  >
                    <span className={cn('absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform', r.enabled && 'translate-x-5')} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null)
                      setDraft({ id: r.id, body: r.body, every_hours: r.every_hours, start_hour: r.start_hour, enabled: r.enabled })
                    }}
                    aria-label={`Ubah pengingat: ${r.body}`}
                    className="grid size-9 flex-none place-items-center rounded-full text-ink-soft hover:bg-line"
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => setRemoving(r)} aria-label={`Hapus pengingat: ${r.body}`} className="grid size-9 flex-none place-items-center rounded-full text-bad hover:bg-line">
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {draft ? (
            <form className="mt-4 space-y-4 rounded-2xl border border-line p-4" onSubmit={submit}>
              <h4 className="font-semibold">{draft.id ? 'Ubah pengingat' : 'Pengingat baru'}</h4>
              <div>
                <Textarea
                  label="Isi pengingat"
                  value={draft.body}
                  maxLength={200}
                  rows={2}
                  placeholder="mis. Ingat minum air dan jaga kata-kata ya"
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                />
                <p className="mt-1 text-right text-xs text-ink-soft">{draft.body.length}/200</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Select label="Diulang" value={draft.every_hours} onChange={(e) => setDraft({ ...draft, every_hours: Number(e.target.value) })}>
                  {REMIND_EVERY.map((n) => (
                    <option key={n} value={n}>
                      {EVERY_LABEL[n]}
                    </option>
                  ))}
                </Select>
                <Select label="Mulai dari jam (WIB)" value={draft.start_hour} onChange={(e) => setDraft({ ...draft, start_hour: Number(e.target.value) })}>
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {hh(h)}
                    </option>
                  ))}
                </Select>
              </div>
              <p className="text-sm text-ink-soft">Muncul: {scheduleText(draft.every_hours, draft.start_hour)}</p>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} className="size-4 accent-sky-deep" />
                Aktif
              </label>
              {error && (
                <p role="alert" className="text-sm text-bad">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={saving} disabled={draft.body.trim() === ''}>
                  Simpan
                </Button>
                <Button variant="secondary" onClick={() => setDraft(null)} disabled={saving}>
                  Batal
                </Button>
              </div>
            </form>
          ) : (
            <div className="mt-4">
              <Button
                variant="secondary"
                disabled={rows.length >= MAX}
                onClick={() => {
                  setError(null)
                  setDraft(EMPTY)
                }}
              >
                Tambah pengingat
              </Button>
              {rows.length >= MAX && <p className="mt-2 text-sm text-ink-soft">Sudah {MAX} pengingat (batas maksimal). Hapus satu untuk menambah.</p>}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={removing !== null}
        title="Hapus pengingat ini?"
        description="Pengingat dan semua kemunculannya di obrolan umum hilang."
        confirmLabel="Hapus"
        tone="danger"
        loading={busyId === 'del'}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return
          setBusyId('del')
          try {
            await deleteReminder(removing.id)
            setRemoving(null)
            await load()
          } catch (err) {
            toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(err) })
          }
          setBusyId(null)
        }}
      />
    </div>
  )
}
