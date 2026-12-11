import { getSupabase } from '@/lib/supabase'
import type { CalendarEvent, EventInput, Task, TaskHistory, TaskInput } from '@/types/planner'

function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

const TASK_COLUMNS = 'id, title, description, category, status, priority, assignee_id, due_date, created_by'
const EVENT_COLUMNS = 'id, title, description, category, starts_at, ends_at, reminder_minutes, is_private, created_by'

export async function listTasks(workspaceId: string): Promise<Task[]> {
  return unwrap(
    await getSupabase()
      .from('tasks')
      .select(TASK_COLUMNS)
      .eq('workspace_id', workspaceId)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false }),
  )
}

/** Tanpa id = tambah baru. select().single() membuat penolakan RLS terlihat sebagai error. */
export async function saveTask(workspaceId: string, input: Partial<TaskInput>, id?: string): Promise<void> {
  const table = getSupabase().from('tasks')
  const query = id ? table.update(input).eq('id', id) : table.insert({ ...input, workspace_id: workspaceId })
  unwrap(await query.select('id').single())
}

export async function deleteTask(id: string): Promise<void> {
  unwrap(await getSupabase().from('tasks').delete().eq('id', id).select('id').single())
}

export async function listTaskHistory(taskId: string): Promise<TaskHistory[]> {
  return unwrap(
    await getSupabase()
      .from('task_history')
      .select('id, actor_id, from_status, to_status, created_at')
      .eq('task_id', taskId)
      .order('id', { ascending: false }),
  )
}

/** Agenda yang bersinggungan dengan rentang [from, to). */
export async function listEvents(workspaceId: string, from: string, to: string): Promise<CalendarEvent[]> {
  return unwrap(
    await getSupabase()
      .from('events')
      .select(EVENT_COLUMNS)
      .eq('workspace_id', workspaceId)
      .lt('starts_at', to)
      .gte('ends_at', from)
      .order('starts_at'),
  )
}

export async function saveEvent(workspaceId: string, input: EventInput, id?: string): Promise<void> {
  const table = getSupabase().from('events')
  const query = id ? table.update(input).eq('id', id) : table.insert({ ...input, workspace_id: workspaceId })
  unwrap(await query.select('id').single())
}

export async function deleteEvent(id: string): Promise<void> {
  unwrap(await getSupabase().from('events').delete().eq('id', id).select('id').single())
}
