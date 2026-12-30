import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Coins, Fish, Star, Users, X } from 'lucide-react'
import { AWAL, BELI, IKAN, MAX, buka, hargaPerluas, kapasitas, langkah, peminat, perluas, tebar, total, type Usaha } from '@/components/galatama/engine'
import { NAMA_LEVEL, buatDunia, type Tempat } from '@/components/galatama/dunia'
import '@/components/galatama/galatama.css'

const KUNCI = 'galatama:usaha'
const JUDUL: Record<Tempat, string> = { toko: 'Toko Ikan', loket: 'Loket Tiket', kantor: 'Perluasan Kolam' }
const BONUS = ['Dermaga, bangku, dan pagar', 'Tepi beton, gazebo, dan lampu taman', 'Warung makan dan umbul-umbul', 'Air mancur emas dan lampu hias']

function muat(): Usaha {
  try {
    const u = { ...AWAL, ...(JSON.parse(localStorage.getItem(KUNCI) ?? '{}') as Partial<Usaha>) }
    const sah = [u.koin, u.level, u.tiket, u.hargaKg, u.sisa, u.nama_baik, u.hari].every(Number.isFinite)
    return sah && u.level >= 1 && u.level <= MAX && Array.isArray(u.stok) && Array.isArray(u.pemancing) ? u : AWAL
  } catch { return AWAL }
}

export function GalatamaPage() {
  const [u, setU] = useState(muat)
  const [dekat, setDekat] = useState<Tempat | null>(null)
  const [panel, setPanel] = useState<Tempat | null>(null)
  const [gagal, setGagal] = useState(false)
  const wadah = useRef<HTMLDivElement>(null)
  const knop = useRef<HTMLElement>(null)
  const kendali = useRef({ x: 0, y: 0 })
  const live = useRef(u)

  useEffect(() => {
    live.current = u
    try { localStorage.setItem(KUNCI, JSON.stringify(u)) } catch { /* diblokir */ }
  }, [u])
  useEffect(() => {
    if (!u.sisa) return
    const id = setTimeout(() => setU(langkah(u)), 1000)
    return () => clearTimeout(id)
  }, [u])
  useEffect(() => {
    try { return buatDunia(wadah.current!, () => live.current, kendali.current, (t) => { setDekat(t); setPanel(null) }) }
    catch { setGagal(true) }
  }, [])
  // Panel terbuka: hentikan stik yang mungkin masih tertahan.
  useEffect(() => { if (panel) geser(0, 0) }, [panel])

  function geser(x: number, y: number) {
    kendali.current.x = x
    kendali.current.y = y
    if (knop.current) knop.current.style.transform = `translate(${x * 36}px, ${y * 36}px)`
  }
  function stik(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left - r.width / 2) / 36, y = (e.clientY - r.top - r.height / 2) / 36
    const p = Math.max(1, Math.hypot(x, y))
    geser(x / p, y / p)
  }

  const ada = total(u.stok)
  const bangkrut = !u.sisa && !ada && u.koin < IKAN[0].modal * BELI
  const atur = (label: string, k: 'tiket' | 'hargaKg', min: number, max: number) => (
    <label className="gl-atur">
      <span>{label}: <b>{u[k]} koin</b></span>
      <input type="range" min={min} max={max} value={u[k]} disabled={!!u.sisa} onChange={(e) => setU({ ...u, [k]: Number(e.target.value) })} />
    </label>
  )

  return (
    <div className="gl-page">
      <div ref={wadah} className="gl-dunia" role="img" aria-label="Area pemancingan 3D" />
      {gagal && <p className="gl-panel gl-petunjuk" role="alert">Tampilan 3D tidak didukung perangkat ini.</p>}
      <div className="gl-atas">
        <div className="gl-baris">
          <Link to="/game" className="gl-panel gl-chip" aria-label="Kembali ke menu permainan"><ArrowLeft /></Link>
          <span className="gl-panel gl-chip" title="Koin"><Coins />{u.koin}</span>
          <span className="gl-panel gl-chip" title="Ikan di kolam"><Fish />{ada}/{kapasitas(u.level)}</span>
          <span className="gl-panel gl-chip" title="Nama baik"><Star />{u.nama_baik}</span>
          <span className="gl-panel gl-chip" title="Hari"><CalendarDays />{u.hari}</span>
          {!!u.sisa && <span className="gl-panel gl-chip" title="Pemancing"><Users />{u.pemancing.length} · {u.sisa} dtk</span>}
        </div>
        {!!u.sisa && <div className="gl-waktu"><i style={{ width: `${u.sisa * 2.5}%` }} /></div>}
        <p className="gl-panel gl-laporan" role="status">Lv {u.level} {NAMA_LEVEL[u.level - 1]}. {u.laporan}</p>
      </div>

      {!panel && (
        <>
          <div className="gl-stik" aria-label="Stik jalan"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); stik(e) }} onPointerMove={stik}
            onPointerUp={() => geser(0, 0)} onPointerCancel={() => geser(0, 0)}>
            <i ref={knop} />
          </div>
          {dekat ? (
            <button type="button" className="gl-btn gl-aksi" onClick={() => setPanel(dekat)}>Buka {JUDUL[dekat]}</button>
          ) : (
            <p className="gl-panel gl-petunjuk">Jalan ke Toko Ikan untuk tebar ikan, lalu ke Loket untuk buka. Geser layar untuk memutar kamera. Komputer: WASD.</p>
          )}
        </>
      )}

      {panel && (
        <section className="gl-panel gl-lembar" aria-label={JUDUL[panel]}>
          <header>
            <h2>{JUDUL[panel]}</h2>
            <button type="button" className="gl-btn" aria-label="Tutup" onClick={() => setPanel(null)}><X /></button>
          </header>
          {panel === 'toko' && (
            <>
              <p>Sekali tebar {BELI} ekor. Kolam berisi {ada} dari {kapasitas(u.level)}.</p>
              {IKAN.map((f, i) => (
                <button type="button" key={f.nama} className="gl-btn gl-toko" disabled={!!u.sisa || u.koin < f.modal * BELI || ada + BELI > kapasitas(u.level)} onClick={() => setU(tebar(u, i))}>
                  <span>{f.nama} ({f.kg} kg)<small>di kolam: {u.stok[i]} ekor</small></span><b>{f.modal * BELI} koin</b>
                </button>
              ))}
            </>
          )}
          {panel === 'loket' && (
            <>
              {atur('Tiket masuk', 'tiket', 10, 80)}
              {atur('Ikan per kg', 'hargaKg', 10, 40)}
              {bangkrut ? (
                <button type="button" className="gl-btn gl-toko" onClick={() => setU({ ...u, koin: 300 })}>Pinjam modal (jadi 300 koin)</button>
              ) : (
                <button type="button" className="gl-btn gl-toko" disabled={!!u.sisa || !ada} onClick={() => { setU(buka(u)); if (peminat(u)) setPanel(null) }}>
                  {u.sisa ? 'Pemancing sedang mancing…' : ada ? `Buka pemancingan (±${peminat(u)} orang)` : 'Kolam kosong, beli ikan dulu'}
                </button>
              )}
              <ul>
                {u.pemancing.map((p) => <li key={p.nama}><span>{p.nama}</span><span>{p.ekor} ekor · {p.kg.toFixed(1)} kg{u.sisa ? '' : ` · bayar ${Math.round(p.kg * u.hargaKg)}`}</span></li>)}
              </ul>
            </>
          )}
          {panel === 'kantor' && (
            <>
              <p>Lv {u.level}: {NAMA_LEVEL[u.level - 1]}. {u.level < MAX ? `Berikutnya ${NAMA_LEVEL[u.level]}: kolam lebih besar, ${BONUS[u.level - 1].toLowerCase()}.` : 'Sudah level tertinggi.'}</p>
              <button type="button" className="gl-btn gl-toko" disabled={!!u.sisa || u.level >= MAX || u.koin < hargaPerluas(u.level)} onClick={() => { setU(perluas(u)); setPanel(null) }}>
                <span>Perluas kolam</span><b>{u.level >= MAX ? 'Maks' : `${hargaPerluas(u.level)} koin`}</b>
              </button>
            </>
          )}
        </section>
      )}
    </div>
  )
}
