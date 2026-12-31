import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { getSupabase } from '@/lib/supabase'
import { listFavorites } from '@/services/favoriteService'
import { fetchStory } from '@/services/storyService'

interface Item { id: string; src: string; label: string }

interface Props { workspaceId: string; judul?: string; rpc?: 'love_photo_pick' | 'promo_photo_pick'; maks?: number; sql?: string; ket?: string }

/** Pemilih foto dari Cerita dan Favorit; dipakai LOVE BLAST/Onit dan mobil promosi Galatama. */
export function LovePhotoManager({ workspaceId, judul = 'Foto LOVE BLAST', rpc = 'love_photo_pick', maks = 8, sql = '060_foto_love_blast.sql', ket = 'Semua pemain mendapat foto yang sama.' }: Props) {
  const [items, setItems] = useState<Item[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function pick(id: string | null, on: boolean | null) {
    const { data, error } = await getSupabase().rpc(rpc, { p_id: id, p_on: on })
    if (error) return setNote(error.code === 'PGRST202' ? `Jalankan dulu supabase/${sql}` : 'Tidak bisa terhubung')
    if (data.error) return setNote(data.error === 'full' ? `Maksimal ${maks} foto. Hapus centang foto lain dulu.` : 'Foto tidak bisa dipilih')
    setPicked(data.ids as string[])
    setNote(id ? 'Tersimpan' : '')
  }
  // dimuat ulang tiap dibuka, supaya foto yang baru ditambahkan ikut tampil
  async function open() {
    try {
      const [story, favorites] = await Promise.all([fetchStory(), listFavorites(workspaceId)])
      setItems([
        ...story.chapters.flatMap((c) => (c.image ? [{ id: c.id, src: c.image, label: c.title }] : [])),
        ...favorites.map((f) => ({ id: f.id, src: f.thumb, label: f.caption || 'Foto favorit' })),
      ])
      await pick(null, null)
    } catch {
      setNote('Tidak bisa memuat foto')
    }
  }

  return (
    <Card className="mt-6">
      <details onToggle={(e) => { if (e.currentTarget.open) void open() }}>
        <summary className="min-h-11 cursor-pointer content-center font-medium">{judul}</summary>
        <p className="text-sm text-ink-soft">Centang maksimal {maks} foto dari Cerita dan Favorit. {ket} Foto dari bagian yang disembunyikan tidak tampil untuk tamu.</p>
        {items?.length === 0 && <p className="mt-3 text-sm">Belum ada foto di Cerita atau Favorit.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {items?.map((item) => (
            <label key={item.id} className="relative cursor-pointer">
              <img src={item.src} alt={item.label} className={`size-24 rounded-xl object-cover ${picked.includes(item.id) ? 'ring-3 ring-sky-deep' : ''}`} />
              <input type="checkbox" className="absolute top-1 left-1 size-6" aria-label={item.label} disabled={busy} checked={picked.includes(item.id)}
                onChange={(e) => { setBusy(true); void pick(item.id, e.target.checked).finally(() => setBusy(false)) }} />
            </label>
          ))}
        </div>
        <p role="status" className="mt-2 text-sm text-ink-soft">{note || `${picked.length} dipilih`}</p>
      </details>
    </Card>
  )
}
