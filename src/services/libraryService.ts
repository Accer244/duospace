import { assertUnchanged, insertOnce } from '@/services/safeSave'
import { getSupabase } from '@/lib/supabase'
import type { Note, NoteDraft, Wish, WishInput } from '@/types/library'

function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

const NOTE_COLUMNS = 'id, title, content, category, is_private, pinned, version, created_by, updated_at'
const WISH_COLUMNS = 'id, name, description, category, priority, target_price, image, achieved_at, created_by, created_at'

export async function listNotes(workspaceId: string): Promise<Note[]> {
  return unwrap(
    await getSupabase()
      .from('notes')
      .select(NOTE_COLUMNS)
      .eq('workspace_id', workspaceId)
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false }),
  )
}

export class NoteConflict extends Error {}

/**
 * Simpan catatan. version null = belum pernah tersimpan.
 * id dibuat di klien sehingga percobaan ulang tidak menghasilkan catatan ganda.
 */
export async function persistNote(workspaceId: string, id: string, version: number | null, draft: NoteDraft): Promise<number> {
  const table = getSupabase().from('notes')
  if (version === null) {
    const { error } = await table.insert({ ...draft, id, workspace_id: workspaceId })
    if (!error) return 1
    // 23505: sudah tersimpan sebelumnya tetapi jawabannya hilang.
    if (error.code !== '23505') throw error
    return persistNote(workspaceId, id, 1, draft)
  }
  const rows = unwrap<{ version: number }[]>(await table.update(draft).eq('id', id).eq('version', version).select('version'))
  if (rows.length === 0) throw new NoteConflict('Catatan sudah diubah atau dihapus di tempat lain.')
  return rows[0].version
}

export async function fetchNote(id: string): Promise<Note | null> {
  return unwrap(await getSupabase().from('notes').select(NOTE_COLUMNS).eq('id', id).maybeSingle())
}

export async function setPinned(id: string, pinned: boolean): Promise<void> {
  unwrap(await getSupabase().from('notes').update({ pinned }).eq('id', id).select('id').single())
}

export async function deleteNote(id: string): Promise<void> {
  unwrap(await getSupabase().from('notes').delete().eq('id', id).select('id').single())
}

export async function listWishes(workspaceId: string): Promise<Wish[]> {
  return unwrap(
    await getSupabase().from('wishes').select(WISH_COLUMNS).eq('workspace_id', workspaceId).order('created_at', { ascending: false }),
  )
}

export async function saveWish(workspaceId: string, input: Partial<WishInput>, id?: string, original?: object | null): Promise<void> {
  const table = getSupabase().from('wishes')
  if (!id) return insertOnce('wishes', { ...input, workspace_id: workspaceId })
  await assertUnchanged('wishes', 'id', id, original, input)
  const query = table.update(input).eq('id', id)
  unwrap(await query.select('id').single())
}

export async function deleteWish(id: string): Promise<void> {
  unwrap(await getSupabase().from('wishes').delete().eq('id', id).select('id').single())
}
