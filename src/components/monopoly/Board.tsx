import { Coffee, Flag, Gift, Landmark, Lock, Siren } from 'lucide-react'
import { useEffect, useState } from 'react'

export interface Player { name: string; pos: number; money: number; jail: boolean; out: boolean }

const CITIES = ['Kupang', 'Ambon', 'Jayapura', 'Kendari', 'Palu', 'Manado', 'Mataram', 'Pontianak', 'Samarinda', 'Banjarmasin', 'Jambi', 'Padang', 'Pekanbaru', 'Palembang', 'Lampung', 'Makassar', 'Medan', 'Solo', 'Yogyakarta', 'Semarang']
export const SPECIAL: Record<number, { name: string; info: string; Icon: typeof Flag }> = {
  0: { name: 'Start', info: 'Lewat sini dapat 200', Icon: Flag },
  3: { name: 'Pajak', info: 'Bayar 100', Icon: Landmark },
  7: { name: 'Penjara', info: 'Sekadar lewat, kecuali sedang ditahan', Icon: Lock },
  10: { name: 'Kartu', info: 'Rezeki atau apes, 50 sampai 150', Icon: Gift },
  14: { name: 'Warung', info: 'Istirahat, tidak bayar apa-apa', Icon: Coffee },
  17: { name: 'Pajak', info: 'Bayar 100', Icon: Landmark },
  21: { name: 'Razia', info: 'Masuk penjara, lewati satu giliran', Icon: Siren },
  24: { name: 'Kartu', info: 'Rezeki atau apes, 50 sampai 150', Icon: Gift },
}
export const NAMES: string[] = []
for (let i = 0, c = 0; i < 28; i++) NAMES.push(SPECIAL[i]?.name ?? CITIES[c++]!)
export const COLORS = ['#e5484d', '#3b82f6', '#22a06b', '#a855f7']
export const priceOf = (i: number) => 60 + i * 10
// Warna pita wilayah, satu per sisi papan.
const BANDS = ['#f59e0b', '#14b8a6', '#ec4899', '#84cc16']
// 28 petak mengelilingi grid 8x8
const cell = (i: number): [number, number] => (i < 7 ? [8, 8 - i] : i < 14 ? [15 - i, 1] : i < 21 ? [1, i - 13] : [i - 20, 8])
const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]

export function Die({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`Dadu ${value}`} className="grid grid-cols-3 grid-rows-3 rounded-[22%] bg-white p-[0.35em] shadow-[0_0.3em_0_#b9c4cc] motion-safe:animate-[roll_.45s_ease-out]" style={{ width: '3.6em', height: '3.6em' }}>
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
        return at === p.pos ? at : still || p.jail ? p.pos : (at + 1) % 28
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
  turn: number
  size: number
  dice?: number[]
  round: number
  msg: string
  picked: number | null
  onPick: (i: number) => void
}

export function Board({ players, owner, turn, size, dice, round, msg, picked, onPick }: Props) {
  const shown = useWalk(players)
  return (
    <div className="relative mx-auto grid grid-cols-8 grid-rows-8 gap-[0.25em] rounded-[1.4em] bg-[#0b2e3a] p-[0.5em] shadow-xl" style={{ width: size, height: size, fontSize: size / 42 }}>
      <style>{'@keyframes roll{from{transform:rotate(-200deg) scale(.5)}}'}</style>
      {NAMES.map((label, i) => {
        const [row, col] = cell(i)
        const special = SPECIAL[i]
        const own = owner[i]
        const here = players.map((p, n) => ({ p, n })).filter(({ p, n }) => !p.out && (shown[n] ?? p.pos) === i)
        return (
          <button key={i} type="button" onClick={() => onPick(i)} aria-label={`${label}${own === undefined ? '' : `, milik ${players[own]?.name}`}`}
            className={`relative flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden rounded-[0.55em] leading-none ${special ? 'bg-[#ffd966]' : 'bg-[#fdfaf2]'} text-[#10262f] ${picked === i ? 'outline-3 outline-white' : ''}`}
            style={{ gridRow: row, gridColumn: col, background: own === undefined ? undefined : `color-mix(in srgb, ${COLORS[own]} 28%, #fdfaf2)` }}>
            {special ? <special.Icon style={{ width: '1.8em', height: '1.8em' }} /> : <span className="absolute inset-x-0 top-0 h-[0.55em]" style={{ background: BANDS[Math.floor(i / 7)] }} />}
            <span className="mt-[0.3em] max-w-full truncate px-[0.1em] font-medium" style={{ fontSize: label.length > 8 ? '0.78em' : '0.95em' }}>{label}</span>
            {!special && <span className="mt-[0.2em] text-[0.8em] opacity-70">{priceOf(i)}</span>}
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
      <div className="flex flex-col items-center justify-center gap-[0.8em] rounded-[1em] bg-[radial-gradient(circle,#1a6374,#0f4352)] p-[1em] text-center text-white" style={{ gridRow: '2 / 8', gridColumn: '2 / 8' }}>
        <p className="text-[2.2em] font-medium leading-none">Juragan Kota</p>
        <p className="opacity-75">Putaran {round} dari 20</p>
        <div key={`${round}-${turn}-${dice?.join()}`} className="flex gap-[1em]">
          {(dice ?? [1, 1]).map((d, i) => <Die key={i} value={d} />)}
        </div>
        <p aria-live="polite" className="max-w-full rounded-[0.8em] bg-black/25 px-[0.9em] py-[0.5em] text-[1.1em]">{msg}</p>
      </div>
    </div>
  )
}
