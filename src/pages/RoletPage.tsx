import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Meja } from '@/components/rolet/Meja'
import { Roda } from '@/components/rolet/Roda'
import { RODA, warna } from '@/components/rolet/meja'
import { getSupabase } from '@/lib/supabase'
import { CODE_RE, normalizeCode } from '@/services/chessRoomService'

type View = {
  code: string; admin: boolean; open: boolean; min: number; max: number
  me: { name: string; chips: number } | null
  hit: number | null; win: number | null
  players: { id: number; name: string; chips: number }[] | null
  log: { at: string; note: string }[]
}
const KUNCI = 'duospace-rolet'
const CHIP = [10, 50, 100, 500]
const GALAT: Record<string, string> = {
  admin: 'Hanya admin yang boleh.', not_found: 'Meja tidak ditemukan.', name: 'Isi nama dulu.', taken: 'Nama sudah dipakai.', full: 'Meja sudah penuh.',
  closed: 'Meja sedang ditutup admin.', bet: 'Taruhan tidak sah.', limit: 'Taruhan di luar batas meja.', chips: 'Chip tidak cukup.',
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
  const sibuk = useRef(false)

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
      setView(v)
      setSesi({ code: v.code, token: crypto.randomUUID() })
    })
  }, [admin, panggil])

  useEffect(() => {
    if (!sesi) return
    const ambil = () => {
      if (document.hidden || sibuk.current) return
      void panggil('state', sesi).then((v) => { if (v && !sibuk.current) setView(v) })
    }
    ambil()
    const id = setInterval(ambil, 3000)
    return () => clearInterval(id)
  }, [sesi, panggil])

  return (
    <main className="mx-auto min-h-dvh max-w-md bg-mist p-3 text-ink landscape:max-w-3xl">
      <div className="flex items-center gap-3">
        <Link to={admin ? '/dashboard' : '/game'} className={`${tipis} content-center`}>← Kembali</Link>
        <h1 className="text-lg font-medium">Rolet{admin && ' · Admin'}</h1>
        {view && <span className="ml-auto text-sm text-ink-soft">Kode <b className="tracking-widest text-ink">{view.code}</b></span>}
      </div>
      <p className="mt-1 text-xs text-ink-soft">Chip mainan, bukan uang, tidak bisa ditukar. Hasil putaran acak.</p>
      {galat && <p role="alert" className="mt-2 text-sm text-bad">{galat}</p>}
      {view && admin && <Admin view={view} kirim={async (a, arg) => { const v = await panggil(a, sesi, arg); if (v) setView(v) }} />}
      {view && !admin && view.me && sesi && <Main view={view} sibuk={sibuk} putar={(bet) => panggil('spin', sesi, bet)} selesai={setView} />}
      {!admin && !view?.me && (
        <Gabung onGabung={async (code, name) => {
          const s = { code, token: sesi?.code === code ? sesi.token : crypto.randomUUID() }
          const v = await panggil('join', s, { name })
          if (!v) return
          try {
            localStorage.setItem(KUNCI, JSON.stringify(s))
          } catch {
            /* penyimpanan diblokir */
          }
          setView(v)
          setSesi(s)
        }} />
      )}
      {view && <Riwayat log={view.log} />}
    </main>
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

function Main({ view, sibuk, putar, selesai }: { view: View; sibuk: { current: boolean }; putar: (bet: object) => Promise<View | null>; selesai: (v: View) => void }) {
  const [chip, setChip] = useState(CHIP[0])
  const [bet, setBet] = useState<Record<string, number>>({})
  const [roda, setRoda] = useState({ putaran: 0, bola: 0 })
  const [berputar, setBerputar] = useState(false)
  const [hasil, setHasil] = useState<{ hit: number; win: number; taruh: number } | null>(null)
  const jeda = useRef(0)
  const bidangRoda = useRef<HTMLDivElement>(null)
  useEffect(() => () => { clearTimeout(jeda.current); sibuk.current = false }, [sibuk])

  const total = Object.values(bet).reduce((a, b) => a + b, 0)
  const chips = view.me?.chips ?? 0
  const taruh = (k: string) => {
    const baru = Math.min(view.max, Math.max(view.min, (bet[k] ?? 0) + chip))
    if (total - (bet[k] ?? 0) + baru <= chips) setBet({ ...bet, [k]: baru })
  }

  async function jalan() {
    sibuk.current = true
    setBerputar(true)
    setHasil(null)
    // meja panjang di HP: naikkan layar agar roda terlihat
    bidangRoda.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    const v = await putar(bet)
    if (!v || v.hit === null) {
      sibuk.current = false
      return setBerputar(false)
    }
    // roda berhenti dengan angka hasil tepat di bawah bola (atas)
    const sasaran = -RODA.indexOf(v.hit) * (360 / RODA.length)
    setRoda((r) => ({ putaran: r.putaran + 1440 + ((((sasaran - r.putaran) % 360) + 360) % 360), bola: r.bola - 1800 }))
    // saldo dan riwayat baru ditampilkan setelah roda berhenti
    jeda.current = window.setTimeout(() => {
      sibuk.current = false
      setBerputar(false)
      setHasil({ hit: v.hit!, win: v.win ?? 0, taruh: total })
      selesai(v)
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 4100)
  }

  return (
    <>
      <p className="mt-2 flex justify-between text-sm"><span>{view.me?.name}: <b>{angka(chips)}</b> chip</span><span className="text-ink-soft">Batas {angka(view.min)}–{angka(view.max)} per kotak</span></p>
      <div ref={bidangRoda} className="mt-2 scroll-mt-2"><Roda {...roda} /></div>
      <p role="status" className="mt-2 min-h-6 text-center font-medium">
        {!view.open ? 'Meja ditutup admin.' : berputar ? 'Bola berputar…' : hasil ? <>Keluar <span className="rounded px-2 text-white" style={{ background: warna(hasil.hit) }}>{hasil.hit}</span> · {hasil.win ? `kamu terima ${angka(hasil.win)}` : `kalah ${angka(hasil.taruh)}`}</> : 'Pilih chip, lalu ketuk kotak di meja.'}
      </p>
      <div className="mt-2 flex gap-2">
        {CHIP.map((c) => <button key={c} aria-pressed={chip === c} className={`${chip === c ? tombol : tipis} flex-1 px-0`} onClick={() => setChip(c)}>{c}</button>)}
      </div>
      <div className="mt-2"><Meja bet={bet} mati={berputar} taruh={taruh} /></div>
      <p className="mt-1 text-center text-xs text-ink-soft landscape:hidden">Geser meja ke samping, atau miringkan HP.</p>
      <div className="sticky bottom-0 -mx-3 mt-2 flex gap-2 border-t border-line bg-surface p-3">
        <button className={tipis} disabled={berputar || !total} onClick={() => setBet({})}>Hapus</button>
        <button className={`${tombol} flex-1`} disabled={berputar || !total || total > chips || !view.open} onClick={() => void jalan()}>Putar · taruhan {angka(total)}</button>
      </div>
    </>
  )
}

function Admin({ view, kirim }: { view: View; kirim: (action: string, arg: object) => Promise<void> }) {
  const [min, setMin] = useState(String(view.min))
  const [max, setMax] = useState(String(view.max))
  const [jumlah, setJumlah] = useState('500')
  const n = Math.max(0, Math.trunc(Number(jumlah) || 0))
  return (
    <>
      <section className="mt-3 rounded-2xl border border-line bg-surface p-4 text-sm">
        <p>Bagikan alamat <b>/rolet</b> dan kode <b className="tracking-widest">{view.code}</b> ke pemain.</p>
        <button className={`${view.open ? tipis : tombol} mt-2 w-full`} onClick={() => void kirim('open', { open: !view.open })}>{view.open ? 'Tutup meja' : 'Buka meja'}</button>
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
            <span className="min-w-0 flex-1 truncate">{p.name}: <b>{angka(p.chips)}</b></span>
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
