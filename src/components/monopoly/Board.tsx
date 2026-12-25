import { Coffee, Flag, Gift, HandHeart, Landmark, Lock, Siren } from 'lucide-react'
import { useEffect, useState } from 'react'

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
// Warna pita wilayah, satu per sisi papan.
const BANDS = ['#f59e0b', '#14b8a6', '#ec4899', '#84cc16']
// 40 petak mengelilingi grid 11x11
const cell = (i: number): [number, number] => (i < 10 ? [11, 11 - i] : i < 20 ? [21 - i, 1] : i < 30 ? [1, i - 19] : [i - 29, 11])
const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]

// Empat posisi rumah (level 1-4) di sekeliling petak.
const HOUSES = ['left-[0.1em] top-[0.65em]', 'right-[0.1em] top-[0.65em]', 'right-[0.1em] bottom-[0.15em]', 'left-[0.1em] bottom-[0.15em]']

function House({ color, delay, className }: { color: string; delay: number; className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`pointer-events-none absolute size-[1.35em] motion-safe:animate-[build_.7s_cubic-bezier(.3,1.6,.5,1)_both] ${className}`} style={{ animationDelay: `${delay}s` }}>
      <path d="M12 2 1 11h3v11h16V11h3z" fill={color} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <path d="M10 22v-7h4v7z" fill="#fff" />
    </svg>
  )
}

export function Die({ value: final, rolling }: { value: number; rolling: boolean }) {
  const [face, setFace] = useState(final)
  useEffect(() => {
    if (!rolling) return
    let id = 0
    let wait = 80
    const spin = () => {
      setFace(1 + Math.floor(Math.random() * 6))
      wait = Math.min(450, wait * 1.03) // makin lama makin pelan
      id = window.setTimeout(spin, wait)
    }
    spin()
    return () => clearTimeout(id)
  }, [rolling])
  const value = rolling ? face : final
  return (
    <span role="img" aria-label={rolling ? 'Dadu berputar' : `Dadu ${value}`} className="grid grid-cols-3 grid-rows-3 rounded-[22%] bg-white p-[0.35em] shadow-[0_0.3em_0_#b9c4cc] " style={{ width: '3.6em', height: '3.6em', animation: rolling ? 'tumble 1s cubic-bezier(.4,.1,.6,.9) infinite' : undefined }}>
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={`m-auto size-[0.65em] rounded-full ${PIPS[value]?.includes(i) ? 'bg-[#10262f]' : ''}`} />)}
    </span>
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
    }), 140)
    return () => clearInterval(id)
  }, [players])
  return shown
}

interface Props {
  players: Player[]
  owner: Record<string, number>
  level?: Record<string, number>
  turn: number
  size: number
  dice?: number[]
  rolling: boolean
  round: number
  picked: number | null
  onPick: (i: number) => void
  deadline?: number // batas waktu sesi turnamen (detik epoch)
  pausedAt?: number // saat admin menjeda; hitung mundur berhenti di sini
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

export function Board({ players, owner, level, turn, size, dice, rolling, round, picked, onPick, deadline, pausedAt }: Props) {
  const shown = useWalk(players)
  return (
    <div className="relative mx-auto grid grid-cols-11 grid-rows-11 gap-[0.2em] rounded-[1.4em] bg-[#0b2e3a] p-[0.5em] shadow-xl" style={{ width: size, height: size, fontSize: size / 58 }}>
      <style>{'@keyframes tumble{25%{transform:translateY(-.7em) rotate(90deg)}50%{transform:rotate(180deg) scale(1.1)}75%{transform:translateY(-.4em) rotate(270deg)}to{transform:rotate(360deg)}}@keyframes pop{from{transform:scale(.8);opacity:0}}@keyframes build{from{transform:translateY(-1.5em) scale(0);opacity:0}}'}</style>
      {NAMES.map((label, i) => {
        const [row, col] = cell(i)
        const special = SPECIAL[i]
        const own = owner[i]
        const here = players.map((p, n) => ({ p, n })).filter(({ p, n }) => !p.out && (shown[n] ?? p.pos) === i)
        const left = players.map((p, n) => ({ p, n })).filter(({ p }) => !p.out && p.from === i && p.pos !== i)
        return (
          <button key={i} type="button" onClick={() => onPick(i)} aria-label={`${label}${own === undefined ? '' : `, milik ${players[own]?.name}`}${left.map(({ p }) => `, asal ${p.name}`).join('')}`}
            className={`relative flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden rounded-[0.55em] leading-none ${special ? 'bg-[#ffd966]' : 'bg-[#fdfaf2]'} text-[#10262f] ${picked === i ? 'outline-3 outline-white' : ''}`}
            style={{ gridRow: row, gridColumn: col, background: own === undefined ? undefined : `color-mix(in srgb, ${COLORS[own]} 28%, #fdfaf2)` }}>
            {special ? <special.Icon style={{ width: '1.8em', height: '1.8em' }} /> : <span className="absolute inset-x-0 top-0 h-[0.55em]" style={{ background: BANDS[Math.floor(i / 10)] }} />}
            <span className={`mt-[0.3em] max-w-full px-[0.1em] font-medium ${i === 39 ? 'text-center' : 'truncate'}`} style={{ fontSize: i === 39 ? '0.7em' : label.length > 8 ? '0.78em' : '0.95em' }}>{label}</span>
            {!special && <span className="mt-[0.2em] text-[0.8em] opacity-70">{priceOf(i)}</span>}
            {own !== undefined && HOUSES.slice(0, level?.[i] ?? 1).map((pos, h) => <House key={`${own}-${h}`} color={COLORS[own]!} delay={0} className={pos} />)}
            {left.map(({ n }, k) => <span key={n} aria-hidden="true" className="pointer-events-none absolute rounded-[0.5em] border-[0.22em] border-dashed" style={{ inset: `${k * 0.25}em`, borderColor: COLORS[n] }} />)}
            {left.length > 0 && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex justify-center gap-[0.1em]">
                {left.map(({ p, n }) => (
                  <span key={n} className="flex size-[1.4em] items-center justify-center rounded-full border-[0.16em] border-dashed bg-white text-[0.85em] font-medium leading-none" style={{ borderColor: COLORS[n], color: COLORS[n] }}>{p.name[0]?.toUpperCase()}</span>
                ))}
              </span>
            )}
            {here.length > 0 && (
              <span className="absolute inset-0 flex flex-wrap items-end justify-center gap-[0.1em] pb-[0.15em]">
                {here.map(({ p, n }) => (
                  <span key={n} className={`flex size-[1.5em] items-center justify-center rounded-full border-[0.15em] border-white text-[1em] font-medium text-white shadow-md ${n === turn ? 'motion-safe:animate-bounce' : ''}`} style={{ background: COLORS[n] }}>{p.name[0]?.toUpperCase()}</span>
                ))}
              </span>
            )}
          </button>
        )
      })}
      <div className="flex flex-col items-center justify-center gap-[0.8em] rounded-[1em] bg-[radial-gradient(circle,#1a6374,#0f4352)] p-[1em] text-center text-white" style={{ gridRow: '2 / 11', gridColumn: '2 / 11' }}>
        <p className="text-[2.2em] font-medium leading-none">Juragan Kota</p>
        <p className="opacity-75">Putaran {round}</p>
        {deadline && <TimeLeft until={deadline} at={pausedAt} />}
        <div className="flex gap-[1em]">
          {(dice ?? [1, 1]).map((d, i) => <Die key={i} value={d} rolling={rolling} />)}
        </div>
        {rolling && <p className="max-w-full rounded-[0.8em] bg-black/25 px-[0.9em] py-[0.5em] text-[1.1em]">Dadu sedang berputar…</p>}
      </div>
    </div>
  )
}
