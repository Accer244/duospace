import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSupabase } from '@/lib/supabase'
import { newToken } from '@/services/chessRoomService'

interface Player { name: string; pos: number; money: number; jail: boolean; out: boolean }
interface State { players: Player[]; owner: Record<string, number>; turn: number; round: number; phase: 'wait' | 'roll' | 'buy' | 'end'; msg: string; dice?: number[]; winner?: number }
interface Room { code: string; me: number; state: State; idle?: number }

const KEY = 'duospace-monopoly'
const CITIES = ['Kupang', 'Ambon', 'Jayapura', 'Kendari', 'Palu', 'Manado', 'Mataram', 'Pontianak', 'Samarinda', 'Banjarmasin', 'Jambi', 'Padang', 'Pekanbaru', 'Palembang', 'Lampung', 'Makassar', 'Medan', 'Solo', 'Yogyakarta', 'Semarang']
const SPECIAL: Record<number, string> = { 0: 'START', 3: 'Pajak', 7: 'Penjara', 10: 'Kartu', 14: 'Parkir', 17: 'Pajak', 21: 'Ditangkap', 24: 'Kartu' }
const names: string[] = []
for (let i = 0, c = 0; i < 28; i++) names.push(SPECIAL[i] ?? CITIES[c++]!)
const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#d97706']
// 28 petak mengelilingi grid 8x8
const cell = (i: number): [number, number] => (i < 7 ? [8, 8 - i] : i < 14 ? [15 - i, 1] : i < 21 ? [1, i - 13] : [i - 20, 8])
const ERRORS: Record<string, string> = {
  not_found: 'Room tidak ditemukan', full: 'Room penuh atau sudah dimulai', name: 'Isi namamu dulu', too_many: 'Terlalu banyak room dari jaringan ini',
  busy: 'Server sedang penuh', ended: 'Permainan sudah selesai', not_your_turn: 'Belum giliranmu', cannot: 'Belum bisa dilakukan',
}
const btn = 'min-h-11 rounded-xl border border-line px-4 text-sm font-medium disabled:opacity-40'
const primary = `${btn} bg-sky-deep text-on-accent`

function load(): { code: string; token: string } | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}
function save(v: { code: string; token: string } | null) {
  try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY) } catch { /* penyimpanan diblokir */ }
}

export function MonopolyPage() {
  const [session, setSession] = useState(load)
  const [room, setRoom] = useState<Room | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [size, setSize] = useState(320)
  const [focus, setFocus] = useState(true)
  const view = useRef<HTMLDivElement>(null)

  const call = useCallback(async (action: string, s: { code: string; token: string }, playerName?: string) => {
    const client = getSupabase()
    if (!client) return setError('Server belum dikonfigurasi')
    const { data, error: err } = await client.rpc('monopoly', { p_action: action, p_token: s.token, p_code: s.code || null, p_name: playerName ?? null })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/031_juragan_kota.sql' : 'Tidak bisa terhubung')
    if (data.error) {
      if (data.error === 'not_found') { save(null); setSession(null); setRoom(null) }
      return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    }
    if (action !== 'state') setError('')
    setRoom(data as Room)
    return data as Room
  }, [])

  useEffect(() => {
    if (!session) return
    void call('state', session)
    const id = setInterval(() => { if (!document.hidden) void call('state', session) }, 2000)
    return () => clearInterval(id)
  }, [session, call])

  async function enter(action: 'create' | 'join') {
    setBusy(true)
    const s = { code: action === 'join' ? code.trim().toUpperCase() : '', token: newToken() }
    const res = await call(action, s, name)
    if (res) { const next = { code: res.code, token: s.token }; save(next); setSession(next) }
    setBusy(false)
  }
  async function act(action: string) {
    if (!session || busy) return
    setBusy(true)
    await call(action, session)
    setBusy(false)
  }
  async function leave() {
    if (!window.confirm('Keluar dari room?')) return
    if (session && room?.state.phase !== 'end') await call('leave', session)
    save(null); setSession(null); setRoom(null)
    if (document.fullscreenElement) void document.exitFullscreen()
  }

  const playing = !!room && room.state.phase !== 'wait'
  const full = playing && focus

  // Ukuran dasar papan mengikuti ruang yang tersedia; cubit dua jari mengubah zoom.
  useEffect(() => {
    const el = view.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize(Math.max(200, Math.min(el.clientWidth, el.clientHeight))))
    ro.observe(el)
    let last = 0
    const pinch = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]]
      if (!a || !b) { last = 0; return }
      e.preventDefault()
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
      if (last) setZoom((z) => Math.min(3, Math.max(1, (z * d) / last)))
      last = d
    }
    const end = () => { last = 0 }
    el.addEventListener('touchmove', pinch, { passive: false })
    el.addEventListener('touchend', end)
    return () => { ro.disconnect(); el.removeEventListener('touchmove', pinch); el.removeEventListener('touchend', end) }
  }, [playing])

  if (!room) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-3 p-4 text-ink">
        <h1 className="text-2xl font-medium">Juragan Kota</h1>
        <p className="text-sm text-ink-soft">2–4 pemain, masing-masing di perangkat sendiri</p>
        <input className={btn} aria-label="Nama kamu" placeholder="Nama kamu" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
        <button className={primary} disabled={busy || !name.trim()} onClick={() => void enter('create')}>Buat room</button>
        <input className={`${btn} uppercase`} aria-label="Kode room" placeholder="Kode room" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className={btn} disabled={busy || !name.trim() || code.trim().length !== 6} onClick={() => void enter('join')}>Gabung</button>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <Link className="text-sm underline" to="/game">Kembali ke Game</Link>
      </main>
    )
  }

  const { state: s, me } = room
  const mine = s.turn === me && !s.players[me]?.out
  const here = s.players[me]?.pos ?? 0

  if (s.phase === 'wait') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-3 p-4 text-center text-ink">
        <p className="text-sm">Bagikan kode ini</p>
        <p className="text-4xl font-medium tracking-widest">{room.code}</p>
        <ul>{s.players.map((p, i) => (p.out ? null : <li key={i} style={{ color: COLORS[i] }}>{p.name}</li>))}</ul>
        {me === s.players.findIndex((p) => !p.out) ? (
          <button className={primary} disabled={busy || s.players.filter((p) => !p.out).length < 2} onClick={() => { setFocus(true); void document.documentElement.requestFullscreen?.().catch(() => {}); void act('start') }}>Mulai permainan</button>
        ) : <p className="text-sm">Menunggu pembuat room memulai</p>}
        <button className={btn} onClick={() => void leave()}>Keluar room</button>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      </main>
    )
  }

  return (
    <main className={`${full ? 'fixed inset-0 z-50' : 'mx-auto h-[85dvh] max-w-3xl'} flex flex-col gap-2 bg-surface p-2 text-ink`}>
      <div className="flex flex-wrap items-center gap-2">
        <button className={btn} aria-label="Perkecil" onClick={() => setZoom((z) => Math.max(1, z - 0.25))}>−</button>
        <button className={btn} aria-label="Perbesar" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>+</button>
        <button className={btn} onClick={() => setZoom(1)}>Pas layar</button>
        <button className={btn} onClick={() => {
          setFocus(!focus)
          if (focus) { if (document.fullscreenElement) void document.exitFullscreen() }
          else void document.documentElement.requestFullscreen?.().catch(() => {})
        }}>{focus ? 'Keluar mode fokus' : 'Mode fokus'}</button>
        <button className={`${btn} ml-auto`} onClick={() => void leave()}>Keluar room</button>
      </div>
      <div ref={view} className="min-h-0 flex-1 overflow-auto" style={{ touchAction: 'pan-x pan-y' }}>
        <div className="mx-auto grid grid-cols-8 grid-rows-8 gap-px" style={{ width: size * zoom, height: size * zoom, fontSize: (size * zoom) / 48 }}>
          {names.map((label, i) => {
            const [row, col] = cell(i)
            const owner = s.owner[i]
            return (
              <div key={i} className="flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden rounded border border-line text-center leading-tight" style={{ gridRow: row, gridColumn: col, boxShadow: owner === undefined ? undefined : `inset 0 0 0 3px ${COLORS[owner]}` }}>
                <span className="max-w-full truncate px-0.5">{label}</span>
                {!(i in SPECIAL) && <span className="text-ink-soft">{60 + i * 10}</span>}
                <span className="flex gap-0.5">{s.players.map((p, n) => (!p.out && p.pos === i ? <span key={n} aria-label={p.name} className="rounded-full" style={{ background: COLORS[n], width: '1em', height: '1em' }} /> : null))}</span>
              </div>
            )
          })}
          <div className="flex flex-col items-center justify-center p-2 text-center" style={{ gridRow: '2 / 8', gridColumn: '2 / 8', fontSize: '1.4em' }}>
            <p>Putaran {s.round}/20</p>
            {s.dice && <p style={{ fontSize: '2em' }}>{s.dice.join(' · ')}</p>}
            <p aria-live="polite">{s.msg}</p>
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 text-sm">
        {s.players.map((p, i) => (
          <li key={i} className={p.out ? 'line-through opacity-50' : s.turn === i ? 'font-medium underline' : ''} style={{ color: COLORS[i] }}>
            {p.name}{i === me ? ' (kamu)' : ''}: {p.money}{p.jail ? ' · penjara' : ''}
          </li>
        ))}
      </ul>
      {s.phase === 'end' ? <p className="text-center font-medium">Pemenang: {s.players[s.winner ?? 0]?.name}</p> : (
        <div className="flex gap-2">
          {mine && s.phase === 'buy' ? (
            <>
              <button className={`${primary} flex-1`} disabled={busy} onClick={() => void act('buy')}>Beli {names[here]} ({60 + here * 10})</button>
              <button className={btn} disabled={busy} onClick={() => void act('skip')}>Lewati</button>
            </>
          ) : <button className={`${primary} flex-1`} disabled={!mine || busy} onClick={() => void act('roll')}>{mine ? 'Lempar dadu' : `Giliran ${s.players[s.turn]?.name}`}</button>}
          {!mine && (room.idle ?? 0) > 120 && <button className={btn} onClick={() => void act('timeout')}>Keluarkan yang diam</button>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
    </main>
  )
}
