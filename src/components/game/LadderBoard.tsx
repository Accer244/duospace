import { memo } from 'react'

export interface LadderState {
  players: { name: string; pos: number; out: boolean }[]
  turn: number
  phase: 'wait' | 'roll' | 'end'
  msg: string
  dice?: number
  n?: number
  winner?: number
}
export const LADDER_COLORS = ['#e63946', '#2563eb', '#8b2fc9', '#f59e0b']
// Harus sama dengan jumps di supabase/047_ular_tangga.sql.
const JUMPS: [number, number][] = [[4, 14], [9, 31], [21, 42], [28, 84], [51, 67], [71, 91], [80, 99], [17, 7], [54, 34], [62, 19], [64, 60], [87, 24], [93, 73], [95, 75], [98, 79]]
const SNAKES = [['#1f7a4c', '#3fbf6f', '#ffe066'], ['#7b2d8e', '#b455c9', '#ffd1f0'], ['#b23a2a', '#ef6a47', '#ffe08a'], ['#1d5c99', '#3c99dc', '#d6f3ff']]
const TILES = ['#f3e2b3', '#7fb069', '#e9cf8f', '#5f9a62']
const SHADOW = { filter: 'drop-shadow(1px 2px 1px #0006)' }

// Titik tengah petak 1..100; baris berjalan bolak-balik dari bawah.
function at(n: number): [number, number] {
  const row = Math.floor((n - 1) / 10)
  const col = (n - 1) % 10
  return [(row % 2 ? 9 - col : col) * 100 + 50, (9 - row) * 100 + 50]
}

function Ladder({ from, to }: { from: number; to: number }) {
  const [x1, y1] = at(from)
  const [x2, y2] = at(to)
  const len = Math.hypot(x2 - x1, y2 - y1)
  const dx = ((y1 - y2) / len) * 22
  const dy = ((x2 - x1) / len) * 22
  const steps = Math.floor(len / 38)
  const rails = `M${x1 + dx} ${y1 + dy}L${x2 + dx} ${y2 + dy}M${x1 - dx} ${y1 - dy}L${x2 - dx} ${y2 - dy}`
  const rungs = Array.from({ length: steps }, (_, k) => {
    const f = (k + 0.6) / steps
    return `M${x1 + (x2 - x1) * f + dx} ${y1 + (y2 - y1) * f + dy}l${-2 * dx} ${-2 * dy}`
  }).join('')
  return (
    <g fill="none" strokeLinecap="round" style={SHADOW}>
      <path d={rungs} stroke="#5a3311" strokeWidth="15" /><path d={rungs} stroke="#d99a4e" strokeWidth="8" />
      <path d={rails} stroke="#5a3311" strokeWidth="18" /><path d={rails} stroke="#b8732f" strokeWidth="11" /><path d={rails} stroke="#f0c27b" strokeWidth="3" />
    </g>
  )
}

// Badan ular: lingkaran-lingkaran di sepanjang garis bergelombang, makin kecil ke arah ekor.
function Snake({ from, to, colors: [dark, main, spot] }: { from: number; to: number; colors: string[] }) {
  const [x1, y1] = at(from)
  const [x2, y2] = at(to)
  const len = Math.hypot(x2 - x1, y2 - y1)
  const waves = Math.max(1, Math.round(len / 230))
  const count = Math.floor(len / 5)
  const body = Array.from({ length: count + 1 }, (_, i) => {
    const u = i / count
    const w = Math.sin(u * Math.PI * 2 * waves) * 34 * Math.min(1, u * 5)
    return [x1 + (x2 - x1) * u + ((y1 - y2) / len) * w, y1 + (y2 - y1) * u + ((x2 - x1) / len) * w, 24 * (1 - u) ** 0.7 + 5]
  })
  const angle = (Math.atan2(body[0][1] - body[6][1], body[0][0] - body[6][0]) * 180) / Math.PI
  return (
    <g style={SHADOW}>
      {body.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r + 4} fill={dark} />)}
      {body.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={main} />)}
      {body.filter((_, i) => i > 9 && i < count - 2 && i % 7 === 3).map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r * 0.36} fill={spot} />)}
      <g transform={`translate(${x1} ${y1}) rotate(${angle})`}>
        <path d="M30 0h26m0 0l12 -9m-12 9l12 9" stroke="#e5383b" strokeWidth="5" fill="none" strokeLinecap="round" />
        <ellipse cx="8" rx="38" ry="30" fill={main} stroke={dark} strokeWidth="5" />
        {[-13, 13].map((y) => <g key={y}><circle cx="16" cy={y} r="10" fill="#fff" /><circle cx="19" cy={y} r="5" fill="#111" /></g>)}
      </g>
    </g>
  )
}

// Bagian diam digambar sekali saja, supaya lompatan pion tetap lancar di HP.
const Scenery = memo(function Scenery() {
  return (
    <>
      {Array.from({ length: 100 }, (_, i) => {
        const [x, y] = at(i + 1)
        const tone = (Math.floor(i / 10) % 2) * 2 + (i % 10 % 2)
        return (
          <g key={i}>
            <rect x={x - 48} y={y - 48} width="96" height="96" rx="14" fill={i === 99 ? '#ffc93c' : TILES[tone]} />
            <rect x={x - 44} y={y - 44} width="88" height="34" rx="10" fill="#fff" opacity="0.13" />
            <text x={x - 38} y={y - 19} fontSize="24" fontWeight="800" fill={tone % 2 && i !== 99 ? '#fff' : '#6b4a1f'}>{i + 1}</text>
          </g>
        )
      })}
      <text x={at(100)[0] + 6} y={at(100)[1] + 32} fontSize="52" textAnchor="middle">🏆</text>
      <text x={at(1)[0] + 12} y={at(1)[1] + 30} fontSize="42" textAnchor="middle">🚩</text>
      {JUMPS.filter(([a, b]) => b > a).map(([a, b]) => <Ladder key={a} from={a} to={b} />)}
      {JUMPS.filter(([a, b]) => b < a).map(([a, b], i) => <Snake key={a} from={a} to={b} colors={SNAKES[i % 4]} />)}
    </>
  )
})

export function LadderBoard({ state, pos, mover, me }: { state: LadderState; pos?: number[]; mover?: number; me?: number }) {
  return (
    <svg viewBox="-14 -14 1028 1028" role="img" aria-label="Papan ular tangga" className="block w-full rounded-2xl bg-[#4a2c10] ring-4 ring-[#a8692f]">
      <Scenery />
      {state.players.map((p, i) => {
        if (p.out) return null
        // petak 0 (belum jalan) digambar di petak 1
        const [x, y] = at(Math.max(1, pos?.[i] ?? p.pos))
        return (
          <g key={i} className="transition-transform duration-200 motion-reduce:transition-none" style={{ transform: `translate(${x + (i % 2 ? 20 : -20)}px, ${y + (i > 1 ? 14 : -8)}px)` }}>
            <g className={mover === i ? 'motion-safe:animate-bounce' : undefined}>
              <ellipse cy="28" rx="26" ry="9" fill="#0005" />
              {me === i && <ellipse cy="26" rx="36" ry="14" fill="none" stroke="#fff" strokeWidth="6" />}
              <path d="M-23 26Q-20 0 -9 -8H9Q20 0 23 26Q0 36 -23 26Z" fill={LADDER_COLORS[i]} stroke="#fff" strokeWidth="5" />
              <circle cy="-20" r="18" fill={LADDER_COLORS[i]} stroke="#fff" strokeWidth="5" />
              <circle cx="-6" cy="-26" r="5" fill="#fff" opacity="0.7" />
            </g>
          </g>
        )
      })}
    </svg>
  )
}

const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]

export function Dice({ value, rolling }: { value: number; rolling: boolean }) {
  return (
    <div role="img" aria-label={rolling ? 'Dadu berputar' : `Dadu ${value}`} className={`grid size-16 shrink-0 grid-cols-3 grid-rows-3 place-items-center rounded-2xl bg-white p-2.5 shadow-[0_6px_0_#b9b9b9] ${rolling ? 'motion-safe:animate-spin' : '-rotate-6'}`}>
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={`size-2.5 rounded-full ${PIPS[value - 1]?.includes(i) ? 'bg-[#1d2b33]' : ''}`} />)}
    </div>
  )
}
