import { getSupabase } from '@/lib/supabase'
import type { ActivityOption } from '@/types/spinner'

export async function listActivities(workspaceId: string): Promise<ActivityOption[]> {
  const { data, error } = await getSupabase()
    .from('activity_options')
    .select('id, title, enabled, created_by, created_at')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data as ActivityOption[]
}

export async function addActivity(workspaceId: string, title: string): Promise<void> {
  const { error } = await getSupabase().from('activity_options').insert({ workspace_id: workspaceId, title: title.trim() })
  if (error) throw error
}

export async function setActivityEnabled(id: string, enabled: boolean): Promise<void> {
  const { error } = await getSupabase().from('activity_options').update({ enabled }).eq('id', id)
  if (error) throw error
}

export async function deleteActivity(id: string): Promise<void> {
  const { error } = await getSupabase().from('activity_options').delete().eq('id', id)
  if (error) throw error
}
