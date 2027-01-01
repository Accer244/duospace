import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as K from '@/components/kontrakan/engine'
import { gambar, kena, pandang, type Kamera } from '@/components/kontrakan/gambar'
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
  const [warga, setWarga] = useState(() => kosongWarga(u))
  const [ukuran, setUkuran] = useState({ w: 0, h: 0 })
  const [kam, setKam] = useState<Kamera>({ z: 1, x: 0, y: 0 })
  const kanvas = useRef<HTMLCanvasElement>(null)
  const [kode, setKode] = useState('')
  const [pesan, setPesan] = useState('')
  const seret = useRef<{ x: number; y: number; geser: boolean } | null>(null)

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
    const v = pandang(u, fokus, ukuran.w, ukuran.h, kam)
    const diam = matchMedia('(prefers-reduced-motion: reduce)').matches
    let id = 0
    let akhir = -Infinity
    // sekitar 20 gambar per detik sudah cukup mulus dan hemat baterai
    const putar = (ms: number) => {
      if (ms - akhir >= 50) {
        akhir = ms
        // bila gerak dikurangi, orang langsung sampai di tujuan
        let selesai = false
        if (diam) for (let i = 0; i < 600; i++) selesai = gerakkan(warga, u, warga.t + 0.2, () => 0)
        else selesai = gerakkan(warga, u, ms / 1000, Math.random)
        if (selesai) setU(K.selesaiLihat)
        gambar(c, u, v, fokus, dipilih, ukuran.w, ukuran.h, diam ? 0 : ms / 1000, warga)
      }
      if (!diam) id = requestAnimationFrame(putar)
    }
    id = requestAnimationFrame(putar)
    return () => cancelAnimationFrame(id)
  }, [u, fokus, dipilih, ukuran, warga, kam])

  const keluar = () => {
    setFokus(null)
    setBeli(null)
    setDipilih(null)
  }

  function ketuk(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const k = kena(u, pandang(u, fokus, ukuran.w, ukuran.h, kam), e.clientX - r.left, e.clientY - r.top)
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

  // geser untuk melihat lahan; ketukan tanpa geser memilih petak atau ubin
  function tekan(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    seret.current = { x: e.clientX, y: e.clientY, geser: false }
  }
  function gerak(e: React.PointerEvent<HTMLCanvasElement>) {
    const s = seret.current
    if (!s || fokus !== null) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (!s.geser && Math.hypot(dx, dy) < 8) return
    seret.current = { x: e.clientX, y: e.clientY, geser: true }
    setKam((k) => ({ ...k, x: k.x + dx, y: k.y + dy }))
  }
  function lepas(e: React.PointerEvent<HTMLCanvasElement>) {
    if (seret.current && !seret.current.geser) ketuk(e)
    seret.current = null
  }
  const perbesar = (f: number) => setKam((k) => {
    const z = Math.min(4, Math.max(0.5, k.z * f))
    return { z, x: (k.x * z) / k.z, y: (k.y * z) / k.z }
  })

  function pulihkan() {
    const hasil = K.dariKode(kode)
    if (!hasil) return setPesan('Kode tidak sah.')
    if (!window.confirm('Timpa progres di HP ini dengan progres dari kode?')) return
    // langsung ganti keadaan (tanpa muat ulang, agar progres lama tidak sempat menimpa)
    setWarga(kosongWarga(hasil))
    setU(hasil)
    setKam({ z: 1, x: 0, y: 0 })
    setKode('')
    setPesan('Progres dipulihkan.')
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
          <p className="text-xs text-ink-soft">Hari {u.hari}{K.hariMinggu(u.hari) ? ' (Minggu)' : ''} · {u.detik < 15 ? 'Pagi' : u.detik < 65 ? 'Siang' : u.detik < 98 ? 'Sore' : 'Malam'}</p>
        </div>
      </header>

      {/* HP miring: denah di kiri, panel di kanan */}
      <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
      <div className="relative min-h-0 min-w-0 flex-1">
        <canvas ref={kanvas} onPointerDown={tekan} onPointerMove={gerak} onPointerUp={lepas} onPointerCancel={() => { seret.current = null }} className="absolute inset-0 size-full touch-none" aria-label="Denah kontrakan" />
        {fokus === null && (
          <div className="absolute right-2 bottom-2 flex flex-col gap-2">
            <button className={`${tombolTipis} w-11 px-0`} aria-label="Perbesar" onClick={() => perbesar(1.35)}>+</button>
            <button className={`${tombolTipis} w-11 px-0`} aria-label="Perkecil" onClick={() => perbesar(1 / 1.35)}>−</button>
            <button className={`${tombolTipis} w-11 px-0`} aria-label="Ke tampilan awal" onClick={() => setKam({ z: 1, x: 0, y: 0 })}>⌂</button>
          </div>
        )}
      </div>

      <section className="max-h-[45dvh] overflow-y-auto border-t border-line bg-surface-2 p-3 landscape:max-h-none landscape:w-2/5 landscape:border-t-0 landscape:border-l">
        {petak && fokus !== null ? (
          <>
            {penghuni ? (
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{penghuni.nama} · {K.PENYEWA[penghuni.jenis].sebutan} · betah {penghuni.betah}{K.menikah(penghuni) ? (penghuni.jenis === 'pasangan' ? ' · menikah' : ` · menikah dengan ${penghuni.jodoh ?? K.jodohUntuk(penghuni.nama, penghuni.nikah ?? 0)}`) : ''}{penghuni.anak ? ' · punya anak' : ''}{penghuni.hamil !== undefined ? ' · menanti anak' : ''}</p>
                  <p className="text-ink-soft">Ingin: {K.PENYEWA[penghuni.jenis].mau.map((j) => `${K.PERABOT[j].nama} ${petak.isi.includes(j) ? '✓' : '✗'}`).join(', ')}</p>
                </div>
                <button className={tombol} disabled={!penghuni.tagihan} onClick={() => setU(K.tagih(u, fokus))}>Tagih {penghuni.tagihan ? rp(penghuni.tagihan) : ''}</button>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">Petak kosong. Sewa: {rp(K.sewa(petak))} per {K.TIAP_TAGIH} hari.</p>
            )}
            {penghuni && (
              <details className="mt-1 text-sm">
                <summary className="min-h-11 content-center">Profil penghuni{penghuni.minta ? ' 🙏' : ''}</summary>
                <p className="text-ink-soft">{K.CERITA[penghuni.jenis]} Sudah tinggal {penghuni.lama} hari.</p>
                {penghuni.minta && <p>Minta: {K.PERABOT[penghuni.minta].nama} (tip Rp100.000).</p>}
                <button className={`${tombolTipis} mt-1`} disabled={penghuni.hadiah === u.hari || u.uang < K.HARGA_SEMBAKO} onClick={() => setU(K.sembako(u, fokus))}>
                  {penghuni.hadiah === u.hari ? 'Sembako sudah diberi hari ini' : `Beri sembako ${rp(K.HARGA_SEMBAKO)}`}
                </button>
              </details>
            )}
            {petak.rusak && (
              <div className="mt-2 flex items-center gap-2 text-sm" role="alert">
                <span className="flex-1 text-bad">{K.RUSAK[petak.rusak].ikon} {K.RUSAK[petak.rusak].nama}. Betah turun sampai diperbaiki.</span>
                <button className={tombol} disabled={u.uang < K.RUSAK[petak.rusak].biaya} onClick={() => setU(K.perbaiki(u, fokus))}>Perbaiki {rp(K.RUSAK[petak.rusak].biaya)}</button>
              </div>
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
                <p className="mt-1">
                  {u.calon.tahap === 'lihat' ? 'Sedang melihat-lihat petak kosong…' : u.calon.tahap === 'pilih' ? `Cocok dengan petak ${(u.calon.pilih ?? 0) + 1}.` : 'Menunggu di pos ronda.'}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(u.calon.tahap ?? 'pos') === 'pos' && <button className={tombol} disabled={u.petak.every((p) => p.penghuni)} onClick={() => setU(K.persilakan(u))}>Persilakan lihat-lihat</button>}
                  {u.calon.tahap === 'pilih' && <button className={tombol} disabled={!!u.petak[u.calon.pilih ?? 0]?.penghuni} onClick={() => setU(K.terima(u))}>Terima di petak {(u.calon.pilih ?? 0) + 1}</button>}
                  <button className={tombolTipis} onClick={() => setU(K.tolak(u))}>Tolak</button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">Ketuk petak untuk mengisi perabot dan menagih sewa. Geser untuk melihat sekitar.</p>
            )}
            {K.kejadian(u.hari) && <p className="mt-2 text-sm font-medium">{K.KEJADIAN[K.kejadian(u.hari)!]}</p>}
            <div className="mt-2 flex items-center gap-2 text-sm">
              <span className="flex-1">{u.warung ? `Kas warung: ${rp(u.kas ?? 0)}` : 'Buka warung: penghuni belanja tiap hari.'}</span>
              {u.warung ? (
                <button className={tombol} disabled={!u.kas} onClick={() => setU(K.ambilKas(u))}>Ambil kas</button>
              ) : (
                <button className={tombolTipis} disabled={u.uang < K.HARGA_WARUNG} onClick={() => setU(K.bukaWarung(u))}>Buka {rp(K.HARGA_WARUNG)}</button>
              )}
            </div>
            {!!u.listrik && (
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className={`flex-1 ${K.diputus(u) ? 'text-bad' : ''}`}>
                  Listrik dan air {rp(u.listrik)}. {K.diputus(u) ? 'Diputus! Semua penghuni terganggu.' : `Bayar paling lambat hari ${u.tempo}.`}
                </span>
                <button className={tombol} disabled={u.uang < u.listrik} onClick={() => setU(K.bayarListrik(u))}>Bayar</button>
              </div>
            )}
            {!!u.kabar?.length && <p className="mt-2 text-sm" role="status">{u.kabar[0]}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {u.petak.map((p, i) => (
                <button key={i} className={tombolTipis} onClick={() => setFokus(i)}>Petak {i + 1}{p.rusak ? ` ${K.RUSAK[p.rusak].ikon}` : ''}{p.penghuni?.tagihan ? ' 💰' : p.penghuni ? ' 🙂' : ''}</button>
              ))}
              {u.petak.length < K.MAKS_PETAK && <button className={tombol} disabled={u.uang < K.hargaPetak(u)} onClick={() => setU(K.bukaPetak(u))}>Buka petak {rp(K.hargaPetak(u))}</button>}
            </div>
            <details className="mt-3 text-sm">
              <summary className="min-h-11 content-center">Kombinasi ditemukan: {u.temuan.length}/{K.KOMBINASI.length}</summary>
              <ul className="text-ink-soft">
                {K.KOMBINASI.map((k) => <li key={k.nama}>{u.temuan.includes(k.nama) ? `${k.nama}: ${k.isi.map((j) => K.PERABOT[j].nama).join(' + ')} (+${rp(k.bonus)})` : '???'}</li>)}
              </ul>
            </details>
            <details className="text-sm">
              <summary className="min-h-11 content-center">Cadangan progres</summary>
              <div className="flex flex-col gap-2">
                <button className={tombolTipis} onClick={() => { setKode(K.keKode(u)); setPesan('Salin semua teks di kotak, lalu simpan.') }}>Buat kode</button>
                <textarea className="h-20 rounded-xl border border-line bg-surface p-2 text-base" value={kode} onChange={(e) => setKode(e.target.value)} onFocus={(e) => e.target.select()} aria-label="Kode cadangan" placeholder="Tempel kode di sini untuk memulihkan" />
                <button className={tombolTipis} disabled={!kode.trim()} onClick={pulihkan}>Pulihkan dari kode</button>
                {pesan && <p role="status">{pesan}</p>}
              </div>
            </details>
          </>
        )}
      </section>
      </div>
    </div>
  )
}
