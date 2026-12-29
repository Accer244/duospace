import { MenuButton } from '@/components/game/MenuButton'
import { Awards } from '@/components/monopoly/Extras'
import { AuctionPopup, type AuctionState } from '../components/monopoly/Auction'
import { EventPopup, type CityEventState } from '../components/monopoly/CityEvent'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getSupabase } from '@/lib/supabase'
import { newToken } from '@/services/chessRoomService'
import { TournamentNotice } from '@/components/tournament/Announcement'
import { useArrival } from '@/components/monopoly/useArrival'
import { Money } from '@/components/monopoly/Money'
import { Reactions } from '@/components/monopoly/Reactions'
import { REGIONS, Pawn, Board, COLORS, NAMES, priceOf, SPECIAL, type Player } from '@/components/monopoly/Board'
import { botRpc, createBotRoom, useBotTurn } from '@/lib/bots'
import { playDice, setSound, soundOn, unlockSound, playEffect } from '@/lib/diceSound'

interface State { players: Player[]; owner: Record<string, number>; level?: Record<string, number>; turn: number; round: number; phase: 'wait' | 'roll' | 'buy' | 'sell' | 'auction' | 'end'; msg: string; dice?: number[]; winner?: number; paused?: number; cancelled?: boolean; deadline?: number; log?: string[]; event?: CityEventState; auction?: AuctionState; jackpot?: number; stats?: { got?: Record<string, number>; paid?: Record<string, number> } }
interface Room { code: string; me: number; state: State; idle?: number }

const KEY = 'duospace-monopoly'
const ERRORS: Record<string, string> = {
  not_found: 'Room tidak ditemukan', full: 'Room penuh atau sudah dimulai', name: 'Isi namamu dulu', too_many: 'Terlalu banyak room dari jaringan ini',
  busy: 'Server sedang penuh', ended: 'Permainan sudah selesai', not_your_turn: 'Belum giliranmu', cannot: 'Belum bisa dilakukan',
}
const btn = 'min-h-11 rounded-xl border border-line px-4 text-sm font-medium disabled:opacity-40'
const primary = `${btn} bg-sky-deep text-on-accent`

function load(): { code: string; token: string; tour?: boolean; bots?: string[] } | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}
function save(v: { code: string; token: string; tour?: boolean; bots?: string[] } | null) {
  try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY) } catch { /* penyimpanan diblokir */ }
}

export function MonopolyPage() {
  const [session, setSession] = useState(load)
  const [room, setRoom] = useState<Room | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [zoom, setZoom] = useState(1) // semua petak terlihat; cubit dua jari untuk memperbesar
  const [size, setSize] = useState(320)
  const [focus, setFocus] = useState(true)
  const [picked, setPicked] = useState<number | null>(null)
  const view = useRef<HTMLDivElement>(null)
  // Pemain turnamen tidak pernah diarahkan ke form kode room: selesai atau keluar, kembali ke turnamen.
  const navigate = useNavigate()
  const fromTour = useRef(!!session?.tour)
  if (room && ('deadline' in room.state || room.state.cancelled)) fromTour.current = true
  useEffect(() => {
    if (!session && fromTour.current) void navigate('/turnamen', { replace: true })
  }, [session, navigate])
  const version = useRef(0) // naik setiap aksi, supaya jawaban polling yang basi diabaikan

  const call = useCallback(async (action: string, s: { code: string; token: string }, playerName?: string) => {
    const client = getSupabase()
    if (!client) return setError('Server belum dikonfigurasi')
    if (action !== 'state') version.current++
    const sent = version.current
    const { data, error: err } = await client.rpc('monopoly', { p_action: action, p_token: s.token, p_code: s.code || null, p_name: playerName ?? null })
    if (action === 'state' && sent !== version.current) return
    if (action !== 'state') version.current++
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

  // Hasil lemparan ditahan 2,2 detik (sama dengan lama animasi dadu): selama dadu berputar, yang tampil masih keadaan sebelumnya.
  const [settled, setSettled] = useState<{ key: string; state: State } | null>(null)
  const latest = room?.state
  // Tanpa nomor ronde: "Lewati" oleh pemain terakhir menaikkan ronde tetapi pesannya tetap.
  const rollKey = latest?.msg.includes(' melempar ') ? latest.msg : ''
  const rolling = settled !== null && rollKey !== '' && rollKey !== settled.key
  useEffect(() => {
    if (!latest) setSettled(null)
    else if (!rolling) setSettled((old) => ({ key: rollKey || (old?.key ?? ''), state: latest }))
  }, [latest, rolling, rollKey])
  useEffect(() => {
    if (!rolling) return
    const id = setTimeout(() => setSettled((old) => old && { ...old, key: rollKey }), 2200)
    return () => clearTimeout(id)
  }, [rolling, rollKey])

  // Sesudah dadu berhenti, pion berjalan dulu; hasilnya baru berlaku saat pion tiba di petak.
  const { shown, walking } = useArrival(rolling ? settled.state : latest)
  const moving = rolling || walking

  // Notifikasi di tengah layar, muncul sebentar setelah pion tiba.
  const news = shown?.msg ?? ''
  const [toast, setToast] = useState('')
  useEffect(() => {
    setToast(news)
    const id = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(id)
  }, [news])

  // Batas 20 detik untuk lempar dan Beli/Lewati; dihitung setelah dadu sebelumnya berhenti.
  const turnKey = (latest?.phase === 'roll' || latest?.phase === 'buy' || latest?.phase === 'sell') && !latest.paused && !moving ? `${latest.round}|${latest.turn}|${latest.msg}` : ''
  const [timer, setTimer] = useState({ key: '', left: 20 })
  useEffect(() => {
    if (!turnKey) return
    const end = Date.now() + 20000
    const tick = () => setTimer({ key: turnKey, left: Math.ceil((end - Date.now()) / 1000) })
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [turnKey])
  const left = timer.key === turnKey ? timer.left : 20
  useEffect(() => {
    if (!turnKey || !session || !room || left > 0) return
    if (room.state.turn === room.me) { if (left === 0 || left % 3 === 0) void call(room.state.phase === 'sell' ? 'auto' : room.state.phase === 'buy' ? 'skip' : 'roll', session) }
    else if (left <= -3 && left % 3 === 0) void call('auto', session) // pemain yang giliran sedang tidak aktif
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  // Giliran komputer (kursi 1 dst). Keputusannya sederhana; hasilnya tetap ditentukan server.
  const botSeat = session?.bots && latest && !moving && ['roll', 'buy', 'sell'].includes(latest.phase) && latest.turn > 0 ? latest.turn : 0
  useBotTurn(botSeat ? `${latest!.round}|${botSeat}|${latest!.phase}|${latest!.msg}` : '', async () => {
    const token = session?.bots?.[botSeat - 1]
    const st = latest
    if (!session || !token || !st) return
    const bot = st.players[botSeat]!
    const price = priceOf(bot.pos) * (st.owner[bot.pos] === undefined ? 1 : 2 * (st.level?.[bot.pos] ?? 1))
    let action = 'roll'
    let arg: string | undefined
    if (st.phase === 'buy') action = bot.money - price >= 200 ? 'buy' : 'skip' // sisakan 200 untuk sewa
    else if (st.phase === 'sell') { action = 'sell'; arg = Object.keys(st.owner).filter((k) => st.owner[k] === botSeat).sort((a, b) => Number(a) - Number(b))[0] }
    else if (bot.jail && bot.money >= 1000) action = 'pay'
    await botRpc('monopoly', action, token, session.code, arg)
    await call('state', session)
  })
  async function solo(count: number) {
    setBusy(true)
    const next = await createBotRoom('monopoly', newToken(), name.trim() || 'Kamu', count)
    if (next) { setFocus(true); save(next); setSession(next) }
    else setError('Tidak bisa membuat permainan, coba lagi')
    setBusy(false)
  }
  async function enter(action: 'create' | 'join') {
    setBusy(true)
    const s = { code: action === 'join' ? code.trim().toUpperCase() : '', token: newToken() }
    const res = await call(action, s, name)
    if (res) { const next = { code: res.code, token: s.token }; save(next); setSession(next) }
    setBusy(false)
  }
  async function act(action: string, arg?: string) {
    if (!session || busy) return
    setBusy(true)
    await call(action, session, arg)
    setBusy(false)
  }
  async function leave() {
    if (!window.confirm('Keluar dari room?')) return
    if (session) {
      // komputer keluar dulu supaya room langsung terhapus
      for (const token of session.bots ?? []) await botRpc('monopoly', 'leave', token, session.code)
      await call('leave', session)
    }
    save(null); setSession(null); setRoom(null)
    if (document.fullscreenElement) void document.exitFullscreen()
  }

  const playing = !!room && room.state.phase !== 'wait'
  const full = playing && focus

  // HP berdiri: papan tegak selebar layar, halaman boleh digulir.
  const [tall, setTall] = useState(() => window.matchMedia('(max-width: 639px) and (orientation: portrait)').matches)
  useEffect(() => {
    const q = window.matchMedia('(max-width: 639px) and (orientation: portrait)')
    const change = () => setTall(q.matches)
    q.addEventListener('change', change)
    return () => q.removeEventListener('change', change)
  }, [])
  const [sound, setSoundState] = useState(soundOn)
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    window.addEventListener('pointerdown', unlockSound)
    return () => window.removeEventListener('pointerdown', unlockSound)
  }, [])
  useEffect(() => { if (rolling) playDice() }, [rolling, rollKey])

  // Suara kejadian: berbunyi saat pesan baru tampil (sesudah dadu berhenti), tidak saat halaman baru dibuka.
  const heard = useRef<string | null>(null)
  const ended = shown?.phase === 'end' && !shown.cancelled && !moving
  useEffect(() => {
    if (!shown || moving) return
    const key = `${shown.phase === 'end'}|${news}`
    const before = heard.current
    heard.current = key
    if (before === null || before === key) return
    if (ended) playEffect('menang')
    else if (news.includes('masuk penjara')) playEffect('penjara')
    else if (/bayar sewa|bayar pajak|kartu apes|dan bebas/.test(news)) playEffect('sewa')
    else if (/membeli properti|mengambil alih|menjual properti|kartu rezeki|Dindin/.test(news)) playEffect('beli')
  }, [news, ended, moving]) // eslint-disable-line react-hooks/exhaustive-deps

  // HP miring: papan melebar di kiri, pemain dan tombol di kanan.
  const [wide, setWide] = useState(() => window.matchMedia('(orientation: landscape) and (max-height: 540px)').matches)
  useEffect(() => {
    const q = window.matchMedia('(orientation: landscape) and (max-height: 540px)')
    const change = () => setWide(q.matches)
    q.addEventListener('change', change)
    return () => q.removeEventListener('change', change)
  }, [])
  const [wideHeight, setWideHeight] = useState(320)
  const [turnHint, setTurnHint] = useState(false)
  // Kunci landscape hanya bisa dalam layar penuh; iPhone menolak, jadi tampilkan petunjuk memutar.
  async function landscape() {
    setFocus(true)
    try {
      await document.documentElement.requestFullscreen()
      await (window.screen.orientation as ScreenOrientation & { lock: (o: string) => Promise<void> }).lock('landscape')
    } catch { setTurnHint(true) }
  }

  // Ukuran dasar papan mengikuti ruang yang tersedia; cubit dua jari mengubah zoom.
  useEffect(() => {
    const el = view.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setSize(Math.max(200, wide || tall ? el.clientWidth : Math.min(el.clientWidth, el.clientHeight)))
      setWideHeight(Math.max(240, el.clientHeight))
    })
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
  }, [playing, tall, wide])

  if (!room && fromTour.current) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-mist p-4 text-center text-ink">
        <p role="status">{error || 'Memuat pertandingan…'}</p>
        <Link className="min-h-11 content-center text-sm underline" to="/turnamen">Kembali ke turnamen</Link>
      </main>
    )
  }

  if (!room) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(circle,#1a6374,#0b2e3a)] p-4">
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-[20px] bg-surface p-6 text-ink shadow-xl">
        <h1 className="text-2xl font-medium">Juragan Kota</h1>
        <p className="text-sm text-ink-soft">2–4 pemain, masing-masing di perangkat sendiri</p>
        <input className={btn} aria-label="Nama kamu" placeholder="Nama kamu" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
        <button className={primary} disabled={busy || !name.trim()} onClick={() => void enter('create')}>Buat room</button>
        <p className="text-sm font-medium">Lawan komputer</p>
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((n) => <button key={n} className={btn} disabled={busy} onClick={() => void solo(n)}>{n} lawan</button>)}
        </div>
        <input className={`${btn} uppercase`} aria-label="Kode room" placeholder="Kode room" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className={btn} disabled={busy || !name.trim() || code.trim().length !== 6} onClick={() => void enter('join')}>Gabung</button>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <p className="text-sm text-ink-soft">Punya kode turnamen? <Link className="underline" to="/game">Gabung di halaman Game</Link></p>
        <Link className="text-sm underline" to="/game">Kembali ke Game</Link>
      </div>
      </main>
    )
  }

  const { me } = room
  const s = shown ?? room.state
  const mine = s.turn === me && !s.players[me]?.out
  // hanya sesi turnamen yang membawa kunci deadline (null bila tanpa batas waktu)
  const tour = 'deadline' in s || !!s.cancelled
  const here = s.players[me]?.pos ?? 0
  // petak milik lawan yang sedang ditawarkan untuk diambil alih
  const takeover = s.owner[here] !== undefined && s.owner[here] !== me ? s.owner[here] : undefined

  if (s.phase === 'wait') {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(circle,#1a6374,#0b2e3a)] p-4">
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-[20px] bg-surface p-6 text-center text-ink shadow-xl">
        <p className="text-sm">Bagikan kode ini</p>
        <p className="text-4xl font-medium tracking-widest">{room.code}</p>
        <ul>{s.players.map((p, i) => (p.out ? null : <li key={i} style={{ color: COLORS[i] }}>{p.name}</li>))}</ul>
        {me === s.players.findIndex((p) => !p.out) ? (
          <button className={primary} disabled={busy || s.players.filter((p) => !p.out).length < 2} onClick={() => { setFocus(true); void document.documentElement.requestFullscreen?.().catch(() => {}); void act('start') }}>Mulai permainan</button>
        ) : <p className="text-sm">Menunggu pembuat room memulai</p>}
        <button className={btn} onClick={() => void leave()}>Keluar room</button>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      </div>
      </main>
    )
  }

  const tile = picked ?? here
  const owner = s.owner[tile]
  // semua kota satu warna dimiliki satu pemain
  const fullRegion = owner !== undefined && !!REGIONS.find((r) => r.includes(tile))?.every((i) => s.owner[i] === owner)
  const worth = (n: number) => Object.values(s.owner).filter((o) => o === n).length
  const canTap = mine && s.phase === 'roll' && !s.paused && !busy && !moving
  const toolbar = (
      <div className={`flex flex-wrap items-center gap-1.5 ${wide ? 'order-last [&>button]:min-h-9 [&>button]:px-2 [&>button]:text-xs' : ''}`}>
        <MenuButton open={menu} onClick={() => setMenu(!menu)} className={btn} />
        {session && <Reactions code={session.code} token={session.token} names={s.players.map((p) => p.name)} className={btn} />}
        {menu && <>
        <button className={btn} aria-label={sound ? 'Matikan suara dadu' : 'Nyalakan suara dadu'} aria-pressed={sound} onClick={() => { setSound(!sound); setSoundState(!sound); unlockSound() }}>{sound ? '🔊' : '🔇'}</button>
        {tall && <button className={btn} onClick={() => void landscape()}>⟳ Mode lebar</button>}
        <button className={`${btn} max-sm:hidden ${wide ? 'hidden' : ''}`} aria-label="Perkecil" onClick={() => setZoom((z) => Math.max(1, z - 0.25))}>−</button>
        <button className={`${btn} max-sm:hidden ${wide ? 'hidden' : ''}`} aria-label="Perbesar" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>+</button>
        <button className={`${btn} max-sm:hidden ${wide ? 'hidden' : ''}`} onClick={() => setZoom(1)}>Pas layar</button>
        <button className={btn} onClick={() => {
          setFocus(!focus)
          if (focus) { if (document.fullscreenElement) void document.exitFullscreen() }
          else void document.documentElement.requestFullscreen?.().catch(() => {})
        }}>{focus ? 'Keluar fokus' : 'Mode fokus'}</button>
        {!tour && s.phase !== 'end' && me === s.players.findIndex((p) => !p.out) && (
          <button className={`${btn} ml-auto`} disabled={busy || moving} onClick={() => { if (window.confirm('Akhiri permainan? Pemain terkaya menang')) void act('finish') }}>Akhiri permainan</button>
        )}
        {/* di turnamen tidak ada Keluar room: kembali saja, keluar lewat halaman turnamen */}
        {tour ? <Link className={`${btn} ml-auto content-center`} to="/turnamen" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen() }}>← Turnamen</Link>
          : <button className={`${btn} ${s.phase !== 'end' && me === s.players.findIndex((p) => !p.out) ? '' : 'ml-auto'}`} onClick={() => void leave()}>Keluar room</button>}
        </>}
      </div>
  )
  return (
    <main className={`${wide ? 'fixed inset-0 z-50 overflow-hidden p-1' : `${full ? 'fixed inset-0 z-50' : 'mx-auto h-[92dvh] max-w-6xl'} overflow-y-auto p-2`} flex flex-col gap-2 bg-mist text-ink`}>
      {tour && <TournamentNotice low />}
      {!wide && toolbar}
      {s.event && s.phase !== 'end' && s.round <= s.event.to && <EventPopup key={`${s.event.type}${s.event.region}${s.event.from}${s.round >= s.event.from}`} event={s.event} round={s.round} />}
      {s.phase === 'auction' && s.auction && session && !walking && !s.paused && <AuctionPopup auction={s.auction} players={s.players} me={room.me} code={session.code} token={session.token} />}
      {tall && turnHint && <p role="status" className="rounded-xl bg-[#ffd966] p-3 text-center text-sm font-medium text-[#10262f]">Putar HP kamu ke samping. Pastikan rotasi otomatis aktif.</p>}
      <div className={`flex min-h-0 min-w-0 flex-1 gap-2 ${wide ? 'flex-row' : 'flex-col max-sm:flex-none lg:flex-row'}`}>
        <div ref={view} className={`min-w-0 flex-1 ${wide ? 'min-h-0 overflow-hidden p-1' : 'min-h-[18rem] overflow-auto max-sm:flex-none'}`} style={{ touchAction: 'pan-x pan-y' }}>
          <Board jackpot={s.jackpot} fx={s.event && s.round >= s.event.from && s.round <= s.event.to ? s.event : undefined} tall={tall && !wide} wideHeight={wide ? wideHeight - 8 : undefined} onRoll={canTap ? () => { setPicked(null); void act('roll') } : undefined} players={s.players} owner={s.owner} level={s.level} turn={s.turn} size={wide ? size - 8 : size * zoom} rolling={rolling} dice={room.state.dice} round={s.round} deadline={s.phase === 'end' ? undefined : s.deadline} pausedAt={s.paused} picked={picked} onPick={setPicked} msg={s.msg} />
        </div>
        <aside className={`flex shrink-0 flex-col ${wide ? 'min-h-0 w-48 gap-1 overflow-y-auto' : 'gap-2 max-sm:contents lg:min-h-0 lg:w-72 lg:overflow-y-auto'}`}>
          <ul className={wide ? 'grid shrink-0 gap-1' : 'grid grid-cols-2 gap-2 max-sm:-order-1 max-sm:grid-cols-4 max-sm:gap-1 lg:grid-cols-1'}>
            {s.players.map((p, i) => (
              <li key={i} className={`rounded-xl border-2 bg-surface px-3 py-1.5 max-sm:min-w-0 max-sm:px-1.5 max-sm:py-1 ${wide ? 'flex min-w-0 items-center justify-between gap-1 !px-2 !py-0.5' : ''} ${p.out ? 'opacity-40' : ''}`} style={{ borderColor: s.turn === i && s.phase !== 'end' ? COLORS[i] : 'transparent' }}>
                <p className={`flex items-center gap-2 truncate text-sm max-sm:gap-1 max-sm:text-xs ${wide ? '!text-xs min-w-0' : ''}`}>
                  <Pawn color={COLORS[i]!} className="h-6 w-[18px] shrink-0 max-sm:h-4 max-sm:w-3" />
                  <span className="truncate">{p.name}{i === me ? ' (kamu)' : ''}</span>
                </p>
                <p className={`font-medium tabular-nums ${wide ? 'shrink-0 text-sm' : 'text-xl max-sm:text-base'}`}><Money value={p.money} /></p>
                {!p.out && p.from !== undefined && p.from !== p.pos && <p className={`truncate text-xs max-sm:hidden ${wide ? 'hidden' : ''}`}>{NAMES[p.from]} → {NAMES[p.pos]}</p>}
                <p className={`text-xs text-ink-soft max-sm:hidden ${wide ? 'hidden' : ''}`}>{p.out ? 'Keluar' : p.jail ? `Di penjara, gagal ${p.tries ?? 0}/3` : `${worth(i)} kota`}</p>
              </li>
            ))}
          </ul>
          <div className={`rounded-xl bg-surface text-sm ${wide ? 'order-1 px-2 py-1 text-xs' : 'px-3 py-2'}`}>
            <p className="font-medium">{NAMES[tile]}</p>
            <p className="text-ink-soft">
              {SPECIAL[tile]?.info ?? `Harga ${priceOf(tile)}, sewa ${owner !== undefined && (s.level?.[tile] ?? 1) >= 9 ? 3500 + ((s.level?.[tile] ?? 9) - 9) * 500 : Math.floor(priceOf(tile) / 4) * (owner === undefined ? 1 : (s.level?.[tile] ?? 1) * ((s.level?.[tile] ?? 1) >= 5 ? 3 : 1)) * (fullRegion ? 2 : 1)}${fullRegion && (s.level?.[tile] ?? 1) < 9 ? ' (wilayah lengkap, 2x)' : ''}, ${owner === undefined ? 'belum dimiliki' : `milik ${s.players[owner]?.name}, level ${s.level?.[tile] ?? 1} dari 12 (${(s.level?.[tile] ?? 1) < 5 ? `${s.level?.[tile] ?? 1} rumah` : (s.level?.[tile] ?? 1) < 9 ? `${(s.level?.[tile] ?? 5) - 4} hotel, sewa x3` : `${(s.level?.[tile] ?? 9) - 8} kota`})`}`}
            </p>
          </div>
          {s.phase === 'end' ? (
            <p role="status" className="rounded-xl bg-[#ffd966] p-4 text-center text-lg font-medium text-[#10262f]">{s.cancelled ? s.msg : `${s.players[s.winner ?? 0]?.name} jadi juragan!`}</p>
          ) : s.paused ? (
            <p role="status" className="rounded-xl bg-[#ffd966] p-4 text-center font-medium text-[#10262f]">⏸ Permainan dijeda admin, tunggu dilanjutkan</p>
          ) : (
            <div className="sticky bottom-0 z-30 flex gap-2 max-sm:bg-mist max-sm:py-1">
              {mine && s.phase === 'sell' ? (
                <div className="flex max-h-48 flex-1 flex-col gap-1.5 overflow-y-auto rounded-xl bg-surface p-2">
                  <p className="text-sm font-medium text-bad">Uangmu kurang {-(s.players[me]?.money ?? 0)}, jual properti</p>
                  <p role="timer" className="text-xs text-ink-soft">{Math.max(0, left)} detik lagi, lalu yang termurah dijual otomatis</p>
                  {Object.keys(s.owner).filter((k) => s.owner[k] === me).map((k) => (
                    <button key={k} className={btn} disabled={busy || moving} onClick={() => void act('sell', k)}>Jual {NAMES[Number(k)]} (+{priceOf(Number(k)) / 2})</button>
                  ))}
                </div>
              ) : mine && s.phase === 'buy' ? (
                <>
                  {SPECIAL[here] ? (
                    <p role="alert" className="flex-1 text-sm text-bad">{NAMES[here]} tidak bisa dibeli. Jalankan ulang supabase/031_juragan_kota.sql, lalu buat room baru</p>
                  ) : <button className={`${primary} min-h-14 flex-1 text-base`} disabled={busy || moving} onClick={() => { setPicked(null); void act('buy') }}>{takeover === undefined ? `Beli ${NAMES[here]} (${s.event?.type === 'diskon' && s.round >= s.event.from && s.round <= s.event.to && s.event.cells.includes(here) ? priceOf(here) / 2 + ', diskon' : priceOf(here)})` : `Ambil alih ${NAMES[here]} dari ${s.players[takeover]?.name} (${2 * priceOf(here) * (s.level?.[here] ?? 1)})`}</button>}
                  <button className={`${btn} min-h-14 bg-surface`} disabled={busy || moving} onClick={() => void act('skip')}>Lewati ({Math.max(0, left)})</button>
                </>
              ) : mine && s.players[me]?.jail ? (
                <>
                  <button className={`${primary} min-h-14 flex-1 text-base`} disabled={busy || moving} onClick={() => { setPicked(null); void act('roll') }}>{rolling ? 'Dadu berputar…' : walking ? 'Pion berjalan…' : `Lempar, butuh 12 (${Math.max(0, left)})`}</button>
                  <button className={`${btn} min-h-14 bg-surface`} disabled={busy || moving || s.players[me].money < 500} onClick={() => void act('pay')}>Bayar 500</button>
                </>
              ) : (
                <button className={`${primary} min-h-14 flex-1 text-base`} disabled={!mine || busy || moving} onClick={() => { setPicked(null); void act('roll') }}>{rolling ? 'Dadu berputar…' : walking ? 'Pion berjalan…' : `${mine ? 'Lempar dadu' : `Giliran ${s.players[s.turn]?.name}`}${turnKey ? ` (${Math.max(0, left)})` : ''}`}</button>
              )}
              {!mine && (room.idle ?? 0) > 120 && <button className={`${btn} bg-surface`} onClick={() => void act('timeout')}>Keluarkan yang diam</button>}
            </div>
          )}
          {wide && toolbar}
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          <details className={`rounded-xl bg-surface px-3 text-sm ${wide ? 'order-2 shrink-0' : ''}`}>
            <summary className="min-h-11 cursor-pointer content-center font-medium">Riwayat</summary>
            <ol className="max-h-40 space-y-1 overflow-y-auto pb-2 text-ink-soft">
              {s.log?.length ? s.log.map((m, i) => <li key={i}>{m}</li>).reverse() : <li>Belum ada kejadian</li>}
            </ol>
          </details>
        </aside>
      </div>
      {s.phase === 'end' && !moving && !shown?.cancelled && <Awards state={s} />}
      {s.phase === 'end' && !moving && (
        <div role="dialog" aria-modal="true" aria-label="Hasil akhir" className="fixed inset-0 z-[70] flex overflow-y-auto bg-black/70 p-4">
          <div className="m-auto flex w-full max-w-sm flex-col gap-3 rounded-[20px] bg-surface p-5 text-ink shadow-2xl">
            <h2 className="text-center text-2xl font-medium">{s.cancelled ? s.msg : `🏆 ${s.players[s.winner ?? 0]?.name} jadi juragan!`}</h2>
            {!s.cancelled && <>
            <ol className="space-y-2">
              {s.players
                .map((p, i) => ({ p, i, total: p.money + Object.keys(s.owner).filter((k) => s.owner[k] === i).reduce((n, k) => n + priceOf(Number(k)), 0) }))
                .sort((a, b) => Number(b.i === s.winner) - Number(a.i === s.winner) || Number(a.p.out) - Number(b.p.out) || b.total - a.total)
                .map(({ p, i, total }, rank) => (
                  <li key={i} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                    <span className="w-5 font-medium">{rank + 1}</span>
                    <span className="size-3 shrink-0 rounded-full" style={{ background: COLORS[i] }} />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="font-medium tabular-nums">{p.out ? 'Gugur' : total}</span>
                  </li>
                ))}
            </ol>
            <p className="text-center text-xs text-ink-soft">Total = uang + harga beli properti</p>
            {!tour && <button className={`${primary} min-h-14`} disabled={busy} onClick={() => { setPicked(null); void act('rematch') }}>Main lagi</button>}
            </>}
            {!tour && <button className={btn} onClick={() => void leave()}>Keluar room</button>}
            {tour && <Link className="text-center text-sm underline" to="/turnamen" onClick={() => save(null)}>Ke halaman turnamen</Link>}
            {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          </div>
        </div>
      )}
      <div role="status" className="pointer-events-none fixed inset-0 z-[60] flex items-start justify-center px-6 pt-[22dvh] [@media(max-height:540px)]:pt-2">
        {toast && !moving && s.phase !== 'end' && (
          <p className="max-w-sm rounded-[20px] border-2 border-white/80 bg-[#0b2e3a]/95 px-6 py-5 text-center text-xl font-medium text-white shadow-2xl motion-safe:animate-[pop_.3s_ease-out] sm:max-w-md sm:text-2xl">{toast}</p>
        )}
      </div>
    </main>
  )
}
