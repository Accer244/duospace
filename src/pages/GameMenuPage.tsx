import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { PublicHeader } from '@/components/public/PublicHeader'
import { ClaimCard, loadTickets } from '@/components/tournament/Prize'
import { useAuth } from '@/hooks/useAuth'
import { getSupabase } from '@/lib/supabase'
import { CODE_RE, normalizeCode } from '@/services/chessRoomService'

const GAMES = [
  { to: '/catur', name: 'Catur', info: '1–2 pemain', desc: 'Lawan komputer, atau online dengan kode room', action: 'Main catur' },
  { to: '/monopoli', name: 'Juragan Kota', info: '2–4 pemain', desc: 'Beli kota dan tarik sewa. Lawan komputer atau online', action: 'Main Juragan Kota' },
  { to: '/ular-tangga', name: 'Ular Tangga', info: '2–4 pemain', desc: 'Berhenti pas di petak 100. Lawan komputer atau online', action: 'Main Ular Tangga' },
  { to: '/love-blast', name: 'LOVE BLAST', info: '1 pemain', desc: 'Puzzle balok dengan foto pasangan', action: 'Play LOVE BLAST' },
  { to: '/onit', name: 'Onit', info: '1 pemain', desc: 'Hubungkan dua foto yang sama', action: 'Main Onit' },
  { to: '/galatama', name: 'Juragan Galatama', info: '1 pemain', desc: 'Kelola pemancingan milikmu', action: 'Main Galatama' },
  { to: '/kontrakan', name: 'Juragan Kontrakan', info: '1 pemain', desc: 'Isi petak, terima penyewa, tagih sewa', action: 'Main Kontrakan' },
  { to: '/rolet', name: 'Rolet', info: 'Online, chip mainan', desc: 'Tebak angka di meja. Masuk dengan kode dari admin', action: 'Main Rolet' },
]

// Miniatur papan: catur berupa kotak selang-seling, Juragan Kota berupa lintasan keliling dengan pion.
function Board({ to }: { to: string }) {
  const chess = to === '/catur'
  return (
    <div aria-hidden="true" className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border border-line">
      {Array.from({ length: 64 }, (_, i) => {
        const r = Math.floor(i / 8)
        const c = i % 8
        const ring = r === 0 || r === 7 || c === 0 || c === 7
        if (to === '/love-blast') return <span key={i} style={{ background: [9, 10, 13, 14, 17, 18, 19, 20, 21, 22, 26, 27, 28, 29, 35, 36].includes(i) ? '#e58fb8' : '#efe7fb' }} />
        if (to === '/galatama') return <span key={i} style={{ background: (r + c) % 4 ? '#2b4a8c' : '#7fd8ff' }} />
        if (to === '/kontrakan') return <span key={i} style={{ background: r % 4 === 0 || c % 4 === 0 ? '#8a5a3c' : r < 4 ? '#f4d9a8' : '#d9e4ec' }} />
        if (to === '/rolet') return <span key={i} style={{ background: !ring && (r + c) % 2 ? '#caa35a' : (r + c) % 2 ? '#c5252c' : ring ? '#1c1c20' : '#8a6328' }} />
        if (to === '/onit') return <span key={i} style={{ background: (r + c) % 3 ? '#efe7fb' : '#8b76c9' }} />
        if (to === '/ular-tangga') return <span key={i} className={(r + c) % 2 ? 'bg-sky-deep' : 'bg-surface'}>{[9, 18, 27, 44, 53, 62].includes(i) && <span className="block size-full bg-[#d99a00]" />}</span>
        const tone = chess ? ((r + c) % 2 ? 'bg-sky-deep' : 'bg-surface') : ring ? 'border border-line bg-surface' : 'bg-surface-2'
        const pawn = chess ? '' : ({ 2: '#dc2626', 31: '#16a34a', 58: '#d97706', 61: '#2563eb' } as Record<number, string>)[i]
        return (
          <span key={i} className={`flex items-center justify-center ${tone}`}>
            {pawn && <span className="size-2/3 rounded-full" style={{ background: pawn }} />}
          </span>
        )
      })}
    </div>
  )
}

const field = 'min-h-11 min-w-0 rounded-xl border border-line bg-surface-2 px-3 text-base'

// Satu form untuk turnamen apa pun: jenis permainannya ditentukan admin lewat kode.
function JoinTournament() {
  const [params] = useSearchParams()
  const [name, setName] = useState(() => params.get('nama')?.slice(0, 14) ?? '')
  const [code, setCode] = useState(() => normalizeCode(params.get('kode') ?? ''))
  // pesan gagal gabung yang dikirim balik oleh halaman turnamen
  const error = (useLocation().state as { error?: string } | null)?.error
  const navigate = useNavigate()
  return (
    <form className="mt-4 rounded-[20px] border border-line bg-surface p-4" onSubmit={(e) => {
      e.preventDefault()
      void navigate(`/turnamen?${new URLSearchParams({ kode: code, nama: name.trim() }).toString()}`)
    }}>
      <h2 className="text-lg font-medium">🏆 Gabung turnamen</h2>
      <p className="text-sm text-ink-soft">Isi nama dan kode room dari admin.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input className={field} aria-label="Nama kamu" placeholder="Nama kamu" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
        <input className={`${field} uppercase placeholder:normal-case`} aria-label="Kode room turnamen" placeholder="Kode room" autoComplete="off" value={code} onChange={(e) => setCode(normalizeCode(e.target.value))} />
        <button className="min-h-11 rounded-xl bg-sky-deep px-4 text-sm font-medium text-on-accent disabled:opacity-40" disabled={!name.trim() || !CODE_RE.test(code)}>Gabung</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
    </form>
  )
}

export function GameMenuPage() {
  const { session } = useAuth()
  const [params] = useSearchParams()
  // null = belum tahu; gagal dimuat dianggap tampil
  const [hideTour, setHideTour] = useState<boolean | null>(null)
  useEffect(() => {
    try {
      void getSupabase().rpc('game_menu', { p_hide: null }).then(({ data }) => setHideTour(data?.hide_tour === true))
    } catch {
      setHideTour(false)
    }
  }, [])
  // Rolet hanya tampil selama ada meja yang dibuka admin
  const [rolet, setRolet] = useState(false)
  useEffect(() => {
    const cek = () => {
      try {
        void getSupabase().rpc('roulette_menu').then(({ data }) => setRolet(data === true))
      } catch {
        setRolet(false)
      }
    }
    cek()
    const id = setInterval(cek, 5000)
    return () => clearInterval(id)
  }, [])
  // Tautan undangan catur lama (/game?room=KODE) tetap berfungsi.
  if (params.has('room')) return <Navigate to={`/catur?${params.toString()}`} replace />

  return (
    <div className="min-h-dvh bg-mist text-ink">
      <PublicHeader member={!!session} backTo="/dashboard" current="game" />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-medium">Mau main apa?</h1>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {GAMES.filter((g) => g.to !== '/rolet' || rolet).map((g) => (
            <li key={g.to}>
              <Link to={g.to} className="flex h-full gap-4 rounded-[20px] border border-line bg-surface p-4 hover:border-sky-deep sm:flex-col">
                <div className="w-28 shrink-0 sm:w-full"><Board to={g.to} /></div>
                <div className="flex flex-1 flex-col gap-1">
                  <h2 className="text-lg font-medium">{g.name}</h2>
                  <p className="text-sm text-ink-soft">{g.info}</p>
                  <p className="text-sm text-ink-soft">{g.desc}</p>
                  <span className="mt-auto inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-deep px-4 text-sm font-medium text-on-accent">{g.action}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {loadTickets().map((t) => <div key={t.code + t.token} className="mt-4"><ClaimCard {...t} /></div>)}
        {(hideTour === false || params.has('kode')) && <JoinTournament />}
      </main>
    </div>
  )
}
