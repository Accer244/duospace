import type { CityEventState } from '../monopoly/CityEvent'
import { Eye, Flag, Trophy, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Board, COLORS, NAMES, type Player } from '@/components/monopoly/Board'

export interface Match { room: string; ids: number[]; winner: number | null }
export interface Room { players: Player[]; turn: number; msg: string; round: number; owner: Record<string, number>; level?: Record<string, number>; dice?: number[]; deadline?: number; phase?: string; paused?: number; event?: CityEventState; jackpot?: number }
interface Props {
  code: string
  names: string[]
  matches: Match[]
  round: number
  champion?: number
  rooms: Record<string, Room>
  onWin: (match: number, id: number) => void
  onEnd: (room: string) => void
}

const card = 'rounded-[20px] border border-line bg-surface'
const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-medium'

export function AdminPanel({ code, names, matches, round, champion, rooms, onWin, onEnd }: Props) {
  const done = champion !== undefined
  const [picked, setPicked] = useState<string | null>(null)
  // Selama babak berjalan papan sesi pertama langsung terbuka; setelah selesai papan ditutup.
  const watch = picked ?? (done ? '' : matches.find((m) => m.winner === null)?.room ?? '')
  const room = rooms[watch]
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(480)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setSize(Math.round(Math.max(320, Math.min(el.clientWidth, window.innerHeight - 120, 720))))
    const watcher = new ResizeObserver(fit)
    watcher.observe(el)
    window.addEventListener('resize', fit)
    return () => { watcher.disconnect(); window.removeEventListener('resize', fit) }
  }, [watch])

  // Peringkat sesi penentuan: juara, lalu yang masih bertahan, lalu uang terbanyak.
  const final = done ? matches[0] : undefined
  const ranking = final ? final.ids
    .map((id, n) => ({ id, p: rooms[final.room]?.players[n] }))
    .sort((a, b) => Number(b.id === champion) - Number(a.id === champion) || Number(a.p?.out ?? false) - Number(b.p?.out ?? false) || (b.p?.money ?? 0) - (a.p?.money ?? 0)) : []
  const finished = matches.filter((m) => m.winner !== null).length

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[['Kode', code], ['Pemain', names.length], ['Babak', round], ['Sesi selesai', `${finished} / ${matches.length}`]].map(([label, value]) => (
          <div key={label} className={`${card} px-4 py-3`}>
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="text-2xl font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {done && (
        <section role="status" className="rounded-[24px] bg-[#10323d] p-5 text-center text-white">
          <Trophy aria-hidden="true" size={44} className="lobby-tile mx-auto text-[#ffd966]" />
          <p className="mt-2 text-sm text-white/80">Juara turnamen</p>
          <p className="text-3xl font-medium break-words">{names[champion]}</p>
          <ol className="mx-auto mt-4 max-w-sm space-y-2 text-left">
            {ranking.map(({ id, p }, i) => (
              <li key={id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${i === 0 ? 'bg-[#ffd966] text-[#10262f]' : 'bg-white/10'}`}>
                <span className="w-16 shrink-0 text-sm font-medium">Juara {i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{names[id]}</span>
                {p && <span className="shrink-0 text-sm tabular-nums">{p.out ? 'gugur' : p.money}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className={`grid items-start gap-4 ${room ? 'xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]' : ''}`}>
        <div className={`grid gap-3 ${room ? 'sm:grid-cols-2 xl:grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {matches.map((m, i) => {
            const r = rooms[m.room]
            return (
              <section key={m.room} className={`${card} flex flex-col gap-3 p-4 ${watch === m.room ? 'border-2 border-sky-deep' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium">Sesi {i + 1}</h2>
                  <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${m.winner === null ? 'bg-surface-2' : 'bg-[#ffd966] text-[#10262f]'}`}>{m.winner === null ? `Putaran ${r?.round ?? 1}` : 'Selesai'}</span>
                </div>
                <ul className="space-y-2">
                  {m.ids.map((id, n) => {
                    const p = r?.players[n]
                    const turn = m.winner === null && r?.turn === n
                    return (
                      <li key={id} className={`flex items-center gap-2 rounded-xl p-1.5 ${turn ? 'bg-surface-2' : ''} ${p?.out ? 'opacity-50' : ''}`}>
                        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-medium text-white" style={{ background: COLORS[n % 4] }}>{names[id]?.[0]?.toUpperCase()}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{names[id]}{m.winner === id ? ' · menang' : ''}</span>
                          <span className="block truncate text-xs text-ink-soft">{!p ? '' : p.out ? 'gugur' : `di ${NAMES[p.pos]}${turn ? ' · giliran' : ''}`}</span>
                        </span>
                        {p && !p.out && <span className="shrink-0 text-sm font-medium tabular-nums">{p.money}</span>}
                        {m.winner === null && !r && <button className={btn} onClick={() => onWin(i, id)}>Menang</button>}
                      </li>
                    )
                  })}
                </ul>
                {r && <p className="text-xs text-ink-soft">{r.msg}</p>}
                {r && (
                  <div className="flex flex-wrap gap-2">
                    <button className={`${btn} flex-1`} aria-pressed={watch === m.room} onClick={() => setPicked(watch === m.room ? '' : m.room)}><Eye size={16} />{watch === m.room ? 'Tutup papan' : 'Lihat papan'}</button>
                    {m.winner === null && <button className={`${btn} flex-1`} onClick={() => { if (window.confirm('Akhiri sesi? Pemain terkaya menang')) onEnd(m.room) }}><Flag size={16} />Akhiri sesi</button>}
                  </div>
                )}
              </section>
            )
          })}
        </div>
        {room && (
          <div ref={box} className="min-w-0 overflow-auto">
            <p className="mb-2 flex items-center justify-center gap-2 text-sm text-ink-soft"><Users size={16} aria-hidden="true" />Memantau sesi {matches.findIndex((m) => m.room === watch) + 1}</p>
            <Board {...room} jackpot={room.jackpot} fx={room.event && room.round >= room.event.from && room.round <= room.event.to && room.phase !== 'end' ? room.event : undefined} deadline={room.phase === 'end' ? undefined : room.deadline} pausedAt={room.paused} size={size} rolling={false} picked={null} onPick={() => {}} />
          </div>
        )}
      </div>
    </div>
  )
}
