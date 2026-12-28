import { PayCoins, type Point } from './PayCoins'
import { payments, type Payment, type Side, type Snapshot } from './payments'
import { Coffee, Flag, Gift, HandHeart, Landmark, Lock, Siren } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export interface Player { name: string; pos: number; money: number; jail: boolean; tries?: number; out: boolean; from?: number }

const CITIES = ['Kupang', 'Ambon', 'Jayapura', 'Kendari', 'Palu', 'Manado', 'Mataram', 'Pontianak', 'Samarinda', 'Banjarmasin', 'Jambi', 'Padang', 'Pekanbaru', 'Palembang', 'Lampung', 'Makassar', 'Medan', 'Aceh', 'Batam', 'Bengkulu', 'Serang', 'Bogor', 'Malang', 'Solo', 'Yogyakarta', 'Semarang', 'Denpasar', 'Bandung', 'Surabaya']
export const SPECIAL: Record<number, { name: string; info: string; Icon: typeof Flag }> = {
  0: { name: 'Start', info: 'Lewat sini dapat 200', Icon: Flag },
  4: { name: 'Pajak', info: 'Bayar 100', Icon: Landmark },
  7: { name: 'Kartu', info: 'Rezeki atau apes, 50 sampai 150', Icon: Gift },
  10: { name: 'Penjara', info: 'Tahanan bebas dengan dadu 12, bayar 500, atau otomatis setelah 3 kali gagal', Icon: Lock },
  17: { name: 'Kartu', info: 'Rezeki atau apes, 50 sampai 150', Icon: Gift },
  20: { name: 'Warung', info: 'Istirahat, tidak bayar apa-apa', Icon: Coffee },
  24: { name: 'Pajak', info: 'Bayar 100', Icon: Landmark },
  27: { name: 'Kartu', info: 'Rezeki atau apes, 50 sampai 150', Icon: Gift },
  30: { name: 'Razia', info: 'Masuk penjara', Icon: Siren },
  35: { name: 'Kartu', info: 'Rezeki atau apes, 50 sampai 150', Icon: Gift },
  39: { name: 'Dindin Bersedekah', info: 'Berhenti di sini dapat 300', Icon: HandHeart },
}
export const NAMES: string[] = []
for (let i = 0, c = 0; i < 40; i++) NAMES.push(SPECIAL[i]?.name ?? CITIES[c++]!)
export const COLORS = ['#e5484d', '#3b82f6', '#22a06b', '#a855f7']
export const priceOf = (i: number) => 60 + i * 10
// Tema "Negeri Ceria": warna isi dan bingkai tiap petak.
// Wilayah bonus sewa (sama dengan supabase/043): tiap warna 3-4 kota.
export const REGIONS = [[1, 2, 3], [5, 6, 8, 9], [11, 12, 13, 14], [15, 16, 18, 19], [21, 22, 23], [25, 26, 28, 29], [31, 32, 33, 34], [36, 37, 38]]
const REGION_LOOK = [['#ffedd1', '#f0a53a'], ['#ffe0dc', '#e8564a'], ['#d6f5ee', '#1f9e88'], ['#dbeafe', '#3f7fe0'], ['#fde0ee', '#e0559a'], ['#eee3fd', '#8b5cd6'], ['#e8f6cf', '#72a82c'], ['#efe3d6', '#9a6b43']]
const SPECIAL_LOOK: Record<string, [string, string]> = {
  Start: ['#ffe0e0', '#e5676b'], Pajak: ['#e9e2fb', '#8f75d6'], Kartu: ['#fff1b8', '#e0ab12'], Penjara: ['#e2e8f0', '#7c8ca3'],
  Warung: ['#d9ecff', '#4a93d9'], Razia: ['#ffdccc', '#e9773f'], 'Dindin Bersedekah': ['#dcf5d8', '#4fae55'],
}
// 40 petak mengelilingi grid: 11x11 (persegi) atau 9x13 (HP berdiri, petaknya lebih besar)
function cell(i: number, cols: number, rows: number): [number, number] {
  const a = cols - 1
  const b = rows - 1
  if (i < a) return [rows, cols - i]
  if (i < a + b) return [rows - (i - a), 1]
  if (i < 2 * a + b) return [1, 1 + i - a - b]
  return [1 + i - 2 * a - b, cols]
}
const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]

// Empat posisi bangunan di sekeliling petak: rumah (level 1-4), hotel (5-8), atau kota (9-12).
const HOUSES = ['left-[0.1em] top-[0.65em]', 'right-[0.1em] top-[0.65em]', 'right-[0.1em] bottom-[0.15em]', 'left-[0.1em] bottom-[0.15em]']

function House({ color, delay, className }: { color: string; delay: number; className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`pointer-events-none absolute size-[1.35em] motion-safe:animate-[build_.7s_cubic-bezier(.3,1.6,.5,1)_both] ${className}`} style={{ animationDelay: `${delay}s` }}>
      <path d="M12 2 1 11h3v11h16V11h3z" fill={color} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <path d="M10 22v-7h4v7z" fill="#fff" />
    </svg>
  )
}

// Hotel: gedung bertingkat, supaya jelas beda dari rumah.
function Hotel({ color, className }: { color: string; className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`pointer-events-none absolute size-[1.5em] motion-safe:animate-[build_.7s_cubic-bezier(.3,1.6,.5,1)_both] ${className}`}>
      <path d="M4 23V4h3V1h10v3h3v19z" fill={color} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8 7h2v2H8zm6 0h2v2h-2zm-6 5h2v2H8zm6 0h2v2h-2zm-4 11v-5h4v5z" fill="#fff" />
    </svg>
  )
}

// Lempar ke atas, berputar, jatuh, lalu memantul dua kali. Lamanya 2,2 detik.
const TOSS = '@keyframes toss{0%{transform:none}22%{transform:translateY(-1.8em) rotate(260deg) scale(1.25)}45%{transform:translateY(0) rotate(520deg)}60%{transform:translateY(-.7em) rotate(620deg) scale(1.08)}75%{transform:translateY(0) rotate(700deg)}85%{transform:translateY(-.2em) rotate(712deg)}100%{transform:rotate(720deg)}}@media (prefers-reduced-motion:reduce){@keyframes toss{to{transform:none}}}'

export function Die({ value: final, rolling }: { value: number; rolling: boolean }) {
  const [face, setFace] = useState(final)
  useEffect(() => {
    if (!rolling) return
    let id = 0
    let wait = 70
    const spin = () => {
      setFace(1 + Math.floor(Math.random() * 6))
      wait = Math.min(300, wait * 1.11) // makin lama makin pelan
      id = window.setTimeout(spin, wait)
    }
    spin()
    return () => clearTimeout(id)
  }, [rolling])
  const value = rolling ? face : final
  return (
    <>
    <style>{TOSS}</style>
    <span role="img" aria-label={rolling ? 'Dadu berputar' : `Dadu ${value}`} className="grid grid-cols-3 grid-rows-3 rounded-[22%] bg-white p-[0.35em] shadow-[0_0.3em_0_#b9c4cc] " style={{ width: '3.6em', height: '3.6em', animation: rolling ? 'toss 2.2s cubic-bezier(.3,.6,.4,1) both' : undefined }}>
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={`m-auto size-[0.65em] rounded-full ${PIPS[value]?.includes(i) ? 'bg-[#10262f]' : ''}`} />)}
    </span>
    </>
  )
}

export function Pawn({ color, letter, className = '' }: { color: string; letter?: string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 42" className={className}>
      <path d="M16 15c-6 0-6 4-4 6-1 7-4 11-6 13h20c-2-2-5-6-6-13 2-2 2-6-4-6z" fill={color} stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="3" y="33" width="26" height="7" rx="3.5" fill={color} stroke="#fff" strokeWidth="2.5" />
      <circle cx="16" cy="10" r="8.5" fill={color} stroke="#fff" strokeWidth="2.5" />
      <circle cx="13" cy="7.5" r="2.4" fill="#fff" opacity="0.55" />
      {letter && <text x="16" y="30" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">{letter}</text>}
    </svg>
  )
}

// Pemandangan tengah papan: langit, matahari, awan, bukit, dan rumah-rumah kota.
function Scenery() {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 size-full">
      <rect width="200" height="200" fill="#bfe6fb" />
      <circle cx="166" cy="30" r="15" fill="#ffd54a" />
      <circle cx="166" cy="30" r="21" fill="none" stroke="#ffd54a" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" />
      {[[30, 34, 1], [112, 18, 0.7], [62, 72, 0.55]].map(([x, y, k]) => (
        <path key={x} transform={`translate(${x} ${y}) scale(${k})`} d="M-22 8a10 10 0 0 1 6-18 15 15 0 0 1 28-3 11 11 0 0 1 10 21z" fill="#fff" />
      ))}
      <path d="M0 160Q50 128 104 158T200 148V200H0z" fill="#a6da7a" />
      {[[22, 150, '#f58a8a'], [44, 154, '#ffd54a'], [146, 150, '#b79cf0'], [170, 146, '#5ec8c0']].map(([x, y, c]) => (
        <g key={String(x)} transform={`translate(${x} ${y})`}>
          <rect width="17" height="17" fill="#fff" />
          <path d="M-3 1 8.5-10 20 1z" fill={String(c)} />
          <rect x="6" y="8" width="5" height="9" rx="1" fill={String(c)} />
        </g>
      ))}
      <path d="M0 178Q60 156 120 176T200 172V200H0z" fill="#86c95f" />
    </svg>
  )
}

/** Pion berjalan satu petak demi satu petak menuju posisi sebenarnya. */
function useWalk(players: Player[]) {
  const [shown, setShown] = useState(() => players.map((p) => p.pos))
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = setInterval(() => setShown((old) => {
      const next = players.map((p, n) => {
        const at = old[n] ?? p.pos
        return at === p.pos ? at : still || p.jail ? p.pos : (at + 1) % 40
      })
      return next.length === old.length && next.every((v, n) => v === old[n]) ? old : next
    }), 220)
    return () => clearInterval(id)
  }, [players])
  return shown
}

/** Antrean transaksi untuk animasi koin: satu lemparan bisa berisi dua (mis. lewat Start lalu bayar sewa). */
function usePayments(now: Snapshot) {
  const [queue, setQueue] = useState<(Payment & { id: number })[]>([])
  const prev = useRef(now)
  const next = useRef(0)
  const { msg, turn, players, owner, dice } = now
  useEffect(() => {
    const found = payments(prev.current, { msg, turn, players, owner, dice }).map((p) => ({ ...p, id: ++next.current }))
    prev.current = { msg, turn, players, owner, dice }
    if (found.length) setQueue((q) => [...q, ...found].slice(-3))
  }, [msg, turn, players, owner, dice])
  return [queue[0], () => setQueue((q) => q.slice(1))] as const
}

// Kota: deretan gedung pencakar langit.
function City({ color, className }: { color: string; className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`pointer-events-none absolute size-[1.5em] motion-safe:animate-[build_.7s_cubic-bezier(.3,1.6,.5,1)_both] ${className}`}>
      <path d="M1 23V11h6V5h3V1h4v4h3v10h6v8z" fill={color} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <path d="M3 14h2v2H3zm0 4h2v2H3zm7-10h4v2h-4zm0 4h4v2h-4zm0 4h4v2h-4zm9 2h2v2h-2z" fill="#ffd966" />
    </svg>
  )
}

interface Props {
  players: Player[]
  owner: Record<string, number>
  level?: Record<string, number>
  turn: number
  size: number
  jackpot?: number
  fx?: { type: 'banjir' | 'festival' | 'diskon'; cells: number[] }
  dice?: number[]
  rolling: boolean
  round: number
  picked: number | null
  onPick: (i: number) => void
  msg?: string // pesan terakhir dari server, dipakai untuk animasi koin sewa
  deadline?: number // batas waktu sesi turnamen (detik epoch)
  pausedAt?: number // saat admin menjeda; hitung mundur berhenti di sini
  tall?: boolean // susunan tegak untuk HP; size = lebar papan
  wideHeight?: number // HP miring: papan melebar, size = lebar, ini tingginya
  onRoll?: () => void // diisi saat giliran kamu: dadu di tengah bisa diketuk
}

function TimeLeft({ until, at }: { until: number; at?: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const left = Math.max(0, Math.ceil(until - (at ?? now / 1000)))
  return <p role="timer" className="text-[1.4em] font-medium tabular-nums">⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
}

export function Board({ players, owner, level, turn, size, dice, rolling, round, picked, onPick, deadline, pausedAt, tall, wideHeight, onRoll, msg = '', fx, jackpot }: Props) {
  const shown = useWalk(players)
  const [pay, donePay] = usePayments({ msg, turn, players, owner, dice })
  // Titik tengah petak dalam piksel, mengikuti padding 0.5em dan jarak 0.2em pada grid.
  const cols = tall ? 9 : 11
  const rows = tall ? 13 : 11
  const wide = !!wideHeight
  const em = wide ? Math.min(size / 66, wideHeight / 43) : tall ? size / 9.62 / 4.2 : size / 58
  const side = (size - em * (1 + (cols - 1) * 0.2)) / cols // lebar petak
  const tileH = wideHeight ? (wideHeight - em * (1 + (rows - 1) * 0.2)) / rows : side
  const height = wideHeight ?? rows * side + em * (1 + (rows - 1) * 0.2)
  const center = (line: number, length = side) => em * 0.5 + (line - 1) * (length + em * 0.2) + length / 2
  const diceRow = <span className={`flex gap-[1em] ${wide ? 'text-[1.4em]' : ''}`}>{(dice ?? [1, 1]).map((d, i) => <Die key={i} value={d} rolling={rolling} />)}</span>
  return (
    <div className="relative mx-auto grid gap-[0.2em] rounded-[1.6em] bg-[#fff8ec] p-[0.5em] shadow-xl ring-[0.35em] ring-[#7cc7ee]" style={{ width: size, height, fontSize: em, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
      <style>{'@keyframes pop{from{transform:scale(.8);opacity:0}}@keyframes build{from{transform:translateY(-1.5em) scale(0);opacity:0}}@keyframes stroll{0%,100%{transform:translateX(-18%) rotate(-5deg)}25%,75%{transform:translate(0,-6%)}50%{transform:translateX(18%) rotate(5deg)}}@keyframes hop{40%{transform:translateY(-45%) scale(1.08)}80%{transform:translateY(0) scale(1.08,.9)}}'}</style>
      {NAMES.map((label, i) => {
        const [row, col] = cell(i, cols, rows)
        const special = SPECIAL[i]
        const own = owner[i]
        const [fill, edge] = special ? SPECIAL_LOOK[special.name]! : REGION_LOOK[REGIONS.findIndex((r) => r.includes(i))]!
        const standing = players.filter((p, n) => !p.out && (shown[n] ?? p.pos) === i).map((p) => p.name)
        const left = players.map((p, n) => ({ p, n })).filter(({ p }) => !p.out && p.from === i && p.pos !== i)
        return (
          <button key={i} type="button" onClick={() => onPick(i)} aria-label={`${label}${own === undefined ? '' : `, milik ${players[own]?.name}`}${standing.map((n) => `, di sini ${n}`).join('')}${left.map(({ p }) => `, asal ${p.name}`).join('')}`}
            className={`relative flex min-h-0 min-w-0 flex-col ${wide && standing.length ? 'items-start justify-center pl-[0.2em]' : `items-center ${standing.length ? 'justify-start pt-[0.3em]' : 'justify-center'}`} overflow-hidden rounded-[0.7em] border-[0.16em] leading-none text-[#1d2b45] ${picked === i ? 'outline-3 outline-[#1d2b45]' : ''}`}
            style={{ gridRow: row, gridColumn: col, borderColor: own === undefined ? edge : COLORS[own], background: own === undefined ? fill : `color-mix(in srgb, ${COLORS[own]} 30%, #fff)` }}>
            {special ? !standing.length && <special.Icon style={{ width: '1.8em', height: '1.8em', color: edge }} /> : <span className="absolute inset-x-0 top-0 h-[0.55em]" style={{ background: edge }} />}
            <span className={`mt-[0.3em] max-w-full px-[0.1em] font-medium ${i === 39 ? 'text-center' : 'truncate'}`} style={{ fontSize: i === 39 ? '0.7em' : label.length > 8 ? '0.78em' : '0.95em' }}>{label}</span>
            {!special && <span className="mt-[0.2em] text-[0.8em] opacity-70">{priceOf(i)}</span>}
            {own !== undefined && ((level?.[i] ?? 1) < 5
              ? HOUSES.slice(0, level?.[i] ?? 1).map((pos, h) => <House key={`${own}-${h}`} color={COLORS[own]!} delay={0} className={pos} />)
              : (level?.[i] ?? 5) < 9
                ? HOUSES.slice(0, (level?.[i] ?? 5) - 4).map((pos, h) => <Hotel key={`${own}-h${h}`} color={COLORS[own]!} className={pos} />)
                : HOUSES.slice(0, (level?.[i] ?? 9) - 8).map((pos, h) => <City key={`${own}-k${h}`} color={COLORS[own]!} className={pos} />))}
            {left.map(({ n }, k) => <span key={n} aria-hidden="true" className="pointer-events-none absolute rounded-[0.5em] border-[0.22em] border-dashed" style={{ inset: `${k * 0.25}em`, borderColor: COLORS[n] }} />)}
            {left.length > 0 && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex justify-center gap-[0.1em]">
                {left.map(({ p, n }) => (
                  <span key={n} className="flex size-[1.4em] items-center justify-center rounded-full border-[0.16em] border-dashed bg-white text-[0.85em] font-medium leading-none" style={{ borderColor: COLORS[n], color: COLORS[n] }}>{p.name[0]?.toUpperCase()}</span>
                ))}
              </span>
            )}
            {fx?.cells.includes(i) && <span aria-hidden="true" className="ev-cell" data-type={fx.type}><i>{fx.type === 'banjir' ? '🌊' : fx.type === 'festival' ? '🎉' : '🏷️'}</i></span>}
          </button>
        )
      })}
      <div className="relative flex flex-col items-center justify-center gap-[0.8em] overflow-hidden rounded-[1.4em] p-[1em] text-center text-[#1d2b45]" style={{ gridRow: `2 / ${rows}`, gridColumn: `2 / ${cols}` }}>
        <Scenery />
        <div className={`relative flex flex-col items-center ${wide ? 'gap-[0.5em]' : 'gap-[0.8em]'}`}>
        <p className="rounded-full bg-white px-[0.8em] py-[0.25em] text-[2.2em] font-medium leading-none shadow-[0_0.18em_0_#f0a53a]">Juragan Kota</p>
        <p className="rounded-full bg-white/85 px-[0.9em] font-medium">Putaran {round}</p>
        {!!jackpot && <p className="rounded-full bg-[#ffd966] px-[0.9em] font-medium text-[#10262f]">💰 Jackpot {jackpot}</p>}
        {deadline && <TimeLeft until={deadline} at={pausedAt} />}
        {onRoll ? (
          <button type="button" onClick={onRoll} aria-label="Lempar dadu" className="flex flex-col items-center gap-[0.5em] rounded-[1em] bg-white/70 p-[0.6em] ring-[0.2em] ring-[#f0a53a] active:scale-95">
            {diceRow}
            <span className="font-medium">Ketuk dadu untuk melempar</span>
          </button>
        ) : diceRow}
        {rolling && <p className="max-w-full rounded-[0.8em] bg-white/85 px-[0.9em] py-[0.5em] text-[1.1em]">Dadu sedang berputar…</p>}
        </div>
      </div>
      {/* koin baru keluar setelah pion pelaku sampai di petaknya */}
      {pay && players[pay.actor] && shown[pay.actor] === players[pay.actor]!.pos && (() => {
        const spot = (side: Side): Point => {
          if (side.player === undefined) return [size / 2, height * 0.8] // kotak Bank/Pajak/dll di bawah tengah papan
          const [row, col] = cell(shown[side.player] ?? players[side.player]!.pos, cols, rows)
          return [center(col), center(row, tileH)]
        }
        const between = !!pay.from.label || !!pay.to.label
        return <PayCoins key={pay.id} from={spot(pay.from)} mid={[size / 2, height * (between ? 0.58 : 0.74)]} to={spot(pay.to)} fromLabel={pay.from.label} toLabel={pay.to.label} amount={pay.amount} coin={Math.max(18, side * 0.55)} onDone={donePay} />
      })()}
      {/* Pion di lapisan sendiri supaya bisa meluncur antar petak */}
      {players.map((p, n) => {
        if (p.out) return null
        const at = shown[n] ?? p.pos
        const [row, col] = cell(at, cols, rows)
        const mates = players.map((q, k) => ({ q, k })).filter(({ q, k }) => !q.out && (shown[k] ?? q.pos) === at).map(({ k }) => k)
        // Sendirian: berdiri di titik yang berbeda tiap petak dan warna. Beramai-ramai: berjajar zig-zag.
        const spot = mates.indexOf(n) - (mates.length - 1) / 2
        const shift = (mates.length === 1 ? ((at * 7 + n * 3) % 5 - 2) * 0.1 : spot * 0.23) * side
        const lift = (mates.length === 1 ? (at + n) % 3 * 0.025 : mates.indexOf(n) % 2 * 0.06) * side
        // petak lebar (HP miring): pion di sisi kanan supaya tulisan tetap terbaca
        const w = wide ? tileH * 0.5 : side * (mates.length > 2 ? 0.26 : 0.34)
        const h = w * 42 / 32
        const x = wide ? center(col) + side / 2 - w - 1 - mates.indexOf(n) * w * 0.55 : center(col) + shift - w / 2
        const y = wide ? center(row, tileH) + tileH / 2 - h - 1 : center(row) + side * 0.5 - h - lift
        return (
          <span key={n} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 motion-safe:transition-transform motion-safe:duration-200" style={{ width: w, height: h, zIndex: n === turn ? 20 : 10, transform: `translate(${x}px, ${y}px)` }}>
            {n === turn && <span className="absolute inset-x-[-12%] bottom-[-8%] h-[30%] rounded-[50%] border-2 border-white motion-safe:animate-ping" style={{ background: `${COLORS[n]}66` }} />}
            {/* jalan-jalan kecil di dalam petak selagi menunggu */}
            <span className={`relative block size-full ${wide ? '' : 'motion-safe:animate-[stroll_3.6s_ease-in-out_infinite]'}`} style={{ animationDelay: `${n * -0.9}s` }}>
              <span key={at} className="block size-full drop-shadow-md motion-safe:animate-[hop_.22s_ease-out]">
                <Pawn color={COLORS[n]!} letter={p.name[0]?.toUpperCase()} className="size-full" />
              </span>
            </span>
          </span>
        )
      })}
    </div>
  )
}
