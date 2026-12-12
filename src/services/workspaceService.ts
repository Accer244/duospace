import { getSupabase } from '@/lib/supabase'
import type { Membership, Profile } from '@/types/auth'

/** null berarti akun belum menjadi anggota ruang mana pun. */
export async function fetchMembership(userId: string): Promise<Membership | null> {
  const db = getSupabase()
  const members = await db.from('workspace_members').select('workspace_id, user_id')
  if (members.error) throw members.error
  const mine = members.data.find((m) => m.user_id === userId)
  if (!mine) return null

  const [workspace, profiles] = await Promise.all([
    db.from('workspaces').select('name').eq('id', mine.workspace_id).single(),
    db.from('profiles').select('id, display_name, avatar').in('id', members.data.map((m) => m.user_id)),
  ])
  if (workspace.error) throw workspace.error
  if (profiles.error) throw profiles.error

  const list = profiles.data as Profile[]
  const me = list.find((p) => p.id === userId)
  if (!me) throw new Error('Profil tidak ditemukan.')
  return {
    workspaceId: mine.workspace_id,
    workspaceName: workspace.data.name,
    me,
    partner: list.find((p) => p.id !== userId) ?? null,
  }
}

async function rpc<T>(fn: string, args?: Record<string, string>): Promise<T> {
  const { data, error } = await getSupabase().rpc(fn, args)
  if (error) throw error
  return data as T
}

export const workspaceExists = () => rpc<boolean>('workspace_exists')
export const createWorkspace = (name: string) => rpc<string>('create_workspace', { p_name: name })
export const createInvite = () => rpc<string>('create_invite')
export const joinWorkspace = (code: string) => rpc<string>('join_workspace', { p_code: code })

export async function updateProfile(userId: string, changes: Partial<Pick<Profile, 'display_name' | 'avatar'>>) {
  const { error } = await getSupabase()
    .from('profiles')
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('id')
    .single()
  if (error) throw error
}

// Ganti email: Supabase mengirim tautan konfirmasi; email baru berlaku setelah dikonfirmasi.
const settingsUrl = () => `${window.location.origin}${import.meta.env.BASE_URL}settings`

export async function requestEmailChange(email: string): Promise<void> {
  const { error } = await getSupabase().auth.updateUser({ email }, { emailRedirectTo: settingsUrl() })
  if (error) throw error
}

export async function resendEmailChange(email: string): Promise<void> {
  const { error } = await getSupabase().auth.resend({ type: 'email_change', email, options: { emailRedirectTo: settingsUrl() } })
  if (error) throw error
}
