export interface LadderState {
  players: { name: string; pos: number; out: boolean }[]
  turn: number
  phase: 'wait' | 'roll' | 'end'
  msg: string
  dice?: number
  n?: number
  winner?: number
}
export const LADDER_COLORS = ['#dc2626', '#2563eb', '#16a34a', '#d97706']
// Harus sama dengan jumps di supabase/047_ular_tangga.sql.
const JUMPS: [number, number][] = [[4, 14], [9, 31], [21, 42], [28, 84], [51, 67], [71, 91], [80, 99], [17, 7], [54, 34], [62, 19], [64, 60], [87, 24], [93, 73], [95, 75], [98, 79]]

// Titik tengah petak 1..100; baris berjalan bolak-balik dari bawah.
function at(n: number): [number, number] {
  const row = Math.floor((n - 1) / 10)
  const col = (n - 1) % 10
  return [(row % 2 ? 9 - col : col) * 10 + 5, (9 - row) * 10 + 5]
}

export function LadderBoard({ state }: { state: LadderState }) {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label="Papan ular tangga" className="block w-full rounded-xl border border-line">
      {Array.from({ length: 100 }, (_, i) => {
        const [x, y] = at(i + 1)
        return (
          <g key={i}>
            <rect x={x - 5} y={y - 5} width="10" height="10" fill={i === 99 ? '#ffd966' : ['#fdf6e3', '#d7ecf5', '#e2f3d9', '#fbe0e6'][(i + Math.floor(i / 10)) % 4]} />
            <text x={x - 4.2} y={y - 1.8} fontSize="2.6" fill="#46606a">{i + 1}</text>
          </g>
        )
      })}
      {JUMPS.map(([from, to]) => {
        const [x1, y1] = at(from)
        const [x2, y2] = at(to)
        if (to > from) {
          const len = Math.hypot(x2 - x1, y2 - y1)
          const dx = ((y1 - y2) / len) * 1.7
          const dy = ((x2 - x1) / len) * 1.7
          return (
            <g key={from} stroke="#8a5a2b" strokeWidth="0.8" strokeLinecap="round" opacity="0.85">
              <path d={`M${x1 + dx} ${y1 + dy}L${x2 + dx} ${y2 + dy}M${x1 - dx} ${y1 - dy}L${x2 - dx} ${y2 - dy}`} />
              {Array.from({ length: Math.floor(len / 4) }, (_, k) => {
                const f = (k + 0.7) / Math.floor(len / 4)
                const x = x1 + (x2 - x1) * f
                const y = y1 + (y2 - y1) * f
                return <path key={k} d={`M${x + dx} ${y + dy}L${x - dx} ${y - dy}`} />
              })}
            </g>
          )
        }
        const mx = (x1 + x2) / 2
        const my = (y1 + y2) / 2
        const color = from % 2 ? '#2f9e6e' : '#8b5fbf'
        return (
          <g key={from} opacity="0.85">
            <path d={`M${x1} ${y1}Q${mx + 9} ${(y1 + my) / 2} ${mx} ${my}T${x2} ${y2}`} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx={x1} cy={y1} r="2.2" fill={color} />
            <circle cx={x1 - 0.7} cy={y1 - 0.5} r="0.5" fill="#fff" />
            <circle cx={x1 + 0.7} cy={y1 - 0.5} r="0.5" fill="#fff" />
          </g>
        )
      })}
      {state.players.map((p, i) => {
        if (p.out) return null
        // petak 0 (belum jalan) digambar di petak 1
        const [x, y] = at(Math.max(1, p.pos))
        return <circle key={i} r="2.4" fill={LADDER_COLORS[i]} stroke="#fff" strokeWidth="0.7" className="transition-transform duration-700" style={{ transform: `translate(${x + (i % 2 ? 2 : -2)}px, ${y + (i > 1 ? 2.3 : -0.3)}px)` }} />
      })}
    </svg>
  )
}
