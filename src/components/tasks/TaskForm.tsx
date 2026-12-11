import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Select, Textarea } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { PRIORITY_LABEL, STATUS_LABEL, type Priority, type Task, type TaskInput, type TaskStatus } from '@/types/planner'
import type { Profile } from '@/types/auth'
import { authErrorMessage } from '@/utils/authErrors'

interface TaskFormProps {
  task: Task | null
  members: Profile[]
  onSubmit: (input: TaskInput) => Promise<void>
}

export function TaskForm({ task, members, onSubmit }: TaskFormProps) {
  const [form, setForm] = useState<TaskInput>({
    title: task?.title ?? '',
    description: task?.description ?? '',
    category: task?.category ?? '',
    status: task?.status ?? 'todo',
    priority: task?.priority ?? 'medium',
    assignee_id: task?.assignee_id ?? null,
    due_date: task?.due_date ?? null,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => setForm((f) => ({ ...f, [key]: value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ ...form, title: form.title.trim(), category: form.category.trim() })
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Input label="Judul" required maxLength={120} value={form.title} onChange={(e) => set('title', e.target.value)} />
      <Textarea label="Deskripsi" maxLength={2000} value={form.description} onChange={(e) => set('description', e.target.value)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Status" value={form.status} onChange={(e) => set('status', e.target.value as TaskStatus)}>
          {Object.entries(STATUS_LABEL).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
        <Select label="Prioritas" value={form.priority} onChange={(e) => set('priority', e.target.value as Priority)}>
          {Object.entries(PRIORITY_LABEL).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
        <Select label="Penanggung jawab" value={form.assignee_id ?? ''} onChange={(e) => set('assignee_id', e.target.value || null)}>
          <option value="">Belum ditentukan</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.display_name}</option>
          ))}
        </Select>
        <Input label="Tenggat" type="date" value={form.due_date ?? ''} onChange={(e) => set('due_date', e.target.value || null)} />
      </div>
      <Input label="Kategori" maxLength={40} value={form.category} onChange={(e) => set('category', e.target.value)} />
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <Button type="submit" className="w-full" loading={busy} disabled={!form.title.trim()}>
        Simpan
      </Button>
    </form>
  )
}
