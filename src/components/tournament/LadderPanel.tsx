import { LadderBoard, type LadderState } from '@/components/game/LadderBoard'

interface Match { room: string | null; ids: number[]; winner: number | null }

// Pantauan admin untuk turnamen ular tangga.
export function LadderPanel({ names, matches, round, champion, rooms, onWin, onEnd }: {
  names: string[]; matches: Match[]; round: number; champion?: number; rooms: Record<string, LadderState>
  onWin: (match: number, player: number) => void; onEnd: (room: string) => void
}) {
  const btn = 'min-h-11 rounded-xl border border-line px-3 text-sm font-medium'
  return (
    <section className="flex flex-col gap-3">
      {champion !== undefined && <p className="rounded-xl bg-[#ffd966] p-4 text-center text-xl font-medium text-[#10262f]">🏆 Juara Ular Tangga: {names[champion]}</p>}
      <h2 className="font-medium">Babak {round}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((m, i) => {
          const s = m.room ? rooms[m.room] : undefined
          return (
            <li key={i} className="flex flex-col gap-2 rounded-[20px] border border-line bg-surface p-3">
              <p className="text-sm font-medium">Sesi {i + 1}{m.winner !== null ? ` · Pemenang: ${names[m.winner]}` : ''}</p>
              {s && <LadderBoard state={s} />}
              {m.ids.map((id, k) => (
                <div key={id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{names[id]} · petak {s?.players[k]?.pos ?? 0}{s?.players[k]?.out ? ' · keluar' : ''}</span>
                  {m.winner === null && <button className={btn} onClick={() => { if (window.confirm(`Menangkan ${names[id]}?`)) onWin(i, id) }}>Menang</button>}
                </div>
              ))}
              {m.winner === null && m.room && <button className={btn} onClick={() => { if (window.confirm('Akhiri sesi? Pemain terjauh menang.')) onEnd(m.room!) }}>Akhiri sesi</button>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
