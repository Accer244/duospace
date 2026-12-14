import { Check, Heart, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Textarea } from '@/components/ui/Field'
import { IconButton } from '@/components/ui/IconButton'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { useLive } from '@/hooks/useLive'
import { useToast } from '@/hooks/useToast'
import { addFavorite, deleteFavorites, getFavoriteSettings, listFavorites, saveFavoriteSettings, updateFavorite } from '@/services/favoriteService'
import { DEFAULT_FAVORITE_TITLE, MAX_FAVORITES, type FavoriteRow, type FavoriteSettings } from '@/types/favorites'
import { authErrorMessage } from '@/utils/authErrors'
import { toPhotoPair } from '@/utils/image'

const MAX_PER_BATCH = 10

function SettingsForm({ initial, onSubmit }: { initial: FavoriteSettings | null; onSubmit: (s: FavoriteSettings) => Promise<void> }) {
  const [title, setTitle] = useState(initial?.title ?? DEFAULT_FAVORITE_TITLE)
  const [intro, setIntro] = useState(initial?.intro ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ title: title.trim(), intro: intro.trim() })
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }
  return (
    <form className="mt-5 space-y-4" onSubmit={submit}>
      <Input label="Judul" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Textarea label="Kalimat pembuka (opsional)" maxLength={500} value={intro} onChange={(e) => setIntro(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button type="submit" loading={busy} disabled={!title.trim()}>
        Simpan pengaturan
      </Button>
    </form>
  )
}

function UploadForm({
  remaining,
  onSubmit,
}: {
  remaining: number
  onSubmit: (files: File[], caption: string, step: (n: number) => void) => Promise<string[]>
}) {
  const [files, setFiles] = useState<File[]>([])
  const [caption, setCaption] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const limit = Math.min(MAX_PER_BATCH, remaining)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErrors([])
    setProgress(0)
    setErrors(await onSubmit(files, caption.trim(), setProgress))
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
      <Textarea
        label="Keterangan (opsional, sama untuk semua foto yang dipilih)"
        maxLength={200}
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
      />
      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 text-sm text-bad">
          {errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <Button type="submit" className="w-full" loading={progress !== null} disabled={files.length === 0}>
        {progress !== null ? `Memproses ${Math.min(progress + 1, files.length)} dari ${files.length}…` : 'Unggah'}
      </Button>
    </form>
  )
}

function CaptionForm({ photo, onSubmit }: { photo: FavoriteRow; onSubmit: (caption: string) => Promise<void> }) {
  const [caption, setCaption] = useState(photo.caption)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit(caption.trim())
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <img src={photo.thumb} alt="" className="mx-auto h-32 rounded-xl object-cover" />
      <Textarea label="Keterangan" maxLength={200} value={caption} onChange={(e) => setCaption(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={busy}>
        Simpan
      </Button>
    </form>
  )
}

/** Bagian "Favorit" di halaman Cerita: foto pilihan yang tampil di bawah cerita pada halaman depan. */
export function FavoriteManager({ workspaceId }: { workspaceId: string }) {
  const toast = useToast()
  const photosFetcher = useCallback(() => listFavorites(workspaceId), [workspaceId])
  const settingsFetcher = useCallback(() => getFavoriteSettings(workspaceId).then((s) => ({ s })), [workspaceId])
  const photos = useLive(photosFetcher, 'favorites')
  const settings = useLive(settingsFetcher, 'favorite_settings')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<FavoriteRow | null>(null)
  const [removing, setRemoving] = useState<FavoriteRow[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [settingsKey, setSettingsKey] = useState(0)

  const list = photos.data
  // Pilihan hanya berlaku untuk foto yang masih ada (daftar bisa berubah lewat realtime).
  const selected = (list ?? []).filter((p) => picked.has(p.id))
  const toggle = (id: string) =>
    setPicked((cur) => {
      const next = new Set(cur)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const remaining = Math.max(0, MAX_FAVORITES - (list?.length ?? 0))
  const error = photos.error ?? settings.error

  const upload = async (files: File[], caption: string, step: (n: number) => void): Promise<string[]> => {
    const failed: string[] = []
    let saved = 0
    for (const [n, file] of files.entries()) {
      step(n)
      try {
        const { image, thumb } = await toPhotoPair(file)
        await addFavorite(workspaceId, { caption, image, thumb })
        saved++
      } catch (e) {
        failed.push(`${file.name}: ${authErrorMessage(e)}`)
      }
    }
    if (saved > 0) {
      toast({ tone: 'success', title: saved === 1 ? 'Foto ditambahkan' : `${saved} foto ditambahkan` })
      await photos.reload()
    }
    if (failed.length === 0) setAdding(false)
    return failed
  }

  return (
    <>
      <div className="mt-12 border-t border-line pt-8">
        <h2 className="text-2xl">Favorit</h2>
        <p className="mt-1 text-ink-soft">
          Foto pilihan yang tampil di bagian bawah cerita pada halaman depan. Siapa pun yang membuka alamat situs bisa melihatnya, jadi pilih foto yang memang
          boleh dilihat orang lain.
        </p>
      </div>

      {error && !list && (
        <Card role="alert">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void photos.reload()}>
            Coba lagi
          </Button>
        </Card>
      )}

      {!list || !settings.data ? (
        !error && <Skeleton className="h-40" aria-busy="true" />
      ) : (
        <div className="mt-6 space-y-6">
          <Card>
            <h3 className="text-lg font-semibold">Judul bagian Favorit</h3>
            <SettingsForm
              key={settingsKey}
              initial={settings.data.s}
              onSubmit={async (s) => {
                await saveFavoriteSettings(workspaceId, s)
                toast({ tone: 'success', title: 'Pengaturan disimpan' })
                await settings.reload()
                setSettingsKey((k) => k + 1)
              }}
            />
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold">Foto favorit ({list.length})</h3>
            <Button onClick={() => setAdding(true)} disabled={remaining === 0}>
              <Plus className="size-4.5" aria-hidden="true" /> Tambah foto
            </Button>
          </div>

          {list.length === 0 ? (
            <EmptyState
              icon={Heart}
              title="Belum ada foto favorit"
              description="Tambahkan foto pertama. Selama belum ada foto, bagian Favorit tidak tampil di halaman depan."
            >
              <Button onClick={() => setAdding(true)}>
                <ImagePlus className="size-4.5" aria-hidden="true" /> Tambah foto
              </Button>
            </EmptyState>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Pilih foto">
                <Button variant="secondary" onClick={() => setPicked(new Set(selected.length === list.length ? [] : list.map((p) => p.id)))}>
                  {selected.length === list.length ? 'Kosongkan pilihan' : 'Pilih semua'}
                </Button>
                {selected.length > 0 && (
                  <>
                    <span className="text-sm text-ink-soft" aria-live="polite">
                      {selected.length} dipilih
                    </span>
                    <Button variant="danger" onClick={() => setRemoving(selected)}>
                      <Trash2 className="size-4.5" aria-hidden="true" /> Hapus {selected.length} foto
                    </Button>
                  </>
                )}
              </div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {list.map((p) => (
                  <li key={p.id}>
                    <Card className={`overflow-hidden p-0 ${picked.has(p.id) ? 'ring-2 ring-sky-deep' : ''}`}>
                      <div className="relative">
                        <img src={p.thumb} alt={p.caption || 'Foto favorit'} loading="lazy" className="aspect-square w-full object-cover" />
                        <label className="absolute top-1 left-1 grid size-11 cursor-pointer place-items-center">
                          <input
                            type="checkbox"
                            className="peer sr-only"
                            checked={picked.has(p.id)}
                            onChange={() => toggle(p.id)}
                            aria-label={`Pilih foto: ${p.caption || 'tanpa keterangan'}`}
                          />
                          <span className="grid size-6 place-items-center rounded-md border-2 border-white bg-black/35 text-transparent shadow peer-checked:border-sky-deep peer-checked:bg-sky-deep peer-checked:text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-deep">
                            <Check className="size-4" aria-hidden="true" />
                          </span>
                        </label>
                      </div>
                      <div className="flex items-center gap-1 p-2 pl-3">
                        <p className="min-w-0 flex-1 truncate text-sm text-ink-soft">{p.caption || 'Tanpa keterangan'}</p>
                        <IconButton label="Ubah keterangan" onClick={() => setEditing(p)}>
                          <Pencil className="size-5" aria-hidden="true" />
                        </IconButton>
                        <IconButton label="Hapus foto" onClick={() => setRemoving([p])}>
                          <Trash2 className="size-5" aria-hidden="true" />
                        </IconButton>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="Tambah foto favorit" description="Foto ini akan tampil publik di halaman depan.">
        {adding && <UploadForm remaining={remaining} onSubmit={upload} />}
      </Modal>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title="Ubah keterangan">
        {editing && (
          <CaptionForm
            photo={editing}
            onSubmit={async (caption) => {
              await updateFavorite(editing.id, caption)
              toast({ tone: 'success', title: 'Keterangan disimpan' })
              setEditing(null)
              await photos.reload()
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title={removing && removing.length > 1 ? `Hapus ${removing.length} foto?` : 'Hapus foto ini?'}
        description={
          removing && removing.length > 1
            ? 'Semua foto yang dipilih dihapus dari halaman depan dan tidak bisa dikembalikan.'
            : 'Foto dihapus dari halaman depan dan tidak bisa dikembalikan.'
        }
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return
          setBusy(true)
          try {
            await deleteFavorites(removing.map((r) => r.id))
            setPicked((cur) => new Set([...cur].filter((id) => !removing.some((r) => r.id === id))))
            setRemoving(null)
            await photos.reload()
          } catch (e) {
            toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(e) })
          }
          setBusy(false)
        }}
      />
    </>
  )
}
