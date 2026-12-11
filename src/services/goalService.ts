import { getSupabase } from '@/lib/supabase'
import type { Goal, GoalInput, GoalLog } from '@/types/goals'

function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

const GOAL_COLUMNS = 'id, title, description, cadence, target_amount, deadline, is_private, achieved_at, created_by, created_at'

export async function listGoals(workspaceId: string): Promise<Goal[]> {
  return unwrap(await getSupabase().from('goals').select(GOAL_COLUMNS).eq('workspace_id', workspaceId).order('created_at', { ascending: false }))
}

export async function listLogs(workspaceId: string): Promise<GoalLog[]> {
  return unwrap(
    await getSupabase()
      .from('goal_logs')
      .select('id, goal_id, logged_on, amount, created_by')
      .eq('workspace_id', workspaceId)
      .order('logged_on', { ascending: false })
      .limit(2000),
  )
}

/** Cadence tidak bisa diubah setelah dibuat; hanya dikirim saat membuat. */
export async function saveGoal(workspaceId: string, input: Partial<Omit<GoalInput, 'cadence'> & { cadence: GoalInput['cadence']; achieved_at: string | null }>, id?: string): Promise<void> {
  const table = getSupabase().from('goals')
  const query = id ? table.update(input).eq('id', id) : table.insert({ ...input, workspace_id: workspaceId })
  unwrap(await query.select('id').single())
}

export async function deleteGoal(id: string): Promise<void> {
  unwrap(await getSupabase().from('goals').delete().eq('id', id).select('id').single())
}

export async function addLog(workspaceId: string, goalId: string, loggedOn: string, amount: number | null): Promise<void> {
  const { error } = await getSupabase().from('goal_logs').insert({ workspace_id: workspaceId, goal_id: goalId, logged_on: loggedOn, amount })
  // 23505: centang hari itu sudah ada (misalnya diklik dua kali); hasilnya tetap benar.
  if (error && error.code !== '23505') throw error
}

export async function deleteLogs(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const { error } = await getSupabase().from('goal_logs').delete().in('id', ids)
  if (error) throw error
}
