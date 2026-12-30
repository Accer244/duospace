import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AWAL, BELI, IKAN, MAX, buka, hargaPerluas, kapasitas, langkah, peminat, perluas, tebar, total, type Usaha } from '@/components/galatama/engine'
import { Kolam3D } from '@/components/galatama/Kolam3D'
import '@/components/galatama/galatama.css'

const KUNCI = 'galatama:usaha'

function muat(): Usaha {
  try {
    const u = { ...AWAL, ...(JSON.parse(localStorage.getItem(KUNCI) ?? '{}') as Partial<Usaha>) }
    const sah = [u.koin, u.level, u.tiket, u.hargaKg, u.sisa, u.nama_baik, u.hari].every(Number.isFinite)
    return sah && Array.isArray(u.stok) && Array.isArray(u.pemancing) ? u : AWAL
  } catch { return AWAL }
}

export function GalatamaPage() {
  const [u, setU] = useState(muat)
  useEffect(() => { try { localStorage.setItem(KUNCI, JSON.stringify(u)) } catch { /* diblokir */ } }, [u])
  useEffect(() => {
    if (!u.sisa) return
    const id = setTimeout(() => setU(langkah(u)), 1000)
    return () => clearTimeout(id)
  }, [u])

  const ada = total(u.stok)
  const tangkapan = u.pemancing.reduce((a, p) => a + p.ekor, 0)
  const bangkrut = !u.sisa && !ada && u.koin < IKAN[0].modal * BELI
  const atur = (label: string, k: 'tiket' | 'hargaKg', min: number, max: number) => (
    <label className="gl-atur">
      <span>{label}: <b>{u[k]} koin</b></span>
      <input type="range" min={min} max={max} value={u[k]} disabled={!!u.sisa} onChange={(e) => setU({ ...u, [k]: Number(e.target.value) })} />
    </label>
  )

  return (
    <div className="gl-page">
      <header className="gl-head">
        <Link to="/game" className="gl-btn" aria-label="Kembali ke menu permainan">←</Link>
        <h1>JURAGAN <span>GALATAMA</span></h1>
      </header>
      <p className="gl-info">🪙 {u.koin} · 🐟 {ada}/{kapasitas(u.level)} · ⭐ {u.nama_baik} · Hari {u.hari} · ⏱ {u.sisa} dtk</p>
      <main className="gl-main">
        <section>
          <Kolam3D jumlah={u.sisa ? u.pemancing.length : 0} ikan={ada} tangkapan={tangkapan} />
          <p role="status">{u.laporan}</p>
          {bangkrut ? (
            <button type="button" className="gl-btn gl-aksi" onClick={() => setU({ ...u, koin: 300 })}>Pinjam modal (jadi 300 koin)</button>
          ) : (
            <button type="button" className="gl-btn gl-aksi" disabled={!!u.sisa || !ada} onClick={() => setU(buka(u))}>
              {u.sisa ? 'Pemancing sedang mancing…' : `Buka pemancingan (±${peminat(u)} orang)`}
            </button>
          )}
          {u.pemancing.length > 0 && (
            <ul className="gl-tamu">
              {u.pemancing.map((p) => <li key={p.nama}><span>{p.nama}</span><span>{p.ekor} ekor · {p.kg.toFixed(1)} kg · {u.sisa ? 'mancing' : `bayar ${Math.round(p.kg * u.hargaKg)}`}</span></li>)}
            </ul>
          )}
        </section>
        <section>
          <h2>Tebar ikan ({BELI} ekor)</h2>
          {IKAN.map((f, i) => (
            <button type="button" key={f.nama} className="gl-btn gl-toko" disabled={!!u.sisa || u.koin < f.modal * BELI || ada + BELI > kapasitas(u.level)} onClick={() => setU(tebar(u, i))}>
              <span>{f.nama} ({f.kg} kg)<small>di kolam: {u.stok[i]} ekor</small></span><b>{f.modal * BELI} 🪙</b>
            </button>
          ))}
          <h2>Harga</h2>
          {atur('Tiket masuk', 'tiket', 10, 80)}
          {atur('Ikan per kg', 'hargaKg', 10, 40)}
          <button type="button" className="gl-btn gl-toko" disabled={!!u.sisa || u.level >= MAX || u.koin < hargaPerluas(u.level)} onClick={() => setU(perluas(u))}>
            <span>Perluas kolam Lv {u.level}<small>lebih banyak ikan dan tamu</small></span><b>{u.level >= MAX ? 'Maks' : `${hargaPerluas(u.level)} 🪙`}</b>
          </button>
        </section>
      </main>
    </div>
  )
}
