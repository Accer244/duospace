import { getSupabase } from '@/lib/supabase'

/** Foto pilihan anggota dari Cerita (supabase/060). Nomor mulai dari 1; 0 berarti balok polos. */
export type Photo = { id: number; url: string }

export async function listPhotos(): Promise<Photo[]> {
  const { data, error } = await getSupabase().rpc('love_photos')
  if (error) throw error
  return ((data ?? []) as string[]).map((url, i) => ({ id: i + 1, url }))
}
