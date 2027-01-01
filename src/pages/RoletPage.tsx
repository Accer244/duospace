import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Meja } from '@/components/rolet/Meja'
import { Roda } from '@/components/rolet/Roda'
import { warna } from '@/components/rolet/meja'
import '@/components/rolet/rolet.css'
import { getSupabase } from '@/lib/supabase'
import { CODE_RE, normalizeCode } from '@/services/chessRoomService'

type View = {
  code: string; admin: boolean; open: boolean; min: number; max: number
  me: { name: string; chips: number; bet: Record<string, number> | null; round: number | null; taruh: number | null; win: number | null } | null
  round: number; hit: number | null; ready: number
  players: { id: number; name: string; chips: number; bet: number }[] | null
  log: { at: string; note: string }[]
}
const KUNCI = 'duospace-rolet'
const CHIP = [10, 50, 100, 500]
const GALAT: Record<string, string> = {
  admin: 'Hanya admin yang boleh.', not_found: 'Meja tidak ditemukan.', name: 'Isi nama dulu.', taken: 'Nama sudah dipakai.', full: 'Meja sudah penuh.',
  closed: 'Meja sedang ditutup admin.', bet: 'Taruhan tidak sah.', limit: 'Taruhan di luar batas meja.', chips: 'Chip tidak cukup.',
  spinning: 'Roda masih berputar, tunggu sebentar.', nobet: 'Minimal 1 pemain harus memasang taruhan.',
}
const tombol = 'min-h-11 rounded-xl bg-sky-deep px-4 text-sm font-medium text-on-accent disabled:opacity-40'
const tipis = 'min-h-11 rounded-xl border border-line bg-surface px-4 text-sm font-medium disabled:opacity-40'
const isian = 'min-h-11 w-full min-w-0 rounded-xl border border-line bg-surface-2 px-3 text-base'
const angka = (n: number) => n.toLocaleString('id-ID')

function muat(): { code: string; token: string } | null {
  try {
    return JSON.parse(localStorage.getItem(KUNCI) ?? 'null')
  } catch {
    return null
  }
}

export function RoletAdminPage() {
  return <RoletPage admin />
}

export function RoletPage({ admin = false }: { admin?: boolean }) {
  const [sesi, setSesi] = useState(() => (admin ? null : muat()))
  const [view, setView] = useState<View | null>(null)
  const [galat, setGalat] = useState('')
  const [buka, setBuka] = useState<boolean | null>(null)
  useEffect(() => {
    if (admin) return
    const cek = () => void getSupabase().rpc('roulette_menu').then(({ data, error }) => {
      setBuka(data === true)
      if (error) setGalat('Jalankan dulu supabase/064_rolet_menu.sql')
    })
    cek()
    const id = setInterval(cek, 3000)
    return () => clearInterval(id)
  }, [admin])
  // nomor putaran yang sudah ditampilkan; putaran baru dianimasikan dulu
  const tampil = useRef<number | null>(null)
  const [tunda, setTunda] = useState<View | null>(null)
  const [baru, setBaru] = useState(false)
  const terima = useCallback((v: View) => {
    if (tampil.current !== null && v.round < tampil.current) return
    if (tampil.current !== null && v.round > tampil.current) {
      setBaru(false)
      setTunda(v)
    } else setView(v)
    tampil.current = v.round
  }, [])
  const sedang = useRef(false)
  sedang.current = !!tunda

  const panggil = useCallback(async (action: string, s: { code: string; token: string } | null, arg?: object) => {
    const { data, error } = await getSupabase().rpc('roulette', { p_action: action, p_code: s?.code ?? null, p_token: s?.token ?? null, p_arg: arg ?? null })
    if (error) {
      setGalat(error.code === 'PGRST202' ? 'Jalankan dulu supabase/062_rolet.sql' : 'Tidak bisa terhubung.')
      return null
    }
    if (data.error) {
      setGalat(GALAT[data.error] ?? 'Permintaan ditolak.')
      return null
    }
    if (action !== 'state') setGalat('')
    return data as View
  }, [])

  // admin: ambil (atau buat) mejanya
  useEffect(() => {
    if (!admin) return
    void panggil('create', null).then((v) => {
      if (!v) return
      terima(v)
      setSesi({ code: v.code, token: crypto.randomUUID() })
    })
  }, [admin, panggil, terima])

  useEffect(() => {
    if (!sesi) return
    const ambil = () => {
      if (document.hidden || sedang.current) return
      void panggil('state', sesi).then((v) => { if (v && !sedang.current) terima(v) })
    }
    ambil()
    const id = setInterval(ambil, 1500)
    return () => clearInterval(id)
  }, [sesi, panggil, terima])

  const kirim = async (a: string, arg: object = {}) => {
    const v = await panggil(a, sesi, arg)
    if (v) terima(v)
    return !!v
  }

  return (
    <div className="rolet min-h-dvh">
    <main className="mx-auto max-w-md p-3 landscape:max-w-3xl">
      {tunda && tunda.hit !== null && <Roda key={tunda.round} hit={tunda.hit} putar selesai={() => { setView(tunda); setTunda(null); setBaru(true) }} />}
      <div className="flex items-center gap-3">
        <Link to={admin ? '/dashboard' : '/game'} className={`${tipis} content-center`}>← Kembali</Link>
        <h1 className="text-lg font-medium">Rolet{admin && ' · Admin'}</h1>
        {view && <span className="ml-auto text-sm text-ink-soft">Kode <b className="tracking-widest text-ink">{view.code}</b></span>}
      </div>
      <p className="mt-1 text-xs text-ink-soft">Chip mainan, bukan uang, tidak bisa ditukar. Hasil putaran acak.</p>
      {galat && <p role="alert" className="mt-2 text-sm text-bad">{galat}</p>}
      {view && (admin || view.open) && view.hit !== null && (
        <div className="mt-3 text-center" role="status">
          <div key={view.round} className="rolet-hasil" style={{ background: warna(view.hit) }}>{view.hit}</div>
          {!admin && view.me?.round === view.round && (
            <p className="text-lg font-medium">{view.me.win ? `Kamu terima ${angka(view.me.win)} chip!` : `Kalah ${angka(view.me.taruh ?? 0)} chip`}</p>
          )}
          {baru && <p className="text-xs text-ink-soft">Putaran ke-{view.round}</p>}
        </div>
      )}
      {view && admin && <Admin view={view} kirim={kirim} />}
      {view && !admin && view.me && !view.open && <p role="status" className="mt-4 rounded-2xl border border-line bg-surface p-4 text-center">Meja sedang ditutup. Tunggu admin membukanya.</p>}
      {view && !admin && view.me && view.open && <Main view={view} pasang={(bet) => kirim('bet', bet)} />}
      {!admin && !view?.me && buka === false && <p role="status" className="mt-4 rounded-2xl border border-line bg-surface p-4 text-center">Rolet belum dibuka admin.</p>}
      {!admin && !view?.me && buka && (
        <Gabung onGabung={async (code, name) => {
          const s = { code, token: sesi?.code === code ? sesi.token : crypto.randomUUID() }
          const v = await panggil('join', s, { name })
          if (!v) return
          try {
            localStorage.setItem(KUNCI, JSON.stringify(s))
          } catch {
            /* penyimpanan diblokir */
          }
          terima(v)
          setSesi(s)
        }} />
      )}
      {view && <Riwayat log={view.log} />}
    </main>
    </div>
  )
}

function Gabung({ onGabung }: { onGabung: (code: string, name: string) => void }) {
  const [nama, setNama] = useState('')
  const [kode, setKode] = useState('')
  return (
    <form className="mt-3 flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4" onSubmit={(e) => { e.preventDefault(); onGabung(kode, nama.trim()) }}>
      <input className={isian} aria-label="Nama kamu" placeholder="Nama kamu" maxLength={14} value={nama} onChange={(e) => setNama(e.target.value)} />
      <input className={`${isian} uppercase placeholder:normal-case`} aria-label="Kode meja" placeholder="Kode meja dari admin" autoComplete="off" value={kode} onChange={(e) => setKode(normalizeCode(e.target.value))} />
      <button className={tombol} disabled={!nama.trim() || !CODE_RE.test(kode)}>Masuk meja</button>
    </form>
  )
}

function Main({ view, pasang }: { view: View; pasang: (bet: object) => Promise<boolean> }) {
  const [chip, setChip] = useState(CHIP[0])
  const [draf, setBet] = useState<Record<string, number>>({})
  const terkunci = view.me?.bet
  const bet = terkunci ?? draf
  const total = Object.values(bet).reduce((a, b) => a + b, 0)
  const chips = view.me?.chips ?? 0
  const taruh = (k: string) => {
    const baru = Math.min(view.max, Math.max(view.min, (bet[k] ?? 0) + chip))
    if (total - (bet[k] ?? 0) + baru <= chips) setBet({ ...bet, [k]: baru })
  }

  return (
    <>
      <p className="mt-2 flex justify-between text-sm"><span>{view.me?.name}: <b>{angka(chips)}</b> chip</span><span className="text-ink-soft">Batas {angka(view.min)}–{angka(view.max)} per kotak</span></p>
      <p role="status" className="mt-2 min-h-6 text-center font-medium">
        {!view.open ? 'Meja ditutup admin.' : terkunci ? `Taruhan terpasang. Menunggu admin memulai (${view.ready} pemain siap)…` : 'Pilih chip, ketuk kotak, lalu pasang taruhan.'}
      </p>
      <div className="mt-2 flex gap-2">
        {CHIP.map((c) => <button key={c} aria-pressed={chip === c} className={`${chip === c ? tombol : tipis} flex-1 px-0`} onClick={() => setChip(c)}>{c}</button>)}
      </div>
      <div className="mt-2"><Meja bet={bet} mati={!!terkunci || !view.open} taruh={taruh} /></div>
      <p className="mt-1 text-center text-xs text-ink-soft landscape:hidden">Geser meja ke samping, atau miringkan HP.</p>
      <div className="sticky bottom-0 -mx-3 mt-2 flex gap-2 border-t border-line bg-surface p-3">
        {terkunci ? (
          <button className={`${tipis} flex-1`} onClick={() => { setBet(terkunci); void pasang({}) }}>Ubah taruhan</button>
        ) : (
          <>
            <button className={tipis} disabled={!total} onClick={() => setBet({})}>Hapus</button>
            <button className={`${tombol} flex-1`} disabled={!total || total > chips || !view.open} onClick={() => void pasang(bet).then((ok) => { if (ok) setBet({}) })}>Pasang taruhan {angka(total)}</button>
          </>
        )}
      </div>
    </>
  )
}

function Admin({ view, kirim }: { view: View; kirim: (action: string, arg?: object) => Promise<boolean> }) {
  const [min, setMin] = useState(String(view.min))
  const [max, setMax] = useState(String(view.max))
  const [jumlah, setJumlah] = useState('500')
  const n = Math.max(0, Math.trunc(Number(jumlah) || 0))
  return (
    <>
      <div className="mt-3"><Roda hit={view.hit ?? 0} /></div>
      <button className={`${tombol} mt-3 min-h-14 w-full text-lg`} disabled={!view.ready || !view.open} onClick={() => void kirim('spin')}>
        {view.ready ? `Mulai putar · ${view.ready} pemain siap` : 'Menunggu minimal 1 taruhan'}
      </button>
      <section className="mt-3 rounded-2xl border border-line bg-surface p-4 text-sm">
        <p>Bagikan alamat <b>/rolet</b> dan kode <b className="tracking-widest">{view.code}</b> ke pemain.</p>
        <button className={`${view.open ? tipis : tombol} mt-2 w-full`} onClick={() => void kirim('open', { open: !view.open })}>{view.open ? 'Tutup meja (sembunyikan dari /game)' : 'Buka meja (tampilkan di /game)'}</button>
        <form className="mt-3 grid grid-cols-[1fr_1fr_auto] items-end gap-2" onSubmit={(e) => { e.preventDefault(); void kirim('limits', { min: Math.trunc(Number(min)), max: Math.trunc(Number(max)) }) }}>
          <label>Taruhan min<input className={isian} inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} /></label>
          <label>Taruhan maks<input className={isian} inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} /></label>
          <button className={tipis}>Simpan</button>
        </form>
      </section>
      <section className="mt-3 rounded-2xl border border-line bg-surface p-4 text-sm">
        <label>Jumlah chip untuk ditambah atau dikurangi<input className={isian} inputMode="numeric" value={jumlah} onChange={(e) => setJumlah(e.target.value)} /></label>
        {!view.players?.length && <p className="mt-2 text-ink-soft">Belum ada pemain.</p>}
        {view.players?.map((p) => (
          <div key={p.id} className="mt-2 flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate">{p.name}: <b>{angka(p.chips)}</b>{p.bet > 0 && <span className="text-ink-soft"> · taruh {angka(p.bet)}</span>}</span>
            <button className={tipis} aria-label={`Kurangi chip ${p.name}`} disabled={!n} onClick={() => void kirim('chips', { id: p.id, delta: -n })}>−</button>
            <button className={tombol} aria-label={`Tambah chip ${p.name}`} disabled={!n} onClick={() => void kirim('chips', { id: p.id, delta: n })}>+</button>
          </div>
        ))}
      </section>
    </>
  )
}

function Riwayat({ log }: { log: View['log'] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="min-h-11 content-center">Riwayat ({log.length})</summary>
      <ul className="text-ink-soft">
        {log.map((l, i) => <li key={i}>{new Date(l.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} · {l.note}</li>)}
      </ul>
    </details>
  )
}
