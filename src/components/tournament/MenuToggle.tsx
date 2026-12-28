import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/supabase'

// Saklar admin: tampilkan atau sembunyikan "Gabung turnamen" di /game.
export function MenuToggle() {
  const [hide, setHide] = useState<boolean | null>(null)
  const [note, setNote] = useState('')
  async function call(next: boolean | null) {
    const { data, error } = await getSupabase().rpc('game_menu', { p_hide: next })
    if (error || data.error) return setNote(error?.code === 'PGRST202' ? 'Jalankan dulu supabase/057_menu_turnamen.sql' : 'Tidak bisa terhubung')
    setHide(data.hide_tour)
    setNote(next === null ? '' : 'Tersimpan')
  }
  useEffect(() => { void call(null) }, [])
  return (
    <section className="flex flex-col gap-2 rounded-[20px] bg-surface p-4 text-sm text-ink">
      <h2 className="text-base font-medium">Menu /game</h2>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" disabled={hide === null} checked={hide === false} onChange={(e) => void call(!e.target.checked)} />
        Tampilkan "Gabung turnamen"
      </label>
      <p role="status" className="text-ink-soft">{note || 'Link undangan dengan kode room tetap bisa dipakai walau disembunyikan.'}</p>
    </section>
  )
}
