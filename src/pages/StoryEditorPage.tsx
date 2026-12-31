import { VisibilityCard } from '@/components/story/VisibilityCard'
import { BookHeart, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { AccessManager } from '@/components/story/AccessManager'
import { PublicChatManager } from '@/components/story/PublicChatManager'
import { TermsManager } from '@/components/story/TermsManager'
import { FavoriteManager } from '@/components/story/FavoriteManager'
import { LovePhotoManager } from '@/components/story/LovePhotoManager'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DateField } from '@/components/ui/DateField'
import { EmptyState } from '@/components/ui/EmptyState'
import { Textarea } from '@/components/ui/Field'
import { IconButton } from '@/components/ui/IconButton'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { deleteChapter, fetchStory, saveChapter, saveStorySettings } from '@/services/storyService'
import type { ChapterInput, StoryChapter, StoryData, StorySettings } from '@/types/memories'
import { authErrorMessage } from '@/utils/authErrors'
import { toPhoto } from '@/utils/image'
import { formatDateKey } from '@/utils/jakarta'

const MAX_CHAPTERS = 60

function useStoryData() {
  const [data, setData] = useState<StoryData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      setData(await fetchStory())
      setError(null)
    } catch (e) {
      setError(authErrorMessage(e))
    }
  }, [])
  useEffect(() => {
    void reload()
    const again = () => void reload()
    window.addEventListener('duospace-reload', again)
    return () => window.removeEventListener('duospace-reload', again)
  }, [reload])
  return { data, error, reload }
}

function SettingsForm({ initial, onSubmit }: { initial: StorySettings | null; onSubmit: (s: StorySettings, opened: StorySettings | null) => Promise<void> }) {
  const [opened] = useState(initial)
  const [title, setTitle] = useState(initial?.title ?? 'Cerita Kami')
  const [intro, setIntro] = useState(initial?.intro ?? '')
  const [since, setSince] = useState(initial?.since ?? '')
  const [closing, setClosing] = useState(initial?.closing ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ title: title.trim(), intro: intro.trim(), since: since || null, closing: closing.trim() }, opened)
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <form className="mt-5 space-y-4" onSubmit={submit}>
      <Input label="Judul" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Textarea label="Kalimat pembuka (opsional)" maxLength={500} value={intro} onChange={(e) => setIntro(e.target.value)} />
      <DateField label="Tanggal pertama bertemu (opsional)" value={since} onChange={setSince} />
      <Textarea label="Kalimat penutup (opsional)" maxLength={500} value={closing} onChange={(e) => setClosing(e.target.value)} />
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

function ChapterForm({ chapter, onSubmit }: { chapter: StoryChapter | null; onSubmit: (input: ChapterInput) => Promise<void> }) {
  const [date, setDate] = useState(chapter?.date ?? '')
  const [title, setTitle] = useState(chapter?.title ?? '')
  const [body, setBody] = useState(chapter?.text ?? '')
  const [image, setImage] = useState(chapter?.image ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setImage(await toPhoto(file, 1200, 380_000))
      setError(null)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ chapter_date: date, title: title.trim(), body: body.trim(), image })
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <DateField label="Tanggal kejadian" value={date} onChange={setDate} required />
      <Input label="Judul bab" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Textarea label="Ceritanya" rows={5} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
      <Input label="Foto (opsional, paling pas landscape 3:2)" type="file" accept="image/*" className="py-2" onChange={pick} />
      {image && (
        <div className="flex items-center gap-3">
          <img src={image} alt="Pratinjau foto" className="h-20 w-30 rounded-xl object-cover" />
          <Button variant="quiet" onClick={() => setImage(null)}>
            Hapus foto
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={busy} disabled={!date || !title.trim()}>
        Simpan bab
      </Button>
    </form>
  )
}

export function StoryEditorPage() {
  const { membership } = useAuth()
  return membership ? <StoryEditor workspaceId={membership.workspaceId} /> : null
}

function StoryEditor({ workspaceId }: { workspaceId: string }) {
  const { data, error, reload } = useStoryData()
  const toast = useToast()
  const [editing, setEditing] = useState<StoryChapter | 'new' | null>(null)
  const [removing, setRemoving] = useState<StoryChapter | null>(null)
  const [busy, setBusy] = useState(false)
  // Foto besar tidak dimuat ulang ke formulir pengaturan; kunci ini mengatur ulang formulir setelah simpan.
  const [settingsKey, setSettingsKey] = useState(0)

  const previewHref = `${import.meta.env.BASE_URL}?pratinjau`

  return (
    <>
      <PageHeader
        title="Cerita"
        description="Perjalanan kalian yang tampil di halaman depan sebelum login. Siapa pun yang membuka alamat situs bisa membacanya."
        actions={
          <a
            href={previewHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm font-medium transition-colors hover:bg-surface-2"
          >
            <ExternalLink className="size-4" aria-hidden="true" /> Lihat tampilan tamu
          </a>
        }
      />

      {error && !data && (
        <Card role="alert">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void reload()}>
            Coba lagi
          </Button>
        </Card>
      )}

      {!data
        ? !error && <Skeleton className="h-40" aria-busy="true" />
        : (
          <div className="space-y-6">
            <VisibilityCard />
            <Card>
              <h2>Pengaturan cerita</h2>
              <SettingsForm
                key={settingsKey}
                initial={data.settings}
                onSubmit={async (s, opened) => {
                  await saveStorySettings(workspaceId, s, opened)
                  toast({ tone: 'success', title: 'Pengaturan cerita disimpan' })
                  await reload()
                  setSettingsKey((k) => k + 1)
                }}
              />
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2>Bab cerita ({data.chapters.length})</h2>
              <Button onClick={() => setEditing('new')} disabled={data.chapters.length >= MAX_CHAPTERS}>
                <Plus className="size-4.5" aria-hidden="true" /> Tambah bab
              </Button>
            </div>

            {data.chapters.length === 0 ? (
              <EmptyState
                icon={BookHeart}
                title="Belum ada bab"
                description="Tambahkan bab pertama: kapan dan di mana kalian bertemu. Selama belum ada bab di sini, halaman depan memakai isi bawaan dari berkas src/data/story.ts."
              />
            ) : (
              <ul className="space-y-3">
                {data.chapters.map((c) => (
                  <li key={c.id}>
                    <Card className="flex gap-4 p-4 sm:p-5">
                      {c.image && <img src={c.image} alt="" className="h-20 w-30 shrink-0 rounded-xl object-cover" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink-soft">{formatDateKey(c.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                        <h3 className="truncate font-medium">{c.title}</h3>
                        {c.text && <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-ink-soft">{c.text}</p>}
                      </div>
                      <div className="flex shrink-0 flex-col sm:flex-row">
                        <IconButton label={`Ubah bab ${c.title}`} onClick={() => setEditing(c)}>
                          <Pencil className="size-5" aria-hidden="true" />
                        </IconButton>
                        <IconButton label={`Hapus bab ${c.title}`} onClick={() => setRemoving(c)}>
                          <Trash2 className="size-5" aria-hidden="true" />
                        </IconButton>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

      <FavoriteManager workspaceId={workspaceId} />
      <LovePhotoManager workspaceId={workspaceId} />
      <LovePhotoManager workspaceId={workspaceId} judul="Foto MOBIL PROMOSI (Galatama)" rpc="promo_photo_pick" maks={4} sql="061_foto_mobil_promosi.sql"
        ket="Mobil melintas di jalan depan Galatama dan berganti foto tiap putaran." />

      <AccessManager />
      <PublicChatManager />
      <TermsManager />

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Tambah bab' : 'Ubah bab'} variant="sheet">
        {editing && (
          <ChapterForm
            chapter={editing === 'new' ? null : editing}
            onSubmit={async (input) => {
              await saveChapter(workspaceId, editing === 'new' ? null : editing.id, input, editing === 'new' ? null : { chapter_date: editing.date, title: editing.title, body: editing.text, image: editing.image })
              toast({ tone: 'success', title: 'Bab disimpan' })
              setEditing(null)
              await reload()
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Hapus bab ini?"
        description="Bab dihapus dari cerita dan tidak bisa dikembalikan"
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return
          setBusy(true)
          try {
            await deleteChapter(removing.id)
            setRemoving(null)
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

