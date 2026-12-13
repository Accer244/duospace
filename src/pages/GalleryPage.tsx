import { ImagePlus, Images, Plus } from 'lucide-react'
import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Lightbox } from '@/components/gallery/Lightbox'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DateField } from '@/components/ui/DateField'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select, Textarea } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/useToast'
import { addMemory, deleteMemory, listMemories, MAX_MEMORIES, updateMemory } from '@/services/galleryService'
import type { Memory, MemorySort } from '@/types/memories'
import { authErrorMessage } from '@/utils/authErrors'
import { toPhotoPair } from '@/utils/image'
import { dateKey, formatDateKey } from '@/utils/jakarta'

const MAX_PER_BATCH = 10

const SORT_LABEL: Record<MemorySort, string> = {
  date_desc: 'Tanggal foto: terbaru dulu',
  date_asc: 'Tanggal foto: terlama dulu',
  added_desc: 'Terakhir ditambahkan',
}

function sortMemories(list: Memory[], sort: MemorySort): Memory[] {
  const byAdded = (a: Memory, b: Memory) => b.created_at.localeCompare(a.created_at)
  const copy = [...list]
  if (sort === 'added_desc') return copy.sort(byAdded)
  const sign = sort === 'date_desc' ? -1 : 1
  return copy.sort((a, b) => sign * a.taken_on.localeCompare(b.taken_on) || sign * a.created_at.localeCompare(b.created_at))
}

function UploadForm({ today, remaining, onSubmit }: { today: string; remaining: number; onSubmit: (files: File[], date: string, caption: string, step: (n: number) => void) => Promise<string[]> }) {
  const [files, setFiles] = useState<File[]>([])
  const [date, setDate] = useState(today)
  const [caption, setCaption] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [errors, setErrors] = useState<string[]>([])

  const limit = Math.min(MAX_PER_BATCH, remaining)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErrors([])
    setProgress(0)
    setErrors(await onSubmit(files, date, caption.trim(), setProgress))
    setProgress(null)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Input
        label={`Pilih foto (maksimal ${limit})`}
        type="file"
        accept="image/*"
        multiple
        required
        className="py-2"
        onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, limit))}
        hint={files.length > 0 ? `${files.length} foto dipilih` : 'Foto dikecilkan otomatis agar hemat ruang.'}
      />
      <DateField label="Tanggal foto" value={date} onChange={setDate} required />
      <Textarea label="Keterangan (opsional)" maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} />
      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 text-sm text-bad">
          {errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <Button type="submit" className="w-full" loading={progress !== null} disabled={files.length === 0 || !date}>
        {progress !== null ? `Memproses ${Math.min(progress + 1, files.length)} dari ${files.length}…` : 'Unggah'}
      </Button>
    </form>
  )
}

function EditForm({ memory, onSubmit }: { memory: Memory; onSubmit: (date: string, caption: string) => Promise<void> }) {
  const [date, setDate] = useState(memory.taken_on)
  const [caption, setCaption] = useState(memory.caption)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit(date, caption.trim())
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <img src={memory.thumb} alt="" className="mx-auto h-28 rounded-xl object-cover" />
      <DateField label="Tanggal foto" value={date} onChange={setDate} required />
      <Textarea label="Keterangan" maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={busy} disabled={!date}>
        Simpan
      </Button>
    </form>
  )
}

export function GalleryPage() {
  const { membership } = useAuth()
  return membership ? <Gallery workspaceId={membership.workspaceId} /> : null
}

function Gallery({ workspaceId }: { workspaceId: string }) {
  const { membership } = useAuth()
  const fetcher = useCallback(() => listMemories(workspaceId), [workspaceId])
  const { data, error, reload } = useLive(fetcher, 'memories')
  const toast = useToast()
  const today = dateKey(useNow())
  const [sort, setSort] = useState<MemorySort>('date_desc')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Memory | null>(null)
  const [removing, setRemoving] = useState<Memory | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  const items = useMemo(() => sortMemories(data ?? [], sort), [data, sort])
  const names = useMemo(() => {
    const map: Record<string, string> = {}
    if (membership) {
      map[membership.me.id] = 'oleh kamu'
      if (membership.partner) map[membership.partner.id] = `oleh ${membership.partner.display_name}`
    }
    return map
  }, [membership])
  const nameOf = (id: string | null) => (id ? (names[id] ?? 'oleh anggota') : 'oleh anggota')

  const groups = useMemo(() => {
    if (sort === 'added_desc') return [{ key: 'all', label: '', list: items.map((m, i) => ({ m, i })) }]
    const out: { key: string; label: string; list: { m: Memory; i: number }[] }[] = []
    items.forEach((m, i) => {
      const key = m.taken_on.slice(0, 7)
      let g = out[out.length - 1]
      if (!g || g.key !== key) {
        g = { key, label: formatDateKey(`${key}-01`, { month: 'long', year: 'numeric' }), list: [] }
        out.push(g)
      }
      g.list.push({ m, i })
    })
    return out
  }, [items, sort])

  const upload = async (files: File[], date: string, caption: string, step: (n: number) => void): Promise<string[]> => {
    const failed: string[] = []
    let saved = 0
    for (const [n, file] of files.entries()) {
      step(n)
      try {
        const { image, thumb } = await toPhotoPair(file)
        await addMemory(workspaceId, { taken_on: date, caption, image, thumb })
        saved++
      } catch (e) {
        failed.push(`${file.name}: ${e instanceof Error ? authErrorMessage(e) : 'gagal diunggah.'}`)
      }
    }
    if (saved > 0) {
      toast({ tone: 'success', title: saved === 1 ? 'Foto ditambahkan' : `${saved} foto ditambahkan` })
      await reload()
    }
    if (failed.length === 0) setAdding(false)
    return failed
  }

  const remaining = Math.max(0, MAX_MEMORIES - (data?.length ?? 0))
  const current = open === null ? null : (items[open] ?? null)

  return (
    <>
      <PageHeader
        title="Galeri"
        description="Foto-foto kenangan kalian berdua. Hanya kalian yang bisa melihatnya."
        actions={
          <Button onClick={() => setAdding(true)} disabled={remaining === 0}>
            <Plus className="size-4.5" aria-hidden="true" /> Tambah foto
          </Button>
        }
      />

      {error && !data && (
        <p role="alert" className="mb-4 text-bad">
          {error}
        </p>
      )}

      {!data ? (
        !error && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Memuat galeri">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-square rounded-2xl" />
            ))}
          </div>
        )
      ) : data.length === 0 ? (
        <EmptyState icon={Images} title="Galeri masih kosong" description="Tambahkan foto pertama kalian. Tiap foto bisa diberi tanggal dan keterangan.">
          <Button onClick={() => setAdding(true)}>
            <ImagePlus className="size-4.5" aria-hidden="true" /> Tambah foto
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <p className="text-ink-soft">{data.length} foto</p>
            <div className="w-full sm:w-64">
              <Select label="Urutkan" value={sort} onChange={(e) => setSort(e.target.value as MemorySort)}>
                {Object.entries(SORT_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="space-y-8">
            {groups.map((g) => (
              <section key={g.key} aria-label={g.label || 'Semua foto'}>
                {g.label && <h2 className="mb-3 text-ink-soft">{g.label}</h2>}
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
                  {g.list.map(({ m, i }) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => setOpen(i)}
                        className="group relative block aspect-square w-full overflow-hidden rounded-2xl bg-surface-2"
                        aria-label={`Buka foto ${formatDateKey(m.taken_on, { day: 'numeric', month: 'long', year: 'numeric' })}${m.caption ? `: ${m.caption}` : ''}`}
                      >
                        <img src={m.thumb} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
                        <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 to-transparent px-2.5 pt-6 pb-2 text-left text-xs font-medium text-white">
                          {formatDateKey(m.taken_on, { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}

      <Lightbox
        items={items}
        index={open}
        nameOf={nameOf}
        onIndex={setOpen}
        onClose={() => setOpen(null)}
        onEdit={setEditing}
        onDelete={setRemoving}
      />

      <Modal open={adding} onClose={() => setAdding(false)} title="Tambah foto" description="Semua foto yang dipilih memakai tanggal dan keterangan yang sama; bisa diubah satu per satu nanti.">
        {adding && <UploadForm today={today} remaining={remaining} onSubmit={upload} />}
      </Modal>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title="Ubah foto">
        {editing && (
          <EditForm
            memory={editing}
            onSubmit={async (date, caption) => {
              await updateMemory(editing.id, { taken_on: date, caption })
              toast({ tone: 'success', title: 'Foto diperbarui' })
              setEditing(null)
              await reload()
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Hapus foto ini?"
        description="Foto dihapus dari galeri untuk kalian berdua dan tidak bisa dikembalikan."
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return
          setBusy(true)
          try {
            await deleteMemory(removing.id)
            toast({ tone: 'success', title: 'Foto dihapus' })
            setRemoving(null)
            // Tetap di penampil jika masih ada foto; indeks digeser agar tidak melewati batas.
            if (open !== null && current?.id === removing.id) setOpen(items.length <= 1 ? null : Math.min(open, items.length - 2))
            await reload()
          } catch (e) {
            toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(e) })
          }
          setBusy(false)
        }}
      />
    </>
  )
}
