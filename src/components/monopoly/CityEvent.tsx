import { useEffect, useState } from 'react'
import { getSupabase } from '../../lib/supabase'
import { NAMES, REGIONS } from './Board'

export interface CityEventState { type: 'banjir' | 'festival' | 'diskon'; region: number; cells: number[]; from: number; to: number }

const LOOK = { banjir: ['🌊 Banjir', 'sewa jadi setengah'], festival: ['🎉 Festival', 'sewa jadi 2x'], diskon: ['🏷️ Diskon', 'harga beli jadi setengah'] } as const
const cities = (r: number) => (REGIONS[r] ?? []).map((i) => NAMES[i]).join(', ')
const field = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-ink'

// Pop up untuk pemain: tampil 8 detik, lalu jadi tombol kecil.
export function EventPopup({ event, round }: { event: CityEventState; round: number }) {
  const [open, setOpen] = useState(true)
  useEffect(() => {
    if (!open) return
    const id = setTimeout(() => setOpen(false), 8000)
    return () => clearTimeout(id)
  }, [open])
  const [title, effect] = LOOK[event.type]
  if (!open) return <button className="fixed bottom-24 left-3 z-40 min-h-11 rounded-full border border-line bg-surface px-3 text-sm text-ink shadow-lg" onClick={() => setOpen(true)}>{title}</button>
  return (
    <div role="status" className="ev-pop fixed inset-x-3 top-3 z-40 mx-auto max-w-sm rounded-2xl bg-[#ffd966] p-3 text-sm text-[#10262f] shadow-xl">
      <div className="flex items-center justify-between gap-2">
        <strong>{title}: {effect}</strong>
        <button className="min-h-11 min-w-11" aria-label="Tutup" onClick={() => setOpen(false)}>✕</button>
      </div>
      <p>{cities(event.region)}</p>
      <p>{round < event.from ? 'Mulai putaran' : 'Berlaku sejak putaran'} {event.from} sampai {event.to}</p>
    </div>
  )
}

export function EventControl({ code }: { code: string }) {
  const [type, setType] = useState<CityEventState['type']>('festival')
  const [region, setRegion] = useState(0)
  const [rounds, setRounds] = useState(3)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  async function send() {
    const client = getSupabase()
    if (!client) return
    setBusy(true)
    const { data, error } = await client.rpc('tournament_event', { p_code: code, p_type: type, p_region: region, p_rounds: rounds })
    setBusy(false)
    if (error) return setNote(error.code === 'PGRST202' ? 'Jalankan dulu supabase/052_acara_kota.sql' : 'Tidak bisa terhubung')
    if (data.error) return setNote('Acara ditolak')
    setNote(data.rooms ? `Acara dikirim ke ${data.rooms} sesi, mulai putaran berikutnya` : 'Tidak ada sesi yang sedang berjalan')
  }
  return (
    <section className="flex flex-col gap-2 rounded-[20px] bg-surface p-4 text-sm text-ink">
      <h2 className="text-base font-medium">🌆 Acara Kota</h2>
      <select aria-label="Jenis acara" className={field} value={type} onChange={(e) => setType(e.target.value as CityEventState['type'])}>
        {Object.entries(LOOK).map(([k, [t, d]]) => <option key={k} value={k}>{t} ({d})</option>)}
      </select>
      <select aria-label="Wilayah" className={field} value={region} onChange={(e) => setRegion(Number(e.target.value))}>
        {REGIONS.map((_, i) => <option key={i} value={i}>{cities(i)}</option>)}
      </select>
      <select aria-label="Lama" className={field} value={rounds} onChange={(e) => setRounds(Number(e.target.value))}>
        {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n} putaran</option>)}
      </select>
      <button className="min-h-11 rounded-xl bg-sky-deep px-4 font-medium text-on-accent disabled:opacity-40" disabled={busy} onClick={() => void send()}>Mulai acara</button>
      <p role="status">{note || 'Acara baru menggantikan acara sebelumnya.'}</p>
    </section>
  )
}
