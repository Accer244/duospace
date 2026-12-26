import { Eye, Trophy } from 'lucide-react'
import { useState } from 'react'
import type { Square } from 'chess.js'
import { ChessBoard } from '@/components/game/ChessBoard'
import type { Match } from '@/components/tournament/AdminPanel'
import { COLOR_NAME, replay, statusOf } from '@/lib/chess/status'

export interface ChessRoom { moves: string[]; result: string | null }
interface Props {
  code: string
  names: string[]
  matches: Match[]
  round: number
  champion?: number
  rooms: Record<string, ChessRoom>
  onWin: (match: number, id: number) => void
}

const card = 'rounded-[20px] border border-line bg-surface'
const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-medium'
const NONE = new Set<Square>()

function Watch({ moves }: { moves: string[] }) {
  const chess = replay(moves)
  if (!chess) return <p className="text-sm text-bad">Ada langkah tidak sah di pertandingan ini.</p>
  const last = chess.history({ verbose: true }).at(-1)
  const cells = chess.board().flat().map((c, i) => ({ square: `${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}` as Square, piece: c ? { type: c.type, color: c.color } : null }))
  const king = statusOf(chess).check ? cells.find((c) => c.piece?.type === 'k' && c.piece.color === chess.turn())?.square ?? null : null
  return <ChessBoard cells={cells} flipped={false} selected={null} targets={NONE} lastMove={last ? { from: last.from, to: last.to } : null} checkSquare={king} enabled={false} onSquare={() => {}} />
}

export function ChessPanel({ code, names, matches, round, champion, rooms, onWin }: Props) {
  const [picked, setPicked] = useState<string | null>(null)
  const watch = picked ?? (champion !== undefined ? '' : matches.find((m) => m.winner === null)?.room ?? '')
  const playing = matches.filter((m) => m.room)
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[['Kode', code], ['Pemain', names.length], ['Babak', round], ['Pertandingan selesai', `${playing.filter((m) => m.winner !== null).length} / ${playing.length}`]].map(([label, value]) => (
          <div key={label} className={`${card} px-4 py-3`}>
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="text-2xl font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {champion !== undefined && (
        <section role="status" className="rounded-[24px] bg-[#10323d] p-5 text-center text-white">
          <Trophy aria-hidden="true" size={44} className="lobby-tile mx-auto text-[#ffd966]" />
          <p className="mt-2 text-sm text-white/80">Juara turnamen catur</p>
          <p className="text-3xl font-medium break-words">{names[champion]}</p>
        </section>
      )}
      <div className={`grid items-start gap-4 ${rooms[watch] ? 'lg:grid-cols-[minmax(0,22rem)_minmax(0,32rem)]' : ''}`}>
        <div className="grid gap-3">
          {matches.map((m, i) => {
            if (!m.room) return <p key="bye" className={`${card} p-4 text-sm`}><b className="font-medium">{names[m.ids[0]!]}</b> langsung lolos ke babak berikutnya (jumlah pemain ganjil).</p>
            const r = rooms[m.room]
            const chess = r ? replay(r.moves) : null
            const turn = chess?.turn() === 'b' ? 1 : 0
            const draw = chess ? statusOf(chess).draw : null
            return (
              <section key={m.room} className={`${card} flex flex-col gap-3 p-4 ${watch === m.room ? 'border-2 border-sky-deep' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium">Pertandingan {i + 1}</h2>
                  <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${m.winner === null ? 'bg-surface-2' : 'bg-[#ffd966] text-[#10262f]'}`}>{m.winner !== null ? 'Selesai' : `${r?.moves.length ?? 0} langkah`}</span>
                </div>
                <ul className="space-y-2">
                  {m.ids.map((id, n) => (
                    <li key={id} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{names[id]}{m.winner === id ? ' · menang' : ''}</span>
                        <span className="block text-xs text-ink-soft">{COLOR_NAME[n ? 'b' : 'w']}{m.winner === null && turn === n ? ' · giliran' : ''}</span>
                      </span>
                      {m.winner === null && <button className={btn} onClick={() => { if (window.confirm(`Tetapkan ${names[id]} sebagai pemenang?`)) onWin(i, id) }}>Menang</button>}
                    </li>
                  ))}
                </ul>
                {m.winner === null && draw && <p role="status" className="text-sm font-medium">Seri ({draw}). Pilih pemenangnya.</p>}
                {r && <button className={btn} aria-pressed={watch === m.room} onClick={() => setPicked(watch === m.room ? '' : m.room)}><Eye size={16} />{watch === m.room ? 'Tutup papan' : 'Lihat papan'}</button>}
              </section>
            )
          })}
        </div>
        {rooms[watch] && <div className="min-w-0"><Watch key={watch} moves={rooms[watch].moves} /></div>}
      </div>
    </div>
  )
}
