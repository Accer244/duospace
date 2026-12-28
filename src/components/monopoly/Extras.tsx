import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/supabase'

interface EndState { players: { name: string }[]; owner: Record<string, number>; stats?: { got?: Record<string, number>; paid?: Record<string, number> } }

// Julukan di akhir permainan. Julukan tanpa pemenang (nilai 0) tidak ditampilkan.
export function Awards({ state }: { state: EndState }) {
  const cities: Record<string, number> = {}
  for (const o of Object.values(state.owner)) cities[o] = (cities[o] ?? 0) + 1
  const list = ([
    ['👑 Raja Sewa', state.stats?.got, 'koin sewa diterima'],
    ['🌧️ Paling Sial', state.stats?.paid, 'koin sewa dibayar'],
    ['🏘️ Juragan Tanah', cities, 'kota'],
  ] as const).flatMap(([title, score, unit]) => {
    const best = Math.max(0, ...Object.values(score ?? {}))
    const names = state.players.filter((_, i) => score?.[i] === best).map((p) => p.name)
    return best > 0 ? [{ title, names: names.join(' & '), value: `${best} ${unit}` }] : []
  })
  if (!list.length) return null
  return (
    <ul className="flex flex-col gap-2" aria-label="Penghargaan akhir">
      {list.map((a) => (
        <li key={a.title} className="rounded-2xl bg-[#ffd966] p-3 text-center text-[#10262f]">
          <p className="text-sm">{a.title}</p>
          <p className="text-lg font-medium">{a.names}</p>
          <p className="text-xs">{a.value}</p>
        </li>
      ))}
    </ul>
  )
}

const btn = 'min-h-11 flex-1 rounded-xl bg-sky-deep px-3 font-medium text-on-accent disabled:opacity-40'

export function JackpotControl({ code }: { code: string }) {
  const [on, setOn] = useState<boolean | null>(null)
  const [note, setNote] = useState('')
  async function call(next: boolean | null, add = 0) {
    const { data, error } = await getSupabase().rpc('tournament_jackpot', { p_code: code, p_on: next, p_add: add })
    if (error || data.error) return setNote(error?.code === 'PGRST202' ? 'Jalankan dulu supabase/058_jackpot.sql' : 'Tidak bisa dijalankan')
    setOn(data.on)
    setNote(add ? `${add} koin ditambahkan ke ${data.rooms} sesi` : next === null ? '' : 'Tersimpan')
  }
  useEffect(() => { void call(null) }, [code]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="flex flex-col gap-2 rounded-[20px] bg-surface p-4 text-sm text-ink">
      <h2 className="text-base font-medium">💰 Jackpot</h2>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" disabled={on === null} checked={!!on} onChange={(e) => void call(e.target.checked)} />
        Jackpot aktif
      </label>
      <div className="flex gap-2">
        {[100, 200, 500].map((n) => <button key={n} className={btn} disabled={!on} onClick={() => void call(null, n)}>+{n}</button>)}
      </div>
      <p role="status">{note || 'Pajak masuk jackpot. Pemain yang berhenti di Warung mengambil semuanya.'}</p>
    </section>
  )
}
