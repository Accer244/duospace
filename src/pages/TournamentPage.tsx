import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Board, NAMES, type Player } from '@/components/monopoly/Board'
import { Lobby } from '@/components/tournament/Lobby'
import { getSupabase } from '@/lib/supabase'
import { newToken } from '@/services/chessRoomService'

interface Match { room: string; ids: number[]; winner: number | null }
interface View { code: string; admin: boolean; me: number | null; data: { players: string[]; matches: Match[]; round: number; status: 'wait' | 'run' | 'done'; champion?: number }; rooms: Record<string, { players: Player[]; turn: number; msg: string; round: number; owner: Record<string, number>; level?: Record<string, number>; dice?: number[] }> | null }

const ERRORS: Record<string, string> = { admin: 'Hanya admin (anggota yang sudah login)', not_found: 'Turnamen tidak ditemukan', full: 'Turnamen penuh atau sudah dimulai', name: 'Isi namamu dulu', players: 'Minimal 2 pemain' }
const btn = 'min-h-11 rounded-xl border border-line px-4 text-sm font-medium disabled:opacity-40'
const primary = `${btn} bg-sky-deep text-on-accent`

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
  const [watch, setWatch] = useState('')
  const [view, setView] = useState<View | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get('kode')?.slice(0, 6) ?? '')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const call = useCallback(async (action: string, s: { code: string; token: string }, arg?: string) => {
    const client = getSupabase()
    if (!client) return setError('Server belum dikonfigurasi')
    const { data, error: err } = await client.rpc('tournament', { p_action: action, p_code: s.code || null, p_token: s.token, p_arg: arg ?? null })
    if (err) return setError(err.code === 'PGRST202' ? 'Jalankan dulu supabase/032_turnamen.sql' : 'Tidak bisa terhubung')
    if (data.error) return setError(ERRORS[data.error] ?? 'Permintaan ditolak')
    if (action !== 'state') setError('')
    setView(data as View)
    return data as View
  }, [])

  useEffect(() => {
    if (!session) return
    void call('state', session)
    const id = setInterval(() => { if (!document.hidden) void call('state', session) }, 2000)
    return () => clearInterval(id)
  }, [session, call])

  async function enter(action: 'create' | 'join') {
    const s = { code: action === 'join' ? code.trim().toUpperCase() : '', token: newToken() }
    const res = await call(action, s, name)
    if (!res) return
    const next = { code: res.code, token: s.token }
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* penyimpanan diblokir */ }
    setSession(next)
  }
  function quit() {
    if (!window.confirm('Tutup turnamen di perangkat ini?')) return
    try { localStorage.removeItem(KEY) } catch { /* penyimpanan diblokir */ }
    setSession(null); setView(null); setError('')
  }
  function play(room: string) {
    try { localStorage.setItem('duospace-monopoly', JSON.stringify({ code: room, token: session!.token })) } catch { /* penyimpanan diblokir */ }
    void navigate('/monopoli')
  }

  const d = view?.data
  const mine = d?.matches.find((m) => view?.me !== null && m.ids.includes(view!.me!))
  const waiting = d?.matches.some((m) => m.winner === null)
  // Lobi: sebelum mulai, atau pemain yang lolos sambil menunggu babak berikutnya.
  const lobby = !!d && (admin || !view?.admin) && (d.status === 'wait' || (d.status === 'run' && !view?.admin && mine?.winner === view?.me))
  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-3xl flex-col gap-3 p-4 text-ink">
      <h1 className="text-2xl font-medium">Turnamen Juragan Kota</h1>
      {!session || !view || !d ? (
        <div className="flex w-full max-w-sm flex-col gap-3">
          {admin ? <>
          <ol className="space-y-2 rounded-[20px] border border-line bg-surface p-4 text-sm">
            <li><b className="font-medium">1. Buat turnamen.</b> Kamu mendapat kode 6 huruf.</li>
            <li><b className="font-medium">2. Bagikan kode atau tautan.</b> Pemain muncul di lobi, maksimal 32.</li>
            <li><b className="font-medium">3. Mulai.</b> Pemain dibagi sesi, kamu memantau.</li>
          </ol>
          <button className={primary} onClick={() => void enter('create')}>Buat turnamen</button></> : <>
          <input className={btn} aria-label="Nama kamu" placeholder="Nama kamu" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
          <input className={`${btn} uppercase`} aria-label="Kode turnamen" placeholder="Kode turnamen" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          <button className={btn} disabled={!name.trim() || code.trim().length !== 6} onClick={() => void enter('join')}>Gabung</button>
          </>}
          {session && <button className={btn} onClick={quit}>Lupakan turnamen lama</button>}
        </div>
      ) : (
        <>
          {d.status !== 'wait' && <p>Kode <span className="text-2xl font-medium tracking-widest">{view.code}</span> · {d.players.length} pemain · Babak {d.round}</p>}
          {d.status === 'done' && <p role="status" className="rounded-xl bg-[#ffd966] p-4 text-center text-xl font-medium text-[#10262f]">🏆 Pemain terbaik: {d.players[d.champion!]}</p>}
          {view.admin && !admin ? <Link className={`${primary} content-center text-center`} to="/turnamen-admin">Kamu admin turnamen ini, buka panel admin</Link> : view.admin ? (
            <>
              {d.status !== 'done' && <button className={primary} disabled={d.status === 'wait' ? d.players.length < 2 : waiting} onClick={() => void call('next', session)}>{d.status === 'wait' ? 'Mulai turnamen' : 'Babak berikutnya'}</button>}
              <div className="grid gap-3 sm:grid-cols-2">
                {d.matches.map((m, i) => {
                  const room = view.rooms?.[m.room]
                  return (
                    <section key={m.room} className="flex flex-col gap-2 rounded-[20px] border border-line bg-surface p-4">
                      <h2 className="font-medium">Sesi {i + 1}{m.winner !== null ? ` · menang: ${d.players[m.winner]}` : ''}</h2>
                      <ul className="space-y-1 text-sm">
                        {m.ids.map((id, n) => {
                          const p = room?.players[n]
                          return (
                            <li key={id} className="flex items-center justify-between gap-2">
                              <span className="min-w-0 truncate">{room?.turn === n && m.winner === null ? '▶ ' : ''}{d.players[id]}{p ? ` · ${p.out ? 'gugur' : `${p.money} · ${NAMES[p.pos]}`}` : ''}</span>
                              {m.winner === null && !room && <button className={btn} onClick={() => void call('win', session, `${i}:${id}`)}>Menang</button>}
                            </li>
                          )
                        })}
                      </ul>
                      {room && <p className="text-xs text-ink-soft">{room.msg}</p>}
                      {room && <button className={btn} aria-expanded={watch === m.room} onClick={() => setWatch(watch === m.room ? '' : m.room)}>{watch === m.room ? 'Tutup papan' : 'Lihat papan'}</button>}
                      {m.winner === null && room && <button className={btn} onClick={() => { if (window.confirm('Akhiri sesi? Pemain terkaya menang')) void call('end', session, m.room) }}>Akhiri sesi</button>}
                    </section>
                  )
                })}
              </div>
              {view.rooms?.[watch] && (
                <div className="overflow-auto">
                  <Board {...view.rooms[watch]!} size={Math.max(320, Math.min(window.innerWidth - 32, 640))} rolling={false} picked={null} onPick={() => {}} />
                </div>
              )}
            </>
          ) : d.status !== 'done' && (
            !mine ? d.status !== 'wait' && <p>Kamu sudah tersingkir, terima kasih sudah bermain</p>
              : mine.winner === null ? <button className={`${primary} min-h-14`} onClick={() => play(mine.room)}>Masuk ke pertandingan</button>
              : <p>{mine.winner === view.me ? 'Kamu lolos, tunggu babak berikutnya' : 'Kamu tersingkir, terima kasih sudah bermain'}</p>
          )}
          {lobby && <Lobby code={view.code} token={session.token} players={d.players} me={view.me} status={d.status} />}
          <button className={btn} onClick={quit}>Tutup</button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {!admin && <Link className="text-sm underline" to="/game">Kembali ke Game</Link>}
    </div>
  )
}
