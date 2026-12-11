import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { fetchNote, NoteConflict, persistNote } from '@/services/libraryService'
import type { Note, NoteDraft } from '@/types/library'
import { newId } from '@/utils/id'
import { authErrorMessage } from '@/utils/authErrors'

type State = 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict'

const LABEL: Record<State, string> = {
  idle: 'Tersimpan otomatis saat kamu mengetik.',
  dirty: 'Belum tersimpan…',
  saving: 'Menyimpan…',
  saved: 'Tersimpan.',
  error: 'Gagal menyimpan.',
  conflict: 'Catatan ini diubah di tempat lain.',
}

const toDraft = (n: Note | null): NoteDraft => ({
  title: n?.title ?? '',
  content: n?.content ?? '',
  category: n?.category ?? '',
  is_private: n?.is_private ?? false,
})

interface NoteEditorProps {
  workspaceId: string
  note: Note | null
  userId: string
  onClose: () => void
}

export function NoteEditor({ workspaceId, note, userId, onClose }: NoteEditorProps) {
  const [draft, setDraft] = useState(() => toDraft(note))
  const [state, setState] = useState<State>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const [id] = useState(() => note?.id ?? newId())
  const latest = useRef(draft)
  const version = useRef<number | null>(note?.version ?? null)
  const saved = useRef(JSON.stringify(draft))
  const queue = useRef<Promise<boolean> | null>(null)
  const blocked = useRef(false)

  /** Hanya satu penyimpanan berjalan; ketikan selama menyimpan ikut disimpan sesudahnya. */
  const flush = useCallback((): Promise<boolean> => {
    if (blocked.current) return Promise.resolve(false)
    queue.current ??= (async () => {
      try {
        while (JSON.stringify(latest.current) !== saved.current) {
          const next = latest.current
          // Catatan kosong yang belum pernah disimpan tidak dibuat.
          if (version.current === null && !next.title.trim() && !next.content.trim()) break
          setState('saving')
          version.current = await persistNote(workspaceId, id, version.current, next)
          saved.current = JSON.stringify(next)
          setState('saved')
          setMessage(null)
        }
        return true
      } catch (e) {
        if (e instanceof NoteConflict) {
          blocked.current = true
          setState('conflict')
        } else {
          setState('error')
          setMessage(authErrorMessage(e))
        }
        return false
      } finally {
        queue.current = null
      }
    })()
    return queue.current
  }, [workspaceId, id])

  const change = (patch: Partial<NoteDraft>) => {
    latest.current = { ...latest.current, ...patch }
    setDraft(latest.current)
    if (!blocked.current) setState('dirty')
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void flush(), 900)
    return () => window.clearTimeout(timer)
  }, [draft, flush])

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (JSON.stringify(latest.current) !== saved.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      // Pindah halaman saat editor terbuka: simpan sisa ketikan.
      void flush()
    }
  }, [flush])

  const close = async () => {
    if (await flush()) onClose()
  }

  const loadTheirs = async () => {
    try {
      const fresh = await fetchNote(id)
      if (!fresh) {
        onClose()
        return
      }
      latest.current = toDraft(fresh)
      saved.current = JSON.stringify(latest.current)
      version.current = fresh.version
      blocked.current = false
      setDraft(latest.current)
      setState('idle')
    } catch (e) {
      setMessage(authErrorMessage(e))
    }
  }

  const keepMine = async () => {
    try {
      const fresh = await fetchNote(id)
      version.current = fresh?.version ?? null
      saved.current = ''
      blocked.current = false
      await flush()
    } catch (e) {
      setMessage(authErrorMessage(e))
    }
  }

  const canBePrivate = !note || note.created_by === userId

  return (
    <Modal open onClose={() => void close()} title={note ? 'Ubah catatan' : 'Catatan baru'}>
      <div className="space-y-4">
        <Input label="Judul" maxLength={120} value={draft.title} onChange={(e) => change({ title: e.target.value })} />
        <Textarea label="Isi" rows={10} maxLength={20000} value={draft.content} onChange={(e) => change({ content: e.target.value })} />
        <Input label="Kategori" maxLength={40} value={draft.category} onChange={(e) => change({ category: e.target.value })} />
        {canBePrivate && (
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5" checked={draft.is_private} onChange={(e) => change({ is_private: e.target.checked })} />
            Pribadi (hanya kamu yang bisa membaca)
          </label>
        )}
        <p role="status" className={state === 'error' || state === 'conflict' ? 'text-sm text-bad' : 'text-sm text-ink-soft'}>
          {LABEL[state]} {message}
        </p>
        {state === 'conflict' ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void loadTheirs()}>Muat versi terbaru</Button>
            <Button onClick={() => void keepMine()}>Pakai tulisanku</Button>
          </div>
        ) : (
          <Button className="w-full" onClick={() => void close()}>Selesai</Button>
        )}
        {(state === 'error' || state === 'conflict') && (
          <Button variant="quiet" onClick={() => { blocked.current = true; onClose() }}>
            Tutup tanpa menyimpan
          </Button>
        )}
      </div>
    </Modal>
  )
}
