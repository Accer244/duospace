import { Lock, NotebookPen, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { NoteEditor } from '@/components/notes/NoteEditor'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Field'
import { IconButton } from '@/components/ui/IconButton'
import { Input } from '@/components/ui/Input'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useToast } from '@/hooks/useToast'
import { deleteNote, listNotes, setPinned } from '@/services/libraryService'
import type { Membership } from '@/types/auth'
import type { Note } from '@/types/library'
import { authErrorMessage } from '@/utils/authErrors'
import { formatRelative } from '@/utils/datetime'

export function NotebookPage() {
  const { membership } = useAuth()
  return membership ? <Notebook membership={membership} /> : null
}

function Notebook({ membership }: { membership: Membership }) {
  const { workspaceId, me } = membership
  const fetcher = useCallback(() => listNotes(workspaceId), [workspaceId])
  const { data, error, reload } = useLive(fetcher, 'notes')
  const toast = useToast()
  const [editing, setEditing] = useState<Note | 'new' | null>(null)
  const [removing, setRemoving] = useState<Note | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [scope, setScope] = useState('all')
  const now = new Date()

  const run = async (action: () => Promise<void>, success: string) => {
    try {
      await action()
      toast({ tone: 'success', title: success })
      await reload()
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal', description: authErrorMessage(e) })
    }
  }

  const term = search.trim().toLowerCase()
  const shown = (data ?? []).filter(
    (n) =>
      (scope === 'all' || (scope === 'private') === n.is_private) &&
      (!term || `${n.title} ${n.content} ${n.category}`.toLowerCase().includes(term)),
  )

  return (
    <>
      <PageHeader
        title="Catatan"
        description="Catatan bersama dan catatan pribadi."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4.5" aria-hidden="true" /> Tulis catatan
          </Button>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Input label="Cari" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select label="Tampilkan" value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">Semua</option>
          <option value="shared">Bersama</option>
          <option value="private">Pribadi</option>
        </Select>
      </div>

      {error && (
        <Card role="alert" className="mb-4">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void reload()}>Coba lagi</Button>
        </Card>
      )}

      {!data ? (
        !error && <Skeleton className="h-28" />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={data.length ? 'Tidak ada yang cocok' : 'Belum ada catatan'}
          description={data.length ? 'Ubah pencarian atau filter.' : 'Tulis catatan pertama kalian.'}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((n) => (
            <li key={n.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-3">
              <button type="button" className="flex-1 rounded-xl p-2 text-left hover:bg-surface-2" onClick={() => setEditing(n)}>
                <span className="flex items-center gap-1.5 font-semibold break-all">
                  {n.is_private && <Lock className="size-4 shrink-0" aria-label="Pribadi" />}
                  {n.title || 'Tanpa judul'}
                </span>
                <span className="mt-1 line-clamp-3 block text-sm break-all whitespace-pre-wrap text-ink-soft">{n.content}</span>
              </button>
              <div className="flex items-center gap-1 pl-2">
                <p className="min-w-0 flex-1 truncate text-sm text-ink-soft">
                  {[n.category, formatRelative(n.updated_at, now)].filter(Boolean).join(' · ')}
                </p>
                <IconButton
                  label={n.pinned ? `Lepas sematan ${n.title}` : `Sematkan ${n.title}`}
                  onClick={() => void run(() => setPinned(n.id, !n.pinned), n.pinned ? 'Sematan dilepas' : 'Catatan disematkan')}
                >
                  {n.pinned ? <PinOff className="size-4.5 text-sky-deep" aria-hidden="true" /> : <Pin className="size-4.5" aria-hidden="true" />}
                </IconButton>
                <IconButton label={`Hapus ${n.title}`} onClick={() => setRemoving(n)}>
                  <Trash2 className="size-4.5" aria-hidden="true" />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <NoteEditor
          key={editing === 'new' ? 'new' : editing.id}
          workspaceId={workspaceId}
          userId={me.id}
          note={editing === 'new' ? null : editing}
          onClose={() => {
            setEditing(null)
            void reload()
          }}
        />
      )}

      <ConfirmDialog
        open={removing !== null}
        title="Hapus catatan ini?"
        description={`"${removing?.title || 'Tanpa judul'}" akan dihapus permanen.`}
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          setBusy(true)
          await run(() => deleteNote(removing!.id), 'Catatan dihapus')
          setBusy(false)
          setRemoving(null)
        }}
      />
    </>
  )
}
