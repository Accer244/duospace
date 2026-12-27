import { assertUnchanged, insertOnce } from '@/services/safeSave'
import { getSupabase } from '@/lib/supabase'
import type { ChapterInput, StoryData, StorySettings } from '@/types/memories'

function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

/** Cerita untuk halaman depan. Bisa dipanggil tamu (anon) maupun anggota. */
export async function fetchStory(): Promise<StoryData> {
  const raw = unwrap<Partial<StoryData> | null>(await getSupabase().rpc('public_story'))
  return { hidden: raw?.hidden ?? false, settings: raw?.settings ?? null, chapters: raw?.chapters ?? [] }
}

export async function saveStorySettings(workspaceId: string, s: StorySettings, original?: object | null): Promise<void> {
  const table = getSupabase().from('story_settings')
  const changes = { title: s.title, intro: s.intro, since: s.since, closing: s.closing }
  if (original) await assertUnchanged('story_settings', 'workspace_id', workspaceId, original, changes)
  const updated = unwrap<{ workspace_id: string }[]>(await table.update(changes).eq('workspace_id', workspaceId).select('workspace_id'))
  if (updated.length > 0) return
  const { error } = await table.insert({ workspace_id: workspaceId, ...changes })
  // 23505: pasangan baru saja membuatnya; perbarui saja.
  if (error?.code === '23505') unwrap(await table.update(changes).eq('workspace_id', workspaceId).select('workspace_id'))
  else if (error) throw error
}

/** id dibuat di klien sehingga percobaan ulang tidak menghasilkan bab ganda. */
export async function saveChapter(workspaceId: string, id: string | null, input: ChapterInput, original?: object | null): Promise<void> {
  const table = getSupabase().from('story_chapters')
  if (id) {
    await assertUnchanged('story_chapters', 'id', id, original, input)
    unwrap(await table.update(input).eq('id', id).select('id').single())
    return
  }
  await insertOnce('story_chapters', { ...input, workspace_id: workspaceId })
}

export async function deleteChapter(id: string): Promise<void> {
  unwrap(await getSupabase().from('story_chapters').delete().eq('id', id).select('id').single())
}
