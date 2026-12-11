export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type Priority = 'low' | 'medium' | 'high'

export interface TaskInput {
  title: string
  description: string
  category: string
  status: TaskStatus
  priority: Priority
  assignee_id: string | null
  due_date: string | null
}

export interface Task extends TaskInput {
  id: string
  created_by: string | null
}

export interface TaskHistory {
  id: number
  actor_id: string | null
  from_status: TaskStatus | null
  to_status: TaskStatus
  created_at: string
}

export interface EventInput {
  title: string
  description: string
  category: string
  starts_at: string
  ends_at: string
  reminder_minutes: number | null
  is_private: boolean
}

export interface CalendarEvent extends EventInput {
  id: string
  created_by: string
}

export const STATUS_LABEL: Record<TaskStatus, string> = { todo: 'Belum mulai', in_progress: 'Dikerjakan', done: 'Selesai' }
export const PRIORITY_LABEL: Record<Priority, string> = { low: 'Rendah', medium: 'Sedang', high: 'Tinggi' }
