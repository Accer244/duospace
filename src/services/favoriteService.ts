import { getSupabase } from '@/lib/supabase'
import { newId } from '@/utils/id'
import type { FavoriteRow, FavoritesData, FavoriteSettings } from '@/types/favorites'
import { MAX_FAVORITES } from '@/types/favorites'

function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

/** Untuk halaman depan. Bisa dipanggil tamu (anon) maupun anggota. */
export async function fetchPublicFavorites(): Promise<FavoritesData> {
  const raw = unwrap<Partial<FavoritesData> | null>(await getSupabase().rpc('public_favorites'))
  return { settings: raw?.settings ?? null, photos: raw?.photos ?? [] }
}

/** Gambar penuh satu foto, diambil saat foto dibuka. */
export async function fetchPublicFavoriteImage(id: string): Promise<string> {
  const image = unwrap<string | null>(await getSupabase().rpc('public_favorite_image', { p_id: id }))
  if (!image) throw new Error('Foto tidak ditemukan.')
  return image
}

export async function listFavorites(workspaceId: string): Promise<FavoriteRow[]> {
  return unwrap(
    await getSupabase()
      .from('favorites')
      .select('id, caption, thumb, created_by, created_at')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(MAX_FAVORITES),
  )
}

export async function getFavoriteSettings(workspaceId: string): Promise<FavoriteSettings | null> {
  return unwrap<FavoriteSettings | null>(
    await getSupabase().from('favorite_settings').select('title, intro').eq('workspace_id', workspaceId).maybeSingle(),
  )
}

export async function saveFavoriteSettings(workspaceId: string, s: FavoriteSettings): Promise<void> {
  const table = getSupabase().from('favorite_settings')
  const changes = { title: s.title, intro: s.intro }
  const updated = unwrap<{ workspace_id: string }[]>(await table.update(changes).eq('workspace_id', workspaceId).select('workspace_id'))
  if (updated.length > 0) return
  const { error } = await table.insert({ workspace_id: workspaceId, ...changes })
  // 23505: pasangan baru saja membuatnya; perbarui saja.
  if (error?.code === '23505') unwrap(await table.update(changes).eq('workspace_id', workspaceId).select('workspace_id'))
  else if (error) throw error
}

export async function addFavorite(workspaceId: string, input: { caption: string; thumb: string; image: string }): Promise<void> {
  const { error } = await getSupabase().from('favorites').insert({ ...input, id: newId(), workspace_id: workspaceId })
  if (error) throw error
}

export async function updateFavorite(id: string, caption: string): Promise<void> {
  unwrap(await getSupabase().from('favorites').update({ caption }).eq('id', id).select('id').single())
}

/** Hapus satu atau banyak foto sekaligus (per 100 id agar URL permintaan tidak kepanjangan). */
export async function deleteFavorites(ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await getSupabase().from('favorites').delete().in('id', ids.slice(i, i + 100))
    if (error) throw error
  }
}
