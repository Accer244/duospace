import { Check, Copy, Crown, Dices, Link2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { COLORS, Die } from '@/components/monopoly/Board'
import { playDice, unlockSound } from '@/lib/diceSound'
import { getSupabase } from '@/lib/supabase'

interface Item { n: number; who: number; emoji?: string; dice?: [number, number] }
interface State { away?: number[]; feed: Item[]; scores: Record<string, { total: number; rolls: number; best: number }> }

const EMOJI = ['👋', '🔥', '😂', '😎', '🎉', '😱']
const TIPS = [
  'Lewat Start dapat 200. Jangan takut keliling.',
  'Berhenti di Dindin Bersedekah dapat 300.',
  'Kota yang jauh dari Start lebih mahal, sewanya juga.',
  'Sisakan uang tunai untuk bayar sewa dan pajak.',
  'Di penjara bisa bebas dengan dadu 12 atau bayar 500.',
  'Pemenang tiap sesi maju sampai tersisa satu juara.',
]

const CHESS_TIPS = [
  'Kalau rajamu kena skak, hanya raja yang boleh jalan.',
  'Kuasai petak tengah di awal permainan.',
  'Keluarkan kuda dan gajah sebelum menyerang.',
  'Rokade lebih awal supaya raja aman.',
  'Pemenang tiap pertandingan maju sampai tersisa satu juara.',
]

export function Lobby({ game, code, token, players, me, status, locked, max = 32, onKick }: { game?: string; code: string; token: string; players: string[]; me: number | null; status: string; locked?: boolean; max?: number; onKick?: (i: number) => void }) {
  const [state, setState] = useState<State | null>(null)
  const [off, setOff] = useState('')
  const [copied, setCopied] = useState('')
  const [tip, setTip] = useState(0)
  const [rolling, setRolling] = useState(false)
  const [dice, setDice] = useState<[number, number]>([6, 6])
  const [cool, setCool] = useState(false)
  const [floats, setFloats] = useState<Item[]>([])
  const seen = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const call = useCallback(async (action: string, arg?: string) => {
    const client = getSupabase()
    if (!client) return
    const { data, error } = await client.rpc('tournament_lobby', { p_action: action, p_code: code, p_token: token, p_arg: arg ?? null })
    if (error) return setOff(error.code === 'PGRST202' ? 'Reaksi dan dadu aktif setelah supabase/033_lobi_turnamen.sql dijalankan' : '')
    if (data.error) return
    const next = data as State
    setOff(''); setState(next)
    const last = next.feed.at(-1)?.n ?? 0
    const before = seen.current
    seen.current = Math.max(before ?? 0, last)
    // kejadian sebelum lobi dibuka tidak diputar ulang
    const fresh = before === null ? [] : next.feed.filter((f) => f.n > before && f.emoji)
    if (fresh.length) {
      setFloats((old) => [...old, ...fresh])
      later(() => setFloats((old) => old.filter((f) => !fresh.includes(f))), 2600)
    }
    return next
  }, [code, token])

  useEffect(() => {
    void call('state')
    const id = setInterval(() => { if (!document.hidden) void call('state') }, 2000)
    const tips = setInterval(() => setTip((t) => t + 1), 6000)
    return () => { clearInterval(id); clearInterval(tips) }
  }, [call])

  async function roll() {
    setCool(true); setRolling(true)
    unlockSound(); playDice()
    later(() => setCool(false), 3500)
    const res = await call('roll')
    later(() => {
      setRolling(false)
      const mine = res?.feed.filter((f) => f.who === me && f.dice).at(-1)?.dice
      if (mine) setDice(mine)
    }, 2200)
  }
  async function copy(what: 'kode' | 'tautan') {
    const text = what === 'kode' ? code : `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/game?kode=${code}`
    try { await navigator.clipboard.writeText(text); setCopied(what); later(() => setCopied(''), 2000) } catch { window.prompt('Salin:', text) }
  }

  const name = (i: number) => (i < 0 ? 'Admin' : players[i] ?? 'Pemain')
  const rank = Object.entries(state?.scores ?? {}).sort((x, y) => y[1].total - x[1].total || y[1].best - x[1].best)
  const leader = rank.length ? Number(rank[0]![0]) : null
  const feed = [...(state?.feed ?? [])].reverse().slice(0, 4)
  const small = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 text-sm font-medium'

  return (
    <div className="flex flex-col gap-3">
      <section className="relative overflow-hidden rounded-[24px] bg-[#10323d] p-5 text-center text-white">
        <p className="text-sm text-white/80">{status === 'wait' ? 'Kode turnamen' : 'Ruang tunggu'}</p>
        <p aria-label={`Kode ${code.split('').join(' ')}`} className="my-2 flex justify-center gap-1.5">
          {code.split('').map((ch, i) => <span key={i} aria-hidden="true" className="lobby-tile grid h-14 w-11 place-items-center rounded-xl bg-white text-3xl font-medium text-[#10262f] shadow-[0_4px_0_#9fb6c0]" style={{ animationDelay: `${i * 90}ms` }}>{ch}</span>)}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <button className={small} onClick={() => void copy('kode')}>{copied === 'kode' ? <Check size={16} /> : <Copy size={16} />}{copied === 'kode' ? 'Tersalin' : 'Salin kode'}</button>
          <button className={small} onClick={() => void copy('tautan')}>{copied === 'tautan' ? <Check size={16} /> : <Link2 size={16} />}{copied === 'tautan' ? 'Tersalin' : 'Salin tautan'}</button>
        </div>
        <p role="status" className="mt-3 text-sm">
          {players.length} dari {max} pemain{status === 'wait' && players.length >= 2 ? ` · ${game === 'catur' ? `${Math.floor(players.length / 2)} pertandingan` : `${Math.ceil(players.length / 4)} sesi`}` : ''}
          {status === 'wait' && <> · {players.length < 2 ? 'butuh minimal 2 pemain' : 'menunggu admin memulai'}<span aria-hidden="true" className="lobby-dots"><i>.</i><i>.</i><i>.</i></span></>}
        </p>
        {status === 'wait' && locked && <p className="mt-2 text-sm font-medium text-[#ffd966]">🔒 Room dikunci, tidak menerima pemain baru</p>}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {floats.map((f) => (
            <span key={f.n} className="lobby-float absolute bottom-2 flex flex-col items-center" style={{ left: `${8 + ((f.n * 37) % 80)}%` }}>
              <span className="text-4xl">{f.emoji}</span>
              <span className="rounded-full bg-black/50 px-2 text-xs">{name(f.who)}</span>
            </span>
          ))}
        </div>
      </section>

      <ul aria-label="Pemain di lobi" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {players.map((p, i) => (
          <li key={i} className={`lobby-tile flex items-center gap-2 rounded-2xl border bg-surface p-2 ${i === me ? 'border-sky-deep border-2' : 'border-line'}`}>
            <span className="lobby-bob grid size-10 shrink-0 place-items-center rounded-full text-base font-medium text-white" style={{ background: COLORS[i % 4], animationDelay: `${(i % 6) * -0.4}s` }}>{p.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{p}{i === me ? ' (kamu)' : ''}</span>
              {state?.away?.includes(i) && <span className="block text-xs text-ink-soft">tidak aktif</span>}
            </span>
            {leader === i && <Crown size={18} className="shrink-0 text-[#d99a00]" aria-label="Pemimpin dadu" />}
            {onKick && <button className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-soft" aria-label={`Keluarkan ${p}`} onClick={() => onKick(i)}><X size={18} /></button>}
          </li>
        ))}
        {status === 'wait' && !locked && players.length < max && <li className="grid min-h-14 place-items-center rounded-2xl border border-dashed border-line text-sm text-ink-soft">Kursi kosong</li>}
      </ul>

      {off ? <p className="text-sm text-ink-soft">{off}</p> : (
        <>
          <div role="group" aria-label="Kirim reaksi" className="grid grid-cols-6 gap-2">
            {EMOJI.map((e) => <button key={e} className="min-h-12 rounded-xl border border-line bg-surface text-2xl transition-transform active:scale-90" onClick={() => void call('react', e)}>{e}</button>)}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <section className="flex flex-col items-center gap-3 rounded-[20px] border border-line bg-surface p-4">
              <h2 className="self-start font-medium">Adu dadu</h2>
              {me === null ? <p className="text-sm text-ink-soft">Pemain sedang adu dadu. Admin cukup memantau.</p> : (
                <>
                  <div className="flex gap-4 py-2 text-base"><Die value={dice[0]} rolling={rolling} /><Die value={dice[1]} rolling={rolling} /></div>
                  <button className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-deep font-medium text-on-accent disabled:opacity-50" disabled={cool} onClick={() => void roll()}><Dices size={18} />Lempar dadu</button>
                  <p className="text-xs text-ink-soft">Kumpulkan poin terbanyak. Hanya hiburan, tidak memengaruhi turnamen.</p>
                </>
              )}
            </section>
            <section className="flex flex-col gap-2 rounded-[20px] border border-line bg-surface p-4">
              <h2 className="font-medium">Papan skor dadu</h2>
              {!rank.length && <p className="text-sm text-ink-soft">Belum ada lemparan.</p>}
              <ol className="space-y-1 text-sm">
                {rank.slice(0, 5).map(([i, s], n) => (
                  <li key={i} className="flex justify-between gap-2"><span className="min-w-0 truncate">{n + 1}. {name(Number(i))}</span><span className="shrink-0 tabular-nums">{s.total} poin · terbaik {s.best}</span></li>
                ))}
              </ol>
              <ul aria-live="polite" className="mt-auto border-t border-line pt-2 text-xs text-ink-soft">
                {feed.map((f) => <li key={f.n}>{name(f.who)} {f.dice ? `melempar ${f.dice[0]} + ${f.dice[1]}` : f.emoji}</li>)}
              </ul>
            </section>
          </div>
        </>
      )}
      <p key={tip} className="lobby-tile rounded-xl bg-surface-2 p-3 text-center text-sm">Tips: {game === 'ular' ? 'Harus berhenti pas di petak 100, kelebihan angka mundur. Dapat angka 6 jalan lagi.' : (game === 'catur' ? CHESS_TIPS : TIPS)[tip % (game === 'catur' ? CHESS_TIPS : TIPS).length]}</p>
    </div>
  )
}
