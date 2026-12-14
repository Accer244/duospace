import { Check, Download, ImagePlus, Images, Plus, Trash2 } from 'lucide-react'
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
import { addMemory, deleteMemories, deleteMemory, fetchMemoryImage, listMemories, MAX_MEMORIES, updateMemory } from '@/services/galleryService'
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

  // null = mode biasa; Set = mode pilih.
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [downloading, setDownloading] = useState<number | null>(null)
  const [removingMany, setRemovingMany] = useState(false)
  // Foto yang sudah dihapus pasangan tidak ikut dihitung.
  const chosen = useMemo(() => items.filter((m) => picked?.has(m.id)), [items, picked])
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const downloadChosen = async () => {
    let failed = 0
    for (const [n, m] of chosen.entries()) {
      setDownloading(n)
      try {
        const link = document.createElement('a')
        link.href = await fetchMemoryImage(m.id)
        link.download = `duospace-${m.taken_on}-${m.id.slice(0, 8)}.jpg`
        link.click()
        // Jeda agar browser tidak membuang unduhan yang berdekatan.
        await new Promise((resolve) => setTimeout(resolve, 400))
      } catch {
        failed++
      }
    }
    setDownloading(null)
    if (failed > 0) toast({ tone: 'error', title: `${failed} foto gagal diunduh`, description: 'Coba lagi.' })
  }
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
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-2 text-ink-soft" aria-live="polite">
                {picked ? `${chosen.length} dipilih` : `${data.length} foto`}
              </p>
              {picked ? (
                <>
                  <Button variant="secondary" disabled={downloading !== null} onClick={() => setPicked(new Set(chosen.length === items.length ? [] : items.map((m) => m.id)))}>
                    {chosen.length === items.length ? 'Kosongkan' : 'Pilih semua'}
                  </Button>
                  <Button disabled={chosen.length === 0} loading={downloading !== null} onClick={() => void downloadChosen()}>
                    <Download className="size-4.5" aria-hidden="true" />
                    {downloading === null ? 'Unduh' : `${downloading + 1} dari ${chosen.length}`}
                  </Button>
                  <Button variant="danger" disabled={chosen.length === 0 || downloading !== null} onClick={() => setRemovingMany(true)}>
                    <Trash2 className="size-4.5" aria-hidden="true" /> Hapus
                  </Button>
                  <Button variant="quiet" disabled={downloading !== null} onClick={() => setPicked(null)}>
                    Selesai
                  </Button>
                </>
              ) : (
                <Button variant="secondary" onClick={() => setPicked(new Set())}>
                  <Check className="size-4.5" aria-hidden="true" /> Pilih
                </Button>
              )}
            </div>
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
                        onClick={() => (picked ? toggle(m.id) : setOpen(i))}
                        aria-pressed={picked ? picked.has(m.id) : undefined}
                        className="group relative block aspect-square w-full overflow-hidden rounded-2xl bg-surface-2"
                        aria-label={`${picked ? 'Pilih' : 'Buka'} foto ${formatDateKey(m.taken_on, { day: 'numeric', month: 'long', year: 'numeric' })}${m.caption ? `: ${m.caption}` : ''}`}
                      >
                        <img src={m.thumb} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
                        {picked && (
                          <span
                            aria-hidden="true"
                            className={`absolute top-2 right-2 z-10 grid size-7 place-items-center rounded-full border-2 border-white ${picked.has(m.id) ? 'bg-sky-deep text-on-accent' : 'bg-black/40'}`}
                          >
                            {picked.has(m.id) && <Check className="size-4" />}
                          </span>
                        )}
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
        open={removingMany}
        title={`Hapus ${chosen.length} foto?`}
        description="Foto dihapus dari galeri untuk kalian berdua dan tidak bisa dikembalikan."
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemovingMany(false)}
        onConfirm={async () => {
          setBusy(true)
          try {
            await deleteMemories(chosen.map((m) => m.id))
            setPicked(null)
          } catch (e) {
            toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(e) })
          }
          await reload()
          setRemovingMany(false)
          setBusy(false)
        }}
      />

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
