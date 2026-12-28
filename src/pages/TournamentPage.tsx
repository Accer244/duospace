import { JackpotControl } from '@/components/monopoly/Extras'
import { MenuToggle } from '@/components/tournament/MenuToggle'
import { AuctionControl } from '../components/monopoly/Auction'
import { EventControl } from '../components/monopoly/CityEvent'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AdminPanel, type Match, type Room } from '@/components/tournament/AdminPanel'
import { ChessPanel, type ChessRoom } from '@/components/tournament/ChessPanel'
import { AnnounceForm, NoticePopup, type Notice } from '@/components/tournament/Announcement'
import { LadderPanel } from '@/components/tournament/LadderPanel'
import type { LadderState } from '@/components/game/LadderBoard'
import { Lobby } from '@/components/tournament/Lobby'
import { ClaimCard, ClaimList, PrizeInfo, PrizeSettings, saveTicket, Simulation, type Prize } from '@/components/tournament/Prize'
import { getSupabase } from '@/lib/supabase'
import { newToken } from '@/services/chessRoomService'

interface View { code: string; admin: boolean; me: number | null; data: { players: string[]; matches: Match[]; round: number; status: 'wait' | 'run' | 'done' | 'cancelled'; paused?: boolean; reason?: string; locked?: boolean; max?: number; money?: number; minutes?: number; champion?: number; game?: Game; notice?: Notice; prize?: Prize }; rooms: Record<string, Room | ChessRoom> | null }

type Game = 'catur' | 'monopoli' | 'ular'
const GAMES: Record<Game, string> = { catur: 'Catur', monopoli: 'Juragan Kota', ular: 'Ular Tangga' }

const ERRORS: Record<string, string> = { admin: 'Hanya admin (anggota yang sudah login)', not_found: 'Turnamen tidak ditemukan', full: 'Turnamen penuh atau sudah dimulai', locked: 'Room sudah dikunci admin', max: 'Maksimal tidak boleh di bawah jumlah pemain', cancelled: 'Turnamen sudah dibatalkan', cannot: 'Tidak bisa dilakukan sekarang', money: 'Isi uang awal 500 sampai 100000', minutes: 'Isi 1 sampai 180 menit, atau 0 untuk bebas', name: 'Isi namamu dulu', players: 'Minimal 2 pemain' }
const btn = 'min-h-11 rounded-xl border border-line px-4 text-sm font-medium disabled:opacity-40'
const primary = `${btn} bg-sky-deep text-on-accent`

// Keluar dari turnamen: sesi pertandingannya ikut dihapus, supaya halaman game kembali ke main biasa.
function clearMatches() {
  for (const key of ['duospace-monopoly', 'duospace-ular']) {
    try { if ((JSON.parse(localStorage.getItem(key) ?? 'null') as { tour?: boolean } | null)?.tour) localStorage.removeItem(key) } catch { /* penyimpanan diblokir */ }
  }
}

function load(KEY: string): { code: string; token: string } | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}

// Halaman publik untuk pemain; panel admin hanya lewat rute di dalam login.
export function TournamentAdminPage() {
  return <TournamentPage admin />
}

export function TournamentPage({ admin = false }: { admin?: boolean }) {
  const KEY = admin ? 'duospace-tour-admin' : 'duospace-tour'
  const [session, setSession] = useState(() => load(KEY))
  const [view, setView] = useState<View | null>(null)
  // datang dari form di /game: tunggu hasil gabung sebelum memutuskan apa pun
  const [joining, setJoining] = useState(() => !admin && !!new URLSearchParams(window.location.search).get('nama')?.trim())
  const [who] = useState(() => new URLSearchParams(window.location.search).get('nama')?.trim() ?? '')
  const [code] = useState(() => new URLSearchParams(window.location.search).get('kode')?.slice(0, 6) ?? '')
  const auto = useRef(false)
  const busy = useRef(false)
  const tokens = useRef<Record<string, string>>({})
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const call = useCallback(async (action: string, s: { code: string; token: string }, arg?: string) => {
    const client = getSupabase()
    if (!client) return setError('Server belum dikonfigurasi')
    const { data, error: err } = await client.rpc('tournament', { p_action: action, p_code: s.code || null, p_token: s.token, p_arg: arg ?? null })
    if (err?.message.includes('NAMA_DIPAKAI')) return setError('Nama itu sudah dipakai, pilih nama lain')
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/032_turnamen.sql' : 'Tidak bisa terhubung')
    if (data.error) {
      // pemain yang sudah dikeluarkan kembali ke form gabung
      if (action === 'state' && data.error === 'not_found') { clearMatches(); setSession(null); setView(null); try { localStorage.removeItem(KEY) } catch { /* penyimpanan diblokir */ } }
      return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    }
    if (action !== 'state') setError('')
    setView(data as View)
    return data as View
  }, [KEY])

  useEffect(() => {
    if (!session) return
    void call('state', session)
    const id = setInterval(() => { if (!document.hidden) void call('state', session) }, 2000)
    return () => clearInterval(id)
  }, [session, call])

  async function enter(action: 'create' | 'join', game?: Game, who = '') {
    if (busy.current) return // ketuk dua kali tidak boleh mendaftar dua kali
    busy.current = true
    try {
      // token dipakai ulang saat mencoba lagi, supaya server mengenali orang yang sama
      const key = action === 'join' ? code.trim().toUpperCase() : ''
      const s = { code: key, token: (tokens.current[key] ??= newToken()) }
      const res = await call(action, s, who)
      if (!res) return
      delete tokens.current[key]
      if (game) await setGame(game, res.code)
      const next = { code: res.code, token: s.token }
      // tiket klaim disimpan sejak gabung: juara yang tidak sempat membuka layar akhir tetap bisa klaim
      if (action === 'join') saveTicket(next)
      try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* penyimpanan diblokir */ }
      setSession(next)
    } finally {
      busy.current = false
    }
  }
  async function setGame(game: Game, tour = session?.code) {
    const client = getSupabase()
    if (!client || !tour) return
    const { data, error: err } = await client.rpc('tournament_game', { p_code: tour, p_game: game })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/044_turnamen_catur.sql' : 'Tidak bisa terhubung')
    if (data.error === 'cannot' && game === 'ular') return setError('Jalankan dulu supabase/047_ular_tangga.sql')
    if (data.error) return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    setError('')
    if (session) await call('state', session)
  }
  // Datang dari form di /game (?nama=..&kode=..): langsung gabung. Kode yang sama dengan sesi tersimpan cukup dilanjutkan.
  useEffect(() => {
    if (admin || auto.current || !who) return
    auto.current = true
    if (code.length !== 6 || session?.code === code.toUpperCase()) return setJoining(false)
    void navigate(`/turnamen?kode=${code}`, { replace: true })
    clearMatches()
    setSession(null); setView(null)
    void enter('join', undefined, who).finally(() => setJoining(false))
  })
  // Beri tahu server dulu, baru lupakan di perangkat ini.
  async function leave() {
    const client = getSupabase()
    if (!client || !session) return false
    const { data, error: err } = await client.rpc('tournament_leave', { p_code: session.code, p_token: session.token, p_player: null })
    if (err) { setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/034_keluar_turnamen.sql' : 'Tidak bisa terhubung'); return false }
    if (data.error && data.error !== 'not_found') { setError(ERRORS[data.error] ?? 'Permintaan ditolak'); return false }
    return true
  }
  async function quit() {
    if (view?.admin || !view) {
      if (window.confirm('Tutup turnamen di perangkat ini?')) forget()
      return
    }
    if (view.data.status === 'done' || view.data.status === 'cancelled') return forget()
    if (window.confirm('Keluar dari turnamen? Kalau pertandingan sudah mulai, kamu dianggap menyerah.') && await leave()) forget()
  }
  async function lock(locked: boolean) {
    const client = getSupabase()
    if (!client || !session) return
    const { data, error: err } = await client.rpc('tournament_lock', { p_code: session.code, p_locked: locked })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/035_kunci_turnamen.sql' : 'Tidak bisa terhubung')
    if (data.error) return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    await call('state', session)
    setError('')
  }
  async function setMax(max: number) {
    const client = getSupabase()
    if (!client || !session) return
    const { data, error: err } = await client.rpc('tournament_max', { p_code: session.code, p_max: max })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/036_batas_turnamen.sql' : 'Tidak bisa terhubung')
    if (data.error) return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    await call('state', session)
    setError('')
  }
  async function setMinutes(minutes: number) {
    const client = getSupabase()
    if (!client || !session) return
    const { data, error: err } = await client.rpc('tournament_minutes', { p_code: session.code, p_minutes: minutes })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/037_menit_turnamen.sql' : 'Tidak bisa terhubung')
    if (data.error) return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    await call('state', session)
    setError('')
  }
  async function announce(text: string) {
    const client = getSupabase()
    if (!client || !session) return false
    const { data, error: err } = await client.rpc('tournament_announce', { p_code: session.code, p_text: text })
    if (err) { setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/046_pengumuman_turnamen.sql' : 'Tidak bisa terhubung'); return false }
    if (data.error) { setError(ERRORS[data.error] ?? 'Permintaan ditolak'); return false }
    await call('state', session)
    setError('')
    return true
  }
  async function control(action: 'pause' | 'resume' | 'cancel') {
    const client = getSupabase()
    if (!client || !session) return
    let reason: string | null = null
    if (action === 'cancel') {
      reason = window.prompt('Batalkan turnamen? Tidak ada pemenang yang dicatat dan tidak bisa diurungkan.\nTulis alasannya, lalu OK:', 'Ada bug')
      if (reason === null) return
    }
    const { data, error: err } = await client.rpc('tournament_control', { p_code: session.code, p_action: action, p_reason: reason })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/038_jeda_batal_turnamen.sql' : 'Tidak bisa terhubung')
    if (data.error) return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    await call('state', session)
    setError('')
  }
  async function setMoney(money: number) {
    const client = getSupabase()
    if (!client || !session) return
    const { data, error: err } = await client.rpc('tournament_money', { p_code: session.code, p_money: money })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/039_uang_awal_turnamen.sql' : 'Tidak bisa terhubung')
    if (data.error) return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    await call('state', session)
    setError('')
  }
  async function kick(i: number) {
    const client = getSupabase()
    const player = view?.data.players[i]
    if (!client || !session || !player || !window.confirm(`Keluarkan ${player} dari turnamen?`)) return
    const { data, error: err } = await client.rpc('tournament_kick', { p_code: session.code, p_name: player })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/045_anti_dobel.sql' : 'Tidak bisa terhubung')
    if (data.error && data.error !== 'not_found') return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    await call('state', session)
  }
  function forget() {
    clearMatches()
    try { localStorage.removeItem(KEY) } catch { /* penyimpanan diblokir */ }
    setSession(null); setView(null); setError('')
  }
  function play(room: string) {
    if (view?.data.game === 'ular') {
      try { localStorage.setItem('duospace-ular', JSON.stringify({ code: room, token: session!.token, tour: true })) } catch { /* penyimpanan diblokir */ }
      return void navigate('/ular-tangga')
    }
    const catur = view?.data.game === 'catur'
    try {
      localStorage.setItem(catur ? 'duospace-chess-room' : 'duospace-monopoly', JSON.stringify({ code: room, token: session!.token, tour: true }))
      // halaman catur membuka mode terakhir; paksa mode online
      if (catur) localStorage.setItem('duospace-chess', JSON.stringify({ ...JSON.parse(localStorage.getItem('duospace-chess') ?? '{}'), mode: 'online' }))
    } catch { /* penyimpanan diblokir */ }
    void navigate(catur ? '/catur?turnamen=1' : '/monopoli')
  }

  const d = view?.data
  // juara: simpan tiket klaim supaya formnya tetap bisa dibuka setelah halaman ditutup
  const champion = !admin && !!session && d?.status === 'done' && view?.me === d.champion && !!d?.prize
  useEffect(() => { if (champion && session) saveTicket(session) }, [champion, session])
  const chess = d?.game === 'catur'
  const property = !d?.game || d.game === 'monopoli' // uang awal dan menit hanya untuk Juragan Kota
  const mine = d?.matches.find((m) => view?.me !== null && m.ids.includes(view!.me!))
  const waiting = d?.matches.some((m) => m.winner === null)
  // Lobi: sebelum mulai, atau pemain yang lolos sambil menunggu babak berikutnya.
  const lobby = !!d && (admin || !view?.admin) && (d.status === 'wait' || (d.status === 'run' && !view?.admin && mine?.winner === view?.me))
  // Satu-satunya form gabung ada di /game.
  if (!admin && !session && !joining) {
    const q = new URLSearchParams()
    if (code) q.set('kode', code)
    if (who) q.set('nama', who)
    return <Navigate to={`/game?${q.toString()}`} state={{ error }} replace />
  }

  return (
    <div className={`mx-auto flex min-h-[70dvh] w-full flex-col gap-3 p-4 text-ink ${admin ? 'max-w-6xl' : 'max-w-3xl'}`}>
      <h1 className="text-2xl font-medium">Turnamen{d ? ` ${GAMES[d.game ?? 'monopoli']}` : ''}</h1>
      {!session || !view || !d ? (
        <div className="flex w-full max-w-sm flex-col gap-3">
          {admin ? <>
          <ol className="space-y-2 rounded-[20px] border border-line bg-surface p-4 text-sm">
            <li><b className="font-medium">1. Pilih permainan.</b> Kamu mendapat kode 6 huruf.</li>
            <li><b className="font-medium">2. Bagikan kode atau tautan.</b> Pemain mengisi nama dan kode di halaman Game, maksimal 32.</li>
            <li><b className="font-medium">3. Mulai.</b> Pemain dibagi per pertandingan, kamu memantau.</li>
          </ol>
          <button className={primary} onClick={() => void enter('create', 'catur')}>Buat turnamen Catur</button>
          <button className={primary} onClick={() => void enter('create', 'monopoli')}>Buat turnamen Juragan Kota</button>
          <button className={primary} onClick={() => void enter('create', 'ular')}>Buat turnamen Ular Tangga</button></> : <p role="status">Memuat turnamen…</p>}
          {session && <button className={btn} onClick={quit}>Lupakan turnamen lama</button>}
        </div>
      ) : (
        <>
          {d.status !== 'wait' && !(view.admin && admin) && <p>Kode <span className="text-2xl font-medium tracking-widest">{view.code}</span> · {d.players.length} pemain · Babak {d.round}</p>}
          {d.status === 'done' && !(view.admin && admin) && <p role="status" className="rounded-xl bg-[#ffd966] p-4 text-center text-xl font-medium text-[#10262f]">🏆 Pemain terbaik: {d.players[d.champion!]}</p>}
          {view.admin && !admin ? <Link className={`${primary} content-center text-center`} to="/turnamen-admin">Kamu admin turnamen ini, buka panel admin</Link> : view.admin ? (
            <>
              {(d.status === 'wait' || d.status === 'run') && <button className={primary} disabled={d.status === 'wait' ? d.players.length < 2 : waiting || d.paused} onClick={() => void call('next', session)}>{d.status === 'wait' ? 'Mulai turnamen' : 'Babak berikutnya'}</button>}
              {d.status === 'wait' && <label className="flex items-center justify-between gap-2 text-sm font-medium">Permainan
                <select className={`${btn} bg-surface`} value={d.game ?? 'monopoli'} onChange={(e) => void setGame(e.target.value as Game)}>
                  <option value="catur">Catur</option>
                  <option value="monopoli">Juragan Kota</option>
                  <option value="ular">Ular Tangga</option>
                </select>
              </label>}
              {chess && (d.status === 'wait' || d.status === 'run') && <p className="text-sm text-ink-soft">Sistem gugur 1 lawan 1. Kalau pemain ganjil, satu orang langsung lolos. Seri atau pemain menghilang: tekan Menang untuk menentukan.</p>}
              {d.status === 'wait' && <label className="flex items-center justify-between gap-2 text-sm font-medium">Maksimal pemain
                <select className={`${btn} bg-surface`} value={d.max ?? 32} onChange={(e) => void setMax(Number(e.target.value))}>
                  {Array.from({ length: 31 }, (_, i) => i + 2).map((n) => <option key={n} value={n} disabled={n < d.players.length}>{n}</option>)}
                </select>
              </label>}
              {property && (d.status === 'wait' || d.status === 'run') && <label className="flex items-center justify-between gap-2 text-sm font-medium">Uang awal pemain{d.status === 'run' ? ' (babak berikutnya)' : ''}
                <input key={d.money ?? 1500} className={`${btn} w-28 bg-surface`} type="number" inputMode="numeric" min={500} max={100000} step={100} defaultValue={d.money ?? 1500}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
                  onBlur={(e) => { const v = e.currentTarget.value; if (v !== '' && Number(v) !== (d.money ?? 1500)) void setMoney(Math.round(Number(v))) }} />
              </label>}
              {property && (d.status === 'wait' || d.status === 'run') && <label className="flex items-center justify-between gap-2 text-sm font-medium">Menit per sesi (0 = bebas)
                <input key={d.minutes ?? 25} className={`${btn} w-24 bg-surface`} type="number" inputMode="numeric" min={0} max={180} defaultValue={d.minutes ?? 25}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
                  onBlur={(e) => { const v = e.currentTarget.value; if (v !== '' && Number(v) !== (d.minutes ?? 25)) void setMinutes(Math.round(Number(v))) }} />
              </label>}
              {property && (d.status === 'wait' || d.status === 'run') && <p className="text-sm text-ink-soft">{(d.minutes ?? 25) === 0 ? 'Tanpa batas waktu, sesi selesai saat tinggal satu pemain.' : `Tiap sesi ${d.minutes ?? 25} menit. Saat habis, pemain terkaya menang.`}{d.status === 'run' ? ' Perubahan berlaku mulai babak berikutnya.' : ''}</p>}
              {d.status === 'wait' && <button className={btn} aria-pressed={!!d.locked} onClick={() => void lock(!d.locked)}>{d.locked ? '🔓 Buka kunci room' : '🔒 Kunci room'}</button>}
              {(d.status === 'run' || d.status === 'done') && (d.game === 'ular'
                ? <LadderPanel names={d.players} matches={d.matches} round={d.round} champion={d.status === 'done' ? d.champion : undefined} rooms={(view.rooms ?? {}) as unknown as Record<string, LadderState>}
                    onWin={(i, id) => void call('win', session, `${i}:${id}`)} onEnd={(room) => void call('end', session, room)} />
                : chess
                ? <ChessPanel code={view.code} names={d.players} matches={d.matches} round={d.round} champion={d.status === 'done' ? d.champion : undefined} rooms={(view.rooms ?? {}) as Record<string, ChessRoom>}
                    onWin={(i, id) => void call('win', session, `${i}:${id}`)} />
                : <AdminPanel code={view.code} names={d.players} matches={d.matches} round={d.round} champion={d.status === 'done' ? d.champion : undefined} rooms={(view.rooms ?? {}) as Record<string, Room>}
                    onWin={(i, id) => void call('win', session, `${i}:${id}`)} onEnd={(room) => void call('end', session, room)} />)}
              {(d.status === 'done' || d.status === 'cancelled') && <button className={primary} onClick={forget}>Buat turnamen baru</button>}
            </>
          ) : (d.status === 'wait' || d.status === 'run') && (
            !mine ? d.status !== 'wait' && <p>Kamu sudah tersingkir, terima kasih sudah bermain</p>
              : mine.winner === null ? <button className={`${primary} min-h-14`} onClick={() => play(mine.room)}>Masuk ke pertandingan</button>
              : <p>{mine.winner === view.me ? 'Kamu lolos, tunggu babak berikutnya' : 'Kamu tersingkir, terima kasih sudah bermain'}</p>
          )}
          {champion && <ClaimCard code={session.code} token={session.token} />}
          {view.admin && admin && d.status !== 'cancelled' && <PrizeSettings key={view.code} code={view.code} prize={d.prize} onSaved={() => void call('state', session)} />}
          {!admin && d.status !== 'cancelled' && !champion && <PrizeInfo prize={d.prize} />}
          {view.admin && admin && d.status !== 'cancelled' && <AnnounceForm notice={d.notice} onSend={announce} />}
          {view.admin && admin && property && d.status === 'run' && <><EventControl key={view.code} code={view.code} /><AuctionControl key={`a${view.code}`} code={view.code} /><JackpotControl key={`j${view.code}`} code={view.code} /></>}
          {!view.admin && <NoticePopup notice={d.notice} />}
          {d.status === 'cancelled' && <p role="status" className="rounded-xl border-2 border-bad p-4 text-center font-medium">Turnamen dibatalkan, tidak ada pemenang.{d.reason ? ` Alasan: ${d.reason}` : ''}</p>}
          {d.status === 'run' && d.paused && <p role="status" className="rounded-xl bg-[#ffd966] p-4 text-center font-medium text-[#10262f]">⏸ Turnamen dijeda admin</p>}
          {view.admin && admin && d.status !== 'cancelled' && (
            <div className="flex flex-wrap gap-2">
              {d.status === 'run' && <button className={`${btn} flex-1`} onClick={() => void control(d.paused ? 'resume' : 'pause')}>{d.paused ? '▶ Lanjutkan' : '⏸ Jeda turnamen'}</button>}
              <button className={`${btn} flex-1 text-bad`} onClick={() => void control('cancel')}>Batalkan turnamen</button>
            </div>
          )}
          {lobby && <Lobby game={d.game} code={view.code} token={session.token} players={d.players} me={view.me} status={d.status} locked={d.locked} max={d.max} onKick={view.admin && admin && d.status === 'wait' ? (i) => void kick(i) : undefined} />}
          <button className={btn} onClick={() => void quit()}>{view.admin || d.status === 'done' || d.status === 'cancelled' ? 'Tutup' : 'Keluar turnamen'}</button>
        </>
      )}
      {admin && <MenuToggle />}
      {admin && <Simulation />}
      {admin && <ClaimList />}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {!admin && <Link className="text-sm underline" to="/game">Kembali ke Game</Link>}
    </div>
  )
}
