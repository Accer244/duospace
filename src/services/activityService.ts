import { getSupabase } from '@/lib/supabase'

export interface Activity {
  id: number
  actor_id: string
  kind: string
  created_at: string
}

export interface DashboardData {
  activities: Activity[]
  partnerSeenAt: string | null
}

export async function fetchDashboard(workspaceId: string, partnerId: string | null): Promise<DashboardData> {
  const db = getSupabase()
  const [activities, partner] = await Promise.all([
    db
      .from('activities')
      .select('id, actor_id, kind, created_at')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(8),
    partnerId ? db.from('profiles').select('last_seen_at').eq('id', partnerId).single() : null,
  ])
  if (activities.error) throw activities.error
  if (partner?.error) throw partner.error
  return { activities: activities.data as Activity[], partnerSeenAt: partner?.data.last_seen_at ?? null }
}

/** Menandai pengguna ini aktif. Kegagalan diabaikan karena hanya informasi tambahan. */
export async function touchSeen(): Promise<void> {
  await getSupabase().rpc('touch_seen')
}

export function watchActivities(workspaceId: string, onChange: () => void): () => void {
  const db = getSupabase()
  const channel = db
    .channel(`activities-${workspaceId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'activities', filter: `workspace_id=eq.${workspaceId}` },
      onChange,
    )
    .subscribe()
  return () => void db.removeChannel(channel)
}
