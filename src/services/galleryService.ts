import { getSupabase } from '@/lib/supabase'
import { newId } from '@/utils/id'
import type { Memory, MemoryInput } from '@/types/memories'

function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

/** Batas yang sama dengan database (400 foto). */
export const MAX_MEMORIES = 400

export async function listMemories(workspaceId: string): Promise<Memory[]> {
  return unwrap(
    await getSupabase()
      .from('memories')
      .select('id, taken_on, caption, thumb, created_by, created_at')
      .eq('workspace_id', workspaceId)
      .order('taken_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(MAX_MEMORIES),
  )
}

/** Gambar penuh diambil hanya saat foto dibuka. */
export async function fetchMemoryImage(id: string): Promise<string> {
  return unwrap<{ image: string }>(await getSupabase().from('memories').select('image').eq('id', id).single()).image
}

export async function addMemory(workspaceId: string, input: MemoryInput & { thumb: string; image: string }): Promise<void> {
  const { error } = await getSupabase()
    .from('memories')
    .insert({ ...input, id: newId(), workspace_id: workspaceId })
  if (error) throw error
}

export async function updateMemory(id: string, input: MemoryInput): Promise<void> {
  unwrap(await getSupabase().from('memories').update(input).eq('id', id).select('id').single())
}

/** Hapus banyak foto, per 100 agar alamat permintaan tidak terlalu panjang. */
export async function deleteMemories(ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await getSupabase().from('memories').delete().in('id', ids.slice(i, i + 100))
    if (error) throw error
  }
}

export async function deleteMemory(id: string): Promise<void> {
  unwrap(await getSupabase().from('memories').delete().eq('id', id).select('id').single())
}
