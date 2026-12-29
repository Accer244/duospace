import { MenuButton } from '@/components/game/MenuButton'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TournamentNotice } from '@/components/tournament/Announcement'
import { isMuted, setMuted, unlockSound, useLadderAnim } from '@/components/game/ladderFx'
import { Dice, LadderBoard, LADDER_COLORS, type LadderState } from '@/components/game/LadderBoard'
import { botRpc, createBotRoom, useBotTurn } from '@/lib/bots'
import { getSupabase } from '@/lib/supabase'
import { CODE_RE, normalizeCode } from '@/services/chessRoomService'

const KEY = 'duospace-ular'
interface Session { code: string; token: string; tour?: boolean; bots?: string[] }
interface Room { code: string; me: number; state: LadderState; tour?: boolean; block?: 'paused' | 'ended' | null }

const ERRORS: Record<string, string> = {
  not_found: 'Room tidak ditemukan', full: 'Room sudah penuh atau permainan sudah dimulai', name: 'Isi nama dulu', cannot: 'Belum bisa: butuh minimal 2 pemain',
  busy: 'Server sedang ramai', too_many: 'Terlalu banyak room, coba lagi nanti', paused: 'Turnamen sedang dijeda admin', ended: 'Pertandingan sudah selesai', not_your_turn: 'Bukan giliranmu',
}
const btn = 'min-h-11 rounded-xl border border-line bg-surface px-4 text-sm font-medium disabled:opacity-40'
const primary = 'min-h-14 rounded-2xl bg-gradient-to-b from-[#ffd966] to-[#f2a900] px-4 text-lg font-bold text-[#3d2600] shadow-[0_5px_0_#a86f00] active:translate-y-1 active:shadow-none disabled:opacity-60'
const wood = 'min-h-11 rounded-xl border border-white/30 bg-white/10 px-4 text-sm font-medium text-white'
const field = 'min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-base'

function load(): Session | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null } catch { return null }
}
function save(v: Session | null) {
  try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY) } catch { /* penyimpanan diblokir */ }
}

export function LadderPage() {
  const [session, setSession] = useState(load)
  const [room, setRoom] = useState<Room | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const fromTour = useRef(!!session?.tour)
  const changed = useRef({ key: '', at: 0 })
  const blocked = useRef(false)
  const fx = useLadderAnim(room?.state)
  const [quiet, setQuiet] = useState(isMuted)
  const [menu, setMenu] = useState(false)

  const call = useCallback(async (action: string, s: Session, who?: string) => {
    const client = getSupabase()
    if (!client) return setError('Mode online belum tersedia')
    const { data, error: err } = await client.rpc('ladder', { p_action: action, p_token: s.token, p_code: s.code || null, p_name: who ?? null })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/047_ular_tangga.sql' : 'Tidak bisa terhubung, mencoba lagi')
    if (data.error) {
      setError(ERRORS[data.error] ?? 'Permintaan ditolak')
      if (data.error === 'not_found') { save(null); setSession(null); setRoom(null) }
      return
    }
    setError('')
    if (action === 'leave') { save(null); setSession(null); setRoom(null); return }
    const next = { ...s, code: data.code as string }
    if (action === 'create' || action === 'join') { save(next); setSession(next) }
    setRoom(data as Room)
  }, [])

  useEffect(() => {
    if (!session) {
      if (fromTour.current) void navigate('/turnamen', { replace: true })
      return
    }
    const poll = () => {
      if (!document.hidden) void call(!blocked.current && Date.now() - changed.current.at > 21000 && changed.current.at ? 'auto' : 'state', session)
    }
    void call('state', session)
    const timer = setInterval(poll, 1500)
    return () => clearInterval(timer)
  }, [session, call, navigate])

  const s = room?.state
  const me = room?.me ?? 0
  const block = room?.block
  useEffect(() => { blocked.current = !!block }, [block])
  // jam diam: dipakai untuk melemparkan dadu pemain yang pergi
  useEffect(() => {
    const key = s?.phase === 'roll' && s.turn !== me ? `${s.turn}-${s.n ?? 0}` : ''
    if (key !== changed.current.key) changed.current = { key, at: key ? Date.now() : 0 }
  }, [s, me])

  const botSeat = session?.bots && !block && s?.phase === 'roll' && !fx.busy && s.turn > 0 ? s.turn : 0
  useBotTurn(botSeat ? `${botSeat}-${s!.n ?? 0}` : '', async () => {
    const token = session?.bots?.[botSeat - 1]
    if (!session || !token) return
    await botRpc('ladder', 'roll', token, session.code)
    await call('state', session)
  })

  async function solo(count: number) {
    unlockSound()
    setBusy(true)
    const next = await createBotRoom('ladder', crypto.randomUUID(), name.trim() || 'Kamu', count)
    if (next) { save(next); setSession(next) }
    else setError('Tidak bisa membuat permainan, coba lagi')
    setBusy(false)
  }
  async function leave() {
    for (const token of session?.bots ?? []) await botRpc('ladder', 'leave', token, session!.code)
    await act('leave')
  }

  async function act(action: string, who?: string, target = session) {
    if (!target) return
    unlockSound()
    setBusy(true)
    try { await call(action, target, who) } finally { setBusy(false) }
  }
  const enter = (action: 'create' | 'join') => void act(action, name.trim(), { code: action === 'join' ? code : '', token: crypto.randomUUID() })

  if (!session || !room || !s) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-3 p-4 text-ink">
        <h1 className="text-2xl font-medium">Ular Tangga</h1>
        {session ? <p role="status">{error || 'Memuat permainan…'}</p> : (
          <>
            <p className="text-sm text-ink-soft">2 sampai 4 pemain. Yang pertama berhenti pas di petak 100 menang; kelebihan angka dihitung mundur. Dapat angka 6 jalan lagi.</p>
            <input className={field} aria-label="Nama kamu" placeholder="Nama kamu" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
            <button className={primary} disabled={busy || !name.trim()} onClick={() => enter('create')}>Buat room</button>
            <p className="text-sm font-medium">Lawan komputer</p>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((n) => <button key={n} className={btn} disabled={busy} onClick={() => void solo(n)}>{n} lawan</button>)}
            </div>
            <input className={`${field} uppercase placeholder:normal-case`} aria-label="Kode room" placeholder="Kode room teman" value={code} onChange={(e) => setCode(normalizeCode(e.target.value))} />
            <button className={btn} disabled={busy || !name.trim() || !CODE_RE.test(code)} onClick={() => enter('join')}>Gabung room</button>
            {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          </>
        )}
        <Link className="min-h-11 content-center text-sm underline" to={fromTour.current ? '/turnamen' : '/game'}>{fromTour.current ? 'Kembali ke turnamen' : 'Kembali ke Game'}</Link>
      </main>
    )
  }

  const tour = !!room.tour
  // di luar giliran dadu (menunggu, selesai, dihentikan) menu selalu terbuka
  const forced = s.phase !== 'roll' || !!block
  const turnName = s.players[s.turn]?.name
  return (
    <main onPointerDown={unlockSound} className="flex min-h-dvh flex-col gap-2 bg-[radial-gradient(circle_at_50%_0,#2f7d5b,#0d3326_75%)] p-2 text-white landscape:flex-row landscape:items-start landscape:justify-center">
      {tour && <TournamentNotice low />}
      <div className="w-full max-w-[min(100%,calc(100dvh-1rem))] self-center p-1 portrait:max-w-[min(100%,calc(100dvh-17rem))] portrait:order-2 landscape:shrink landscape:self-start">
        <LadderBoard state={s} pos={fx.pos} gliding={fx.gliding} me={me} />
      </div>
      <ul aria-label="Pemain" className="grid grid-cols-2 gap-2 portrait:order-1 landscape:hidden">
        {s.players.map((p, i) => <PlayerCard key={i} i={i} state={s} me={me} name={p.name} pos={fx.pos[i] ?? p.pos} />)}
      </ul>
      <aside className="flex w-full flex-col gap-2 portrait:order-3 landscape:w-52 landscape:shrink-0 landscape:[@media(max-height:500px)]:gap-1">
        <ul aria-label="Pemain" className="hidden flex-col gap-1 landscape:flex">
          {s.players.map((p, i) => <PlayerCard key={i} i={i} state={s} me={me} name={p.name} pos={fx.pos[i] ?? p.pos} />)}
        </ul>
        {s.phase === 'wait' && (
          <>
            <p className="text-sm">Kode room <span className="text-2xl font-medium tracking-widest text-[#ffe49a]">{room.code}</span></p>
            {me === 0 ? <button className={primary} disabled={busy || s.players.length < 2} onClick={() => void act('start')}>Mulai ({s.players.length}/4)</button>
              : <p role="status" className="text-sm">Menunggu pembuat room memulai</p>}
          </>
        )}
        {(s.phase === 'roll' || (s.phase === 'end' && fx.busy)) && (
          <div className="flex items-center gap-3 pb-1">
            <Dice value={fx.face} rolling={fx.rolling} />
            <button className={`${primary} min-w-0 flex-1`} disabled={busy || fx.busy || !!block || s.turn !== me} onClick={() => void act('roll')}>
              {fx.busy ? 'Jalan…' : s.turn === me ? 'Lempar dadu' : `Giliran ${turnName}`}
            </button>
          </div>
        )}
        {s.phase === 'end' && !fx.busy && (
          <>
            <p role="status" className="rounded-2xl bg-[#ffd966] p-3 text-center text-lg font-bold text-[#10262f] motion-safe:animate-bounce">🏆 {s.winner === me ? 'Kamu menang!' : `${s.players[s.winner ?? 0]?.name} menang`}</p>
            {!tour && <button className={primary} disabled={busy} onClick={() => void act('rematch')}>Main lagi</button>}
          </>
        )}
        {block && <p role="status" className="rounded-2xl bg-[#ffd966] p-3 text-center font-medium text-[#10262f]">{block === 'paused' ? '⏸ Turnamen dijeda admin' : 'Pertandingan ini sudah dihentikan'}</p>}
        <p aria-live="polite" className="rounded-2xl bg-black/25 px-3 py-2 text-center text-sm landscape:[@media(max-height:500px)]:py-1 landscape:[@media(max-height:500px)]:text-xs">{fx.busy ? 'Dadu dilempar…' : s.msg}</p>
        {error && <p role="alert" className="text-sm text-[#ffd0d0]">{error}</p>}
        {!forced && <MenuButton open={menu} onClick={() => setMenu(!menu)} className={wood} />}
        {(menu || forced) && <div className="grid grid-cols-2 gap-2">
        <button type="button" className={wood} aria-pressed={!quiet} onClick={() => { unlockSound(); setMuted(!quiet); setQuiet(!quiet) }}>{quiet ? '🔇 Mati' : '🔊 Suara'}</button>
        {/* di turnamen tidak ada Keluar room: kembali saja, keluar lewat halaman turnamen */}
        {tour ? <Link className={`${wood} content-center text-center`} to="/turnamen" onClick={() => { if (s.phase === 'end' || block === 'ended') save(null) }}>← Turnamen</Link>
          : <button className={wood} onClick={() => { if (s.phase !== 'roll' || window.confirm('Keluar dari room?')) void leave() }}>Keluar room</button>}
        </div>}
      </aside>
    </main>
  )
}

function PlayerCard({ i, state, me, name, pos }: { i: number; state: LadderState; me: number; name: string; pos: number }) {
  return (
    <li className={`flex items-center gap-2 rounded-2xl border-2 px-2 py-1 text-sm landscape:[@media(max-height:500px)]:py-0 ${state.phase === 'roll' && state.turn === i ? 'border-[#ffd966] bg-[#ffd966]/25' : 'border-transparent bg-white/10'} ${state.players[i].out ? 'opacity-40' : ''}`}>
      <span className="grid size-7 shrink-0 landscape:[@media(max-height:500px)]:size-6 place-items-center rounded-full border-2 border-white font-bold" style={{ background: LADDER_COLORS[i] }}>{name.slice(0, 1).toUpperCase()}</span>
      <span className="min-w-0 flex-1 truncate font-medium">{name}{i === me ? ' (kamu)' : ''}</span>
      <span className="tabular-nums">{pos}</span>
    </li>
  )
}
