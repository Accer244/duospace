import { CircleCheckBig, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { TaskForm } from '@/components/tasks/TaskForm'
import { TaskHistoryList } from '@/components/tasks/TaskHistoryList'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Field'
import { IconButton } from '@/components/ui/IconButton'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/useToast'
import { deleteTask, listTasks, saveTask } from '@/services/plannerService'
import type { Membership } from '@/types/auth'
import { PRIORITY_LABEL, STATUS_LABEL, type Task, type TaskInput } from '@/types/planner'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'
import { dateKey, formatDateKey } from '@/utils/jakarta'

export function TasksPage() {
  const { membership } = useAuth()
  return membership ? <Tasks membership={membership} /> : null
}

function Tasks({ membership }: { membership: Membership }) {
  const { workspaceId, me, partner } = membership
  const members = partner ? [me, partner] : [me]
  const fetcher = useCallback(() => listTasks(workspaceId), [workspaceId])
  const { data, error, reload } = useLive(fetcher, 'tasks')
  const toast = useToast()
  const today = dateKey(useNow())
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<Task | null>(null)
  const [removing, setRemoving] = useState<Task | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('active')
  const [who, setWho] = useState('all')
  const [priority, setPriority] = useState('all')

  const creating = params.has('new')
  const openNew = () => setParams({ new: '1' })
  const close = () => {
    setEditing(null)
    if (creating) setParams({}, { replace: true })
  }

  /** Menjalankan aksi, memberi tahu hasilnya, lalu memuat ulang daftar. */
  const run = async (action: () => Promise<void>, success?: string) => {
    try {
      await action()
      if (success) toast({ tone: 'success', title: success })
      await reload()
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal menyimpan', description: authErrorMessage(e) })
    }
  }

  const submit = async (input: TaskInput) => {
    // Error ditampilkan di dalam formulir (toast tertutup modal).
    await saveTask(workspaceId, input, editing?.id, editing)
    toast({ tone: 'success', title: editing ? 'Tugas diperbarui' : 'Tugas ditambahkan' })
    close()
    await reload()
  }

  const term = search.trim().toLowerCase()
  const shown = (data ?? []).filter(
    (t) =>
      (status === 'all' || (status === 'active' ? t.status !== 'done' : t.status === status)) &&
      (who === 'all' || (who === 'none' ? !t.assignee_id : t.assignee_id === who)) &&
      (priority === 'all' || t.priority === priority) &&
      (!term || `${t.title} ${t.description} ${t.category}`.toLowerCase().includes(term)),
  )

  return (
    <>
      <PageHeader
        title="Tugas"
        description="Bagi pekerjaan, atur prioritas, dan pantau yang sudah selesai"
        actions={
          <Button onClick={openNew}>
            <Plus className="size-4.5" aria-hidden="true" /> Tambah tugas
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Input label="Cari" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="active">Belum selesai</option>
          <option value="all">Semua</option>
          {Object.entries(STATUS_LABEL).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
        <Select label="Penanggung jawab" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="all">Semua</option>
          <option value="none">Belum ditentukan</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.display_name}</option>
          ))}
        </Select>
        <Select label="Prioritas" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="all">Semua</option>
          {Object.entries(PRIORITY_LABEL).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
      </div>

      {error && (
        <Card role="alert" className="mb-4">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void reload()}>Coba lagi</Button>
        </Card>
      )}

      {!data ? (
        !error && (
          <div className="space-y-3" aria-busy="true" aria-label="Memuat tugas">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        )
      ) : shown.length === 0 ? (
        <EmptyState
          icon={CircleCheckBig}
          title={data.length ? 'Tidak ada yang cocok' : 'Belum ada tugas'}
          description={data.length ? 'Ubah pencarian atau filter.' : 'Tambahkan tugas pertama kalian.'}
        />
      ) : (
        <ul className="space-y-3">
          {shown.map((t) => {
            const done = t.status === 'done'
            const late = !done && t.due_date !== null && t.due_date < today
            return (
              <li key={t.id} className="flex items-start gap-2 rounded-2xl border border-line bg-surface p-3">
                <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={done}
                    aria-label={`Tandai selesai: ${t.title}`}
                    onChange={() => void run(() => saveTask(workspaceId, { status: done ? 'todo' : 'done' }, t.id), done ? 'Tugas dibuka lagi' : 'Tugas selesai')}
                  />
                </label>
                <div className="min-w-0 flex-1 py-2">
                  <p className={cn('font-medium break-words', done && 'text-ink-soft line-through')}>{t.title}</p>
                  <p className="mt-0.5 text-sm break-words text-ink-soft">
                    {[
                      STATUS_LABEL[t.status],
                      `Prioritas ${PRIORITY_LABEL[t.priority].toLowerCase()}`,
                      members.find((m) => m.id === t.assignee_id)?.display_name,
                      t.category,
                    ].filter(Boolean).join(' · ')}
                  </p>
                  {t.due_date && (
                    <p className={cn('text-sm', late ? 'font-medium text-bad' : 'text-ink-soft')}>
                      {late ? 'Terlambat: ' : 'Tenggat: '}
                      {formatDateKey(t.due_date, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  )}
                </div>
                <IconButton label={`Ubah ${t.title}`} onClick={() => setEditing(t)}>
                  <Pencil className="size-4.5" aria-hidden="true" />
                </IconButton>
                <IconButton label={`Hapus ${t.title}`} onClick={() => setRemoving(t)}>
                  <Trash2 className="size-4.5" aria-hidden="true" />
                </IconButton>
              </li>
            )
          })}
        </ul>
      )}

      <Modal open={creating || editing !== null} onClose={close} title={editing ? 'Ubah tugas' : 'Tugas baru'}>
        {(creating || editing) && (
          <>
            <TaskForm key={editing?.id ?? 'new'} task={editing} members={members} onSubmit={submit} />
            {editing && <TaskHistoryList taskId={editing.id} members={members} />}
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Hapus tugas ini?"
        description={`"${removing?.title ?? ''}" beserta riwayatnya akan dihapus permanen.`}
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          setBusy(true)
          await run(() => deleteTask(removing!.id))
          setBusy(false)
          setRemoving(null)
        }}
      />
    </>
  )
}
