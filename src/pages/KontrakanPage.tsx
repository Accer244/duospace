import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as K from '@/components/kontrakan/engine'
import { gambar, kena, pandang } from '@/components/kontrakan/gambar'
import { gerakkan, kosongWarga } from '@/components/kontrakan/jalan'

const KUNCI = 'duospace-kontrakan'
const HADAP = ['depan kiri', 'belakang kiri', 'belakang kanan', 'depan kanan']
const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`
const tombol = 'min-h-11 rounded-xl bg-sky-deep px-4 text-sm font-medium text-on-accent disabled:opacity-40'
const tombolTipis = 'min-h-11 rounded-xl border border-line bg-surface px-4 text-sm font-medium disabled:opacity-40'

function muat() {
  try {
    return K.baca(localStorage.getItem(KUNCI))
  } catch {
    return K.awal()
  }
}

export function KontrakanPage() {
  const [u, setU] = useState(muat)
  const [fokus, setFokus] = useState<number | null>(null)
  const [beli, setBeli] = useState<K.Jenis | null>(null)
  const [dipilih, setDipilih] = useState<number | null>(null)
  const [arah, setArah] = useState(0)
  const [warga] = useState(() => kosongWarga(u))
  const [ukuran, setUkuran] = useState({ w: 0, h: 0 })
  const kanvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) setU((lama) => K.maju(lama, 1, Math.random))
    }, 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(KUNCI, JSON.stringify(u))
    } catch {
      /* penyimpanan diblokir */
    }
  }, [u])

  useEffect(() => {
    const el = kanvas.current
    if (!el) return
    const o = new ResizeObserver(() => setUkuran({ w: el.clientWidth, h: el.clientHeight }))
    o.observe(el)
    return () => o.disconnect()
  }, [])

  useEffect(() => {
    const el = kanvas.current
    const c = el?.getContext('2d')
    if (!el || !c || !ukuran.w) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    el.width = ukuran.w * dpr
    el.height = ukuran.h * dpr
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    const v = pandang(fokus, ukuran.w, ukuran.h)
    const diam = matchMedia('(prefers-reduced-motion: reduce)').matches
    let id = 0
    let akhir = -Infinity
    // sekitar 20 gambar per detik sudah cukup mulus dan hemat baterai
    const putar = (ms: number) => {
      if (ms - akhir >= 50) {
        akhir = ms
        // bila gerak dikurangi, orang langsung sampai di tujuan
        if (diam) for (let i = 0; i < 400; i++) gerakkan(warga, u, warga.t + 0.2, () => 0)
        else gerakkan(warga, u, ms / 1000, Math.random)
        gambar(c, u, v, fokus, dipilih, ukuran.w, ukuran.h, diam ? 0 : ms / 1000, warga)
      }
      if (!diam) id = requestAnimationFrame(putar)
    }
    id = requestAnimationFrame(putar)
    return () => cancelAnimationFrame(id)
  }, [u, fokus, dipilih, ukuran, warga])

  const keluar = () => {
    setFokus(null)
    setBeli(null)
    setDipilih(null)
  }

  function ketuk(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const k = kena(u, pandang(fokus, ukuran.w, ukuran.h), e.clientX - r.left, e.clientY - r.top)
    if (!k) return
    if (fokus === null) {
      if (k.petak < u.petak.length) setFokus(k.petak)
      return
    }
    if (k.petak !== fokus) return
    if (u.petak[fokus].isi[k.ubin]) {
      setDipilih(k.ubin)
      setBeli(null)
    } else if (dipilih !== null) {
      setU(K.pindah(u, fokus, dipilih, k.ubin))
      setDipilih(null)
    } else if (beli) {
      setU(K.taruh(u, fokus, beli, k.ubin, arah))
    }
  }

  const petak = fokus === null ? null : u.petak[fokus]
  const penghuni = petak?.penghuni
  const barang = petak && dipilih !== null ? petak.isi[dipilih] : null

  return (
    <div className="flex h-dvh flex-col bg-mist text-ink">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-3 py-2">
        {fokus === null ? <Link to="/game" className={`${tombolTipis} inline-flex items-center`}>← Game</Link> : <button className={tombolTipis} onClick={keluar}>← Semua petak</button>}
        <div className="ml-auto text-right">
          <p className="font-medium">{rp(u.uang)}</p>
          <p className="text-xs text-ink-soft">Hari {u.hari}</p>
        </div>
      </header>

      <canvas ref={kanvas} onPointerDown={ketuk} className="min-h-0 w-full flex-1 touch-none" aria-label="Denah kontrakan" />

      <section className="max-h-[45dvh] overflow-y-auto border-t border-line bg-surface-2 p-3">
        {petak && fokus !== null ? (
          <>
            {penghuni ? (
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{penghuni.nama} · {K.PENYEWA[penghuni.jenis].sebutan} · betah {penghuni.betah}</p>
                  <p className="text-ink-soft">Ingin: {K.PENYEWA[penghuni.jenis].mau.map((j) => `${K.PERABOT[j].nama} ${petak.isi.includes(j) ? '✓' : '✗'}`).join(', ')}</p>
                </div>
                <button className={tombol} disabled={!penghuni.tagihan} onClick={() => setU(K.tagih(u, fokus))}>Tagih {penghuni.tagihan ? rp(penghuni.tagihan) : ''}</button>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">Petak kosong. Sewa: {rp(K.sewa(petak))} per {K.TIAP_TAGIH} hari.</p>
            )}
            {barang && dipilih !== null ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="basis-full">{K.PERABOT[barang].nama}, menghadap {HADAP[K.arahUbin(petak, dipilih)]}. Ketuk ubin kosong untuk memindahkan.</span>
                <button className={tombol} onClick={() => setU(K.putar(u, fokus, dipilih))}>↻ Putar</button>
                <button className={tombolTipis} onClick={() => { setU(K.jual(u, fokus, dipilih)); setDipilih(null) }}>Jual {rp(K.PERABOT[barang].harga / 2)}</button>
                <button className={tombolTipis} onClick={() => setDipilih(null)}>Batal</button>
              </div>
            ) : (
              <>
                <div className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
                  <p className="flex-1">{beli ? `Ketuk ubin kosong untuk menaruh ${K.PERABOT[beli].nama}, menghadap ${HADAP[arah]}.` : 'Pilih perabot, lalu ketuk ubin.'}</p>
                  {beli && <button className={`${tombolTipis} text-ink`} onClick={() => setArah((arah + 1) % 4)}>↻ Arah</button>}
                </div>
                <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {(Object.keys(K.PERABOT) as K.Jenis[]).map((j) => (
                    <button key={j} aria-pressed={beli === j} className={`${beli === j ? tombol : tombolTipis} shrink-0 py-1`} disabled={u.uang < K.PERABOT[j].harga} onClick={() => setBeli(beli === j ? null : j)}>
                      {K.PERABOT[j].nama}
                      <span className="block text-xs opacity-75">{rp(K.PERABOT[j].harga)}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            {u.calon ? (
              <div className="rounded-2xl border border-line bg-surface p-3 text-sm">
                <p className="font-medium">Calon penyewa: {u.calon.nama} ({K.PENYEWA[u.calon.jenis].sebutan})</p>
                <p className="text-ink-soft">Ingin: {K.PENYEWA[u.calon.jenis].mau.map((j) => K.PERABOT[j].nama).join(', ')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {u.petak.map((p, i) => !p.penghuni && <button key={i} className={tombol} onClick={() => setU(K.terima(u, i))}>Terima di petak {i + 1}</button>)}
                  <button className={tombolTipis} onClick={() => setU(K.tolak(u))}>Tolak</button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">Ketuk petak untuk mengisi perabot dan menagih sewa.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {u.petak.map((p, i) => (
                <button key={i} className={tombolTipis} onClick={() => setFokus(i)}>Petak {i + 1}{p.penghuni?.tagihan ? ' 💰' : p.penghuni ? ' 🙂' : ''}</button>
              ))}
              {u.petak.length < K.MAKS_PETAK && <button className={tombol} disabled={u.uang < K.hargaPetak(u)} onClick={() => setU(K.bukaPetak(u))}>Buka petak {rp(K.hargaPetak(u))}</button>}
            </div>
            <details className="mt-3 text-sm">
              <summary className="min-h-11 content-center">Kombinasi ditemukan: {u.temuan.length}/{K.KOMBINASI.length}</summary>
              <ul className="text-ink-soft">
                {K.KOMBINASI.map((k) => <li key={k.nama}>{u.temuan.includes(k.nama) ? `${k.nama}: ${k.isi.map((j) => K.PERABOT[j].nama).join(' + ')} (+${rp(k.bonus)})` : '???'}</li>)}
              </ul>
            </details>
          </>
        )}
      </section>
    </div>
  )
}
