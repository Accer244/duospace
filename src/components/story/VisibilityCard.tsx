import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/Card'
import { getSupabase } from '@/lib/supabase'

interface Hidden { story: boolean; favorites: boolean }

export function VisibilityCard() {
  const [hidden, setHidden] = useState<Hidden | null>(null)
  const [note, setNote] = useState('')
  async function call(change: Partial<Hidden> = {}) {
    const { data, error } = await getSupabase().rpc('front_visibility', { p_story: change.story ?? null, p_favorites: change.favorites ?? null })
    if (error || data.error) return setNote(error?.code === 'PGRST202' ? 'Jalankan dulu supabase/056_sembunyikan_cerita.sql' : 'Tidak bisa terhubung')
    setHidden(data as Hidden)
    setNote(Object.keys(change).length ? 'Tersimpan' : '')
  }
  useEffect(() => { void call() }, [])
  return (
    <Card>
      <h2>Tampilan halaman depan</h2>
      {([['story', 'Sembunyikan Cerita Kami'], ['favorites', 'Sembunyikan Favorit']] as const).map(([key, label]) => (
        <label key={key} className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5" disabled={!hidden} checked={!!hidden?.[key]} onChange={(e) => void call({ [key]: e.target.checked })} />
          {label}
        </label>
      ))}
      <p role="status" className="text-sm text-ink-soft">{note || 'Yang disembunyikan tidak terlihat oleh tamu. Isinya tetap tersimpan.'}</p>
    </Card>
  )
}
