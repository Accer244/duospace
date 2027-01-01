import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BookOpen, CalendarDays, Coins, Eye, Fish, Lock, Maximize2, Menu, Minimize2, Moon, Star, Sun, Sunrise, Sunset, Trophy, Store, UserPlus, Users, Volume2, VolumeX, X } from 'lucide-react'
import { AWAL, BELI, IKAN, MAX, PAKET, WADAH, bukaKunci, cariTempat, LOMBA, izinkanRT, jamTeks, waktu, hargaPerluas, hargaTiket, kapasitas, langkah, layaniLoket, mulaiTimbang, bayarTimbang, hitungNota, rekrut, berhentikan, bonus, TINGKAT, BOSAN, POS, NAMA_POS, type Pekerja, type Pos, MENU, PORSI, RAWAT, stokWarung, antarPesanan, beriPakan, bersihkanAir, biayaPakan, biayaAir, ons, perluas, saklar, tebar, total, type Usaha } from '@/components/galatama/engine'
import { NAMA_LEVEL, buatDunia, type Kendali, type Tempat } from '@/components/galatama/dunia'
import { KARAKTER, RARITY } from '@/components/galatama/karakter'
import { buatSuara, type Suara } from '@/components/galatama/suara'
import { getSupabase } from '@/lib/supabase'
import '@/components/galatama/galatama.css'

const KUNCI = 'galatama:usaha'
const JUDUL: Record<Tempat, string> = { toko: 'Toko Ikan', loket: 'Loket Tiket', timbang: 'Timbangan', kantor: 'Perluasan Kolam', warung: 'Warung' }
const IKON_WAKTU = { Pagi: Sunrise, Siang: Sun, Sore: Sunset, Malam: Moon }
const BONUS = ['2 kolam dan menara pantau', '3 kolam dan aula utama', 'warung kopi berpayung', 'parkiran mobil dan lampu hias', 'taman air mancur bertingkat',
  'panggung dangdut', 'taman bermain anak', 'podium juara dan piala', 'patung lele emas raksasa', 'tribun penonton', 'bianglala berputar',
  'helipad dan helikopter', 'balon udara', 'pesta kembang api']

/** Simpanan lama menyimpan `true`; dianggap karyawan tingkat sedang. */
const pulihkan = (k: unknown): Pekerja | null => {
  if (k === true) return { tingkat: 2, semangat: 100 }
  const p = k as Pekerja | null | undefined
  return p && TINGKAT[p.tingkat] && Number.isFinite(p.semangat) ? p : null
}

function muat(): Usaha {
  try {
    const lama = JSON.parse(localStorage.getItem(KUNCI) ?? '{}') as Partial<Usaha>
    const u = { ...AWAL, ...lama }
    const sah = [u.koin, u.level, u.tiket, u.hargaKg, u.nama_baik, u.hari, u.detik, u.menit, u.tagih, u.rt, u.rtKoin, u.lombaHari].every(Number.isFinite)
    return sah && u.level >= 1 && u.level <= MAX && Array.isArray(u.stok) && Array.isArray(u.tamu) && Array.isArray(u.nota)
      ? {
          ...u,
          tagih: Number.isFinite(lama.tagih) ? u.tagih : u.hari + 2,
          lombaHari: Number.isFinite(lama.lombaHari) ? u.lombaHari : u.hari + 1,
          // Simpanan lama: lengkapi jenis ikan baru; jenis yang sudah ada stoknya dianggap terbuka.
          koleksi: u.koleksi && typeof u.koleksi === 'object' ? u.koleksi : {},
          karyawan: { loket: pulihkan(u.karyawan?.loket), toko: pulihkan(u.karyawan?.toko), timbang: pulihkan(u.karyawan?.timbang) },
          tebarJenis: IKAN[u.tebarJenis] ? u.tebarJenis : 0,
          warung: MENU.map((_, i) => Number(u.warung?.[i]) || 0),
          air: Number.isFinite(u.air) ? u.air : 100,
          kenyang: Number.isFinite(u.kenyang) ? u.kenyang : 100,
          stok: IKAN.map((_, i) => u.stok[i] ?? 0),
          terbuka: Number.isFinite(lama.terbuka) ? u.terbuka : Math.max(1, ...u.stok.map((n, i) => (n ? i + 1 : 1))),
          tamu: u.tamu.map((p) => ({ ...p, ...(Number.isFinite(p.sudut) ? {} : cariTempat([])), jenis: p.jenis ?? p.ikan.map(() => 0) })),
        }
      : AWAL
  } catch { return AWAL }
}

export function GalatamaPage() {
  const [u, setU] = useState(muat)
  const [dekat, setDekat] = useState<Tempat | null>(null)
  const [panel, setPanel] = useState<Tempat | null>(null)
  const [dekatRT, setDekatRT] = useState(false)
  const [gagal, setGagal] = useState(false)
  const [atas, setAtas] = useState(false)
  const [buku, setBuku] = useState(false)
  const [polos, setPolos] = useState(false)
  const [menu, setMenu] = useState(false)
  // Tombol H di keyboard: sembunyikan atau tampilkan UI.
  useEffect(() => {
    const tekan = (e: KeyboardEvent) => { if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { setPolos((v) => !v); setMenu(false) } }
    addEventListener('keydown', tekan)
    return () => removeEventListener('keydown', tekan)
  }, [])
  const [rekrutan, setRekrutan] = useState<Pos | null>(null)
  const wadah = useRef<HTMLDivElement>(null)
  const knop = useRef<HTMLElement>(null)
  const kendali = useRef<Kendali>({ x: 0, y: 0, atas: false })
  const live = useRef(u)
  const [suara, setSuara] = useState<Suara>()
  const [bunyi, setBunyi] = useState(true)
  const lalu = useRef(u)

  useEffect(() => {
    live.current = u
    try { localStorage.setItem(KUNCI, JSON.stringify(u)) } catch { /* diblokir */ }
  }, [u])
  const posisi = useRef<Tempat | null>(null)
  const jalan = u.buka || u.tamu.length > 0
  // Jam selalu berjalan selama halaman terlihat, juga saat galatama tutup.
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) setU((s) => langkah(s, Math.random, { timbang: posisi.current === 'timbang' }))
    }, 1000)
    return () => clearInterval(id)
  }, [])
  const [kabarRT, setKabarRT] = useState('')
  useEffect(() => {
    if (!kabarRT) return
    const id = setTimeout(() => setKabarRT(''), 5000)
    return () => clearTimeout(id)
  }, [kabarRT])
  useEffect(() => {
    const s = buatSuara()
    setSuara(s)
    setBunyi(s.nyala())
    let tutup: (() => void) | undefined
    try { tutup = buatDunia(wadah.current!, () => live.current, kendali.current, (t) => { posisi.current = t; setDekat(t); setPanel(null) }, setDekatRT, s) }
    catch { setGagal(true) }
    return () => { tutup?.(); s.buang() }
  }, [])
  // Bunyi untuk kejadian usaha: tiket, nota, saklar, tebar, naik level, tutup buku.
  useEffect(() => {
    const a = lalu.current
    lalu.current = u
    if (a.rt && !u.rt) setKabarRT(u.laporan)
    if (!suara || a === u) return
    if (u.omzetTiket > a.omzetTiket || u.warung.some((n, i) => n < a.warung[i])) suara.main('koin', 0.7)
    if (u.nota[0] && u.nota[0] !== a.nota[0]) suara.main('kasir', 0.8)
    if (u.buka !== a.buka) suara.main(u.buka ? 'buka' : 'tutup')
    if (total(u.stok) > total(a.stok)) suara.main('cebur', 0.8)
    if (u.level > a.level) suara.main('naik')
    if (u.hari > a.hari || (u.rt && !a.rt)) suara.main('lonceng')
  }, [u, suara])
  // Panel terbuka: hentikan stik yang mungkin masih tertahan.
  useEffect(() => { if (panel || buku || rekrutan) { geser(0, 0); setMenu(false) } }, [panel, buku, rekrutan])
  // Bu RT datang: tutup lembar yang terbuka supaya stik jalan bisa dipakai.
  const adaRT = u.rt > 0
  useEffect(() => { if (adaRT) { setPanel(null); setBuku(false); setRekrutan(null); setMenu(false) } }, [adaRT])
  // Pengingat sehari sebelum dan pada pagi hari Bu RT datang.
  const ingat = u.rt ? '' : u.hari >= u.tagih ? 'Hari ini jam 08.00 Bu RT datang menagih iuran.' : u.tagih - u.hari === 1 ? 'Besok jam 08.00 Bu RT datang menagih iuran.' : ''
  useEffect(() => { if (ingat) setKabarRT(ingat) }, [ingat])
  const infoLomba = u.lomba
    ? `Lomba sampai 18.00. ${u.lomba.nama ? `Teratas: ${u.lomba.nama} ${u.lomba.kg.toFixed(1)} kg.` : 'Belum ada ikan.'}`
    : u.lombaHari - u.hari === 1 ? 'Besok ada lomba ikan terberat.'
      : u.hari === u.lombaHari && u.menit < LOMBA.selesai ? 'Hari ini lomba mulai 09.00, buka galatama.' : ''
  // Hasil lomba ditahan sebentar agar tidak tertimpa laporan lain.
  const [hasil, setHasil] = useState('')
  const adaLomba = !!u.lomba
  const dulu = useRef(adaLomba)
  useEffect(() => {
    if (dulu.current && !adaLomba) { setHasil(u.laporan); suara?.main('lonceng') }
    dulu.current = adaLomba
  }, [adaLomba, u.laporan, suara])
  useEffect(() => {
    if (!hasil) return
    const id = setTimeout(() => setHasil(''), 10000)
    return () => clearTimeout(id)
  }, [hasil])
  // Foto mobil promosi dipilih anggota di /cerita (supabase/061). Gagal dimuat = mobil tidak muncul.
  useEffect(() => {
    void (async () => {
      const { data } = await getSupabase().rpc('promo_photos')
      kendali.current.promo = (data ?? []) as string[]
    })().catch(() => {})
  }, [])
  // Laporan dan petunjuk hanya tampil sebentar supaya tidak menutupi layar.
  const [baruKabar, setBaruKabar] = useState(true)
  useEffect(() => {
    setBaruKabar(true)
    const id = setTimeout(() => setBaruKabar(false), 4000)
    return () => clearTimeout(id)
  }, [u.laporan])
  const [petunjuk, setPetunjuk] = useState(true)
  useEffect(() => {
    const id = setTimeout(() => setPetunjuk(false), 8000)
    return () => clearTimeout(id)
  }, [])
  const terkumpul = KARAKTER.filter((_, i) => u.koleksi[i]).length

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
  const bangkrut = !jalan && !ada && u.koin < IKAN[0].modal * BELI
  const atur = (label: string, k: 'tiket' | 'hargaKg', min: number, max: number) => (
    <label className="gl-atur">
      <span>{label}: <b>{u[k]} koin</b></span>
      <input type="range" min={min} max={max} value={u[k]} onChange={(e) => setU({ ...u, [k]: Number(e.target.value) })} />
    </label>
  )

  const IkonWaktu = IKON_WAKTU[waktu(u.menit)]
  const sedang = u.tamu.find((p) => p.ke === 'timbang')
  const diLoket = u.tamu.filter((p) => p.ke === 'antre'), diTimbang = u.tamu.filter((p) => p.ke === 'antre_timbang' || p.ke === 'timbang')
  const pesanan = u.tamu.filter((p) => p.ke === 'antre_warung')
  // Tombol acc: hanya muncul di tempatnya, saat ada yang menunggu.
  const acc = (tempat: Tempat | null) => {
    const tombol = (label: string, aksi: (s: Usaha) => Usaha, mati = false) => (
      <button type="button" className="gl-btn gl-acc" disabled={mati} onClick={() => setU((s) => aksi(s))}>{label}</button>
    )
    if ((tempat === 'loket' || tempat === 'timbang') && u.karyawan[tempat]) return null // karyawan yang melayani
    if (tempat === 'warung') {
      const p = pesanan.find((q) => u.warung[q.pesan!] > 0)
      return p ? tombol(`Berikan ${MENU[p.pesan!].nama.toLowerCase()} ke ${p.nama} (+${MENU[p.pesan!].jual})`, antarPesanan) : null
    }
    if (tempat === 'loket' && diLoket[0]) return tombol(`Terima tiket: ${diLoket[0].nama}`, (s) => layaniLoket(s))
    if (tempat !== 'timbang') return null
    if (!sedang) return diTimbang[0] ? tombol(`Timbang: ${diTimbang[0].nama}`, mulaiTimbang) : null
    return sedang.ditimbang < sedang.ikan.length ? tombol('Menimbang...', (s) => s, true) : tombol(`Terima bayar ${hitungNota(sedang).bayar} koin`, (s) => bayarTimbang(s))
  }
  const pekerja = (pos: Pos) => {
    const k = u.karyawan[pos]
    if (!k) return (
      <>
        <h3>Rekrut karyawan</h3>
        {TINGKAT.map((t, i) => (
          <button type="button" key={t.nama} className="gl-btn gl-toko" disabled={u.koin < t.rekrut} onClick={() => setU((s) => rekrut(s, pos, i))}>
            <span>{t.nama}<small>melayani tiap {t.jeda} dtk · gaji {t.gaji} koin per hari</small></span><b>{t.rekrut} koin</b>
          </button>
        ))}
      </>
    )
    const t = TINGKAT[k.tingkat]
    return (
      <>
        <p>Karyawan: {t.nama} · gaji {t.gaji} koin per hari · semangat {k.semangat}%{k.semangat <= BOSAN.ingat ? ' (mulai bosan)' : ''}</p>
        <button type="button" className="gl-btn gl-toko" disabled={k.semangat >= 100 || u.koin < t.gaji} onClick={() => setU((s) => bonus(s, pos))}>
          <span>Beri bonus<small>semangat kembali 100%</small></span><b>{t.gaji} koin</b>
        </button>
        <button type="button" className="gl-btn gl-toko" onClick={() => setU((s) => berhentikan(s, pos))}><span>Berhentikan karyawan</span></button>
      </>
    )
  }
  const kabar = hasil || kabarRT || (baruKabar && `${u.laporan} ${infoLomba}`)

  return (
    <div className={polos ? 'gl-page gl-polos' : 'gl-page'} onClickCapture={(e) => { if ((e.target as Element).closest('button')) suara?.main('klik') }}>
      <div ref={wadah} className="gl-dunia" role="img" aria-label="Area pemancingan 3D" />
      {gagal && <p className="gl-panel gl-petunjuk" role="alert">Tampilan 3D tidak didukung perangkat ini.</p>}
      {polos && (
        <button type="button" className="gl-panel gl-chip gl-tampil" aria-label="Tampilkan UI" onClick={() => setPolos(false)}><Maximize2 /></button>
      )}
      <div className="gl-atas">
        <div className="gl-kepala">
          <div className="gl-panel gl-status">
            <span title="Koin"><Coins />{u.koin}</span>
            <span title="Ikan di kolam"><Fish />{ada}/{kapasitas(u.level)}</span>
            <span title="Nama baik"><Star />{u.nama_baik}</span>
            <span title="Hari"><CalendarDays />{u.hari}</span>
            <span title={waktu(u.menit)}><IkonWaktu />{jamTeks(u.menit)}</span>
            <span title="Pemancing di dalam"><Users />{u.tamu.length}</span>
          </div>
          <button type="button" className="gl-panel gl-chip gl-buka-menu" aria-expanded={menu} aria-controls="gl-menu" onClick={() => { setPanel(null); setBuku(false); setRekrutan(null); setMenu(!menu) }}>
            {menu ? <X /> : <Menu />}Menu
          </button>
        </div>
        <div className="gl-baris">
          <span className={`gl-panel gl-chip ${u.buka ? 'gl-buka' : 'gl-tutup'}`} role="status">{u.buka ? 'BUKA' : 'TUTUP'}</span>
          {u.lomba && <span className="gl-panel gl-chip gl-ingat" title="Lomba ikan terberat"><Trophy />{u.lomba.kg.toFixed(1)} kg</span>}
          {(diLoket.length > 0 || diTimbang.length > 0) && (
            <span className="gl-panel gl-chip gl-ingat" role="status">{diLoket.length > 0 && `Loket ${diLoket.length}`}{diLoket.length > 0 && diTimbang.length > 0 && ' · '}{diTimbang.length > 0 && `Timbang ${diTimbang.length}`}</span>
          )}
          {pesanan.length > 0 && <span className="gl-panel gl-chip gl-ingat" role="status">Warung {pesanan.length}</span>}
          {(u.air < RAWAT.air || u.kenyang < RAWAT.kenyang) && (
            <span className="gl-panel gl-chip gl-ingat" role="status">{u.air < RAWAT.air && 'Air keruh'}{u.air < RAWAT.air && u.kenyang < RAWAT.kenyang && ' · '}{u.kenyang < RAWAT.kenyang && 'Ikan lapar'}</span>
          )}
        </div>
        {u.rt > 0 ? (
          <div className="gl-panel gl-notif" role="alertdialog" aria-label="Bu RT Dindin di gerbang">
            <p><b>Bu RT di gerbang · {u.rt} detik</b><br />{dekatRT ? 'Izinkan' : 'Dekati dia'}: iuran {Math.round(u.rtKoin * 0.2)}. Telat: {Math.round(u.rtKoin * 0.5)} koin.</p>
            {dekatRT && <button type="button" className="gl-btn gl-buka" onClick={() => setU(izinkanRT)}>Izinkan masuk</button>}
          </div>
        ) : kabar && (
          <p className={`gl-panel gl-laporan${kabarRT || hasil || u.lomba ? ' gl-ingat' : ''}`} role="status">{kabar}</p>
        )}
      </div>

      {menu && !polos && (
        <nav id="gl-menu" className="gl-panel gl-menu" aria-label="Menu galatama">
          <button type="button" className={`gl-btn ${u.buka ? 'gl-tutup' : 'gl-buka'}`} onClick={() => setU(saklar(u))}><Store />{u.buka ? 'Tutup galatama' : 'Buka galatama'}</button>
          <h3>Kelola</h3>
          <button type="button" className="gl-btn" onClick={() => { setMenu(false); setRekrutan('loket') }}><UserPlus />Rekrut karyawan</button>
          <button type="button" className="gl-btn" onClick={() => { setMenu(false); setBuku(true) }}><BookOpen />Koleksi<b>{terkumpul}/{KARAKTER.length}</b></button>
          <h3>Tampilan</h3>
          <button type="button" className="gl-btn" aria-pressed={atas} onClick={() => { kendali.current.atas = !atas; setAtas(!atas); setMenu(false) }}><Eye />{atas ? 'Kembali jalan' : 'Lihat atas'}</button>
          <button type="button" className="gl-btn" onClick={() => { setMenu(false); setPolos(true) }}><Minimize2 />Sembunyikan UI</button>
          <button type="button" className="gl-btn" aria-pressed={bunyi} onClick={() => { suara?.atur(!bunyi); setBunyi(!bunyi) }}>{bunyi ? <Volume2 /> : <VolumeX />}Suara<b>{bunyi ? 'Nyala' : 'Mati'}</b></button>
          <Link to="/game" className="gl-btn"><ArrowLeft />Keluar permainan</Link>
        </nav>
      )}

      {!panel && !buku && !rekrutan && (
        <>
          <div className="gl-stik" aria-label="Stik jalan"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); stik(e) }} onPointerMove={stik}
            onPointerUp={() => geser(0, 0)} onPointerCancel={() => geser(0, 0)}>
            <i ref={knop} />
          </div>
          {menu ? null : dekat ? (
            <div className="gl-aksi">
              {acc(dekat)}
              <button type="button" className="gl-btn" onClick={() => { setBuku(false); setRekrutan(null); setPanel(dekat) }}>Buka {JUDUL[dekat]}</button>
            </div>
          ) : petunjuk && !atas && !u.rt && (
            <p className="gl-panel gl-petunjuk">Tebar ikan di Toko lalu buka. Stok Warung dan rawat kolam supaya pemancing betah. Layani sendiri di Loket dan Timbangan, atau rekrut karyawan lewat tombol Karyawan.</p>
          )}
        </>
      )}

      {buku && (
        <section className="gl-panel gl-lembar" aria-label="Koleksi">
          <header>
            <h2>Koleksi {terkumpul}/{KARAKTER.length}</h2>
            <button type="button" className="gl-btn" aria-label="Tutup" onClick={() => setBuku(false)}><X /></button>
          </header>
          {RARITY.map((r, n) => (
            <div key={r.nama}>
              <h3 style={{ color: r.warna }}>{r.nama} <small>peluang {r.peluang}% tiap pemancing datang, malam lebih sering selain Biasa{n === 4 && ', bayar tiket 3×'}</small></h3>
              <div className="gl-koleksi">
                {KARAKTER.map((k, i) => k.rarity === n && (
                  <div key={i} className={u.koleksi[i] ? 'gl-kartu' : 'gl-kartu gl-terkunci'} style={{ borderColor: r.warna }}>
                    <i style={u.koleksi[i] ? { background: r.warna } : undefined}>{u.koleksi[i] ? k.nama.charAt(0) : <Lock />}</i>
                    <b>{u.koleksi[i] ? k.nama : '???'}</b>
                    <small>{u.koleksi[i] ? `datang ${u.koleksi[i]}×` : 'belum datang'}</small>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {rekrutan && (
        <section className="gl-panel gl-lembar" aria-label="Rekrut karyawan">
          <header>
            <h2>Karyawan</h2>
            <button type="button" className="gl-btn" aria-label="Tutup" onClick={() => setRekrutan(null)}><X /></button>
          </header>
          <div className="gl-tab">
            {POS.map((pos) => (
              <button type="button" key={pos} className="gl-btn" aria-pressed={rekrutan === pos} onClick={() => setRekrutan(pos)}>
                <span>{NAMA_POS[pos]}<small>{u.karyawan[pos] ? TINGKAT[u.karyawan[pos].tingkat].nama : 'kosong'}</small></span>
              </button>
            ))}
          </div>
          {rekrutan === 'toko' && (
            <label className="gl-atur">
              <span>Ikan yang ditebar karyawan (saat kolam di bawah separuh)</span>
              <select value={u.tebarJenis} onChange={(e) => setU({ ...u, tebarJenis: Number(e.target.value) })}>
                {IKAN.slice(0, u.terbuka).map((f, i) => <option key={f.nama} value={i}>{f.nama} · {f.modal * BELI} koin per {BELI} ekor</option>)}
              </select>
            </label>
          )}
          {pekerja(rekrutan)}
        </section>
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
              {IKAN.map((f, i) => (i < u.terbuka ? (
                <button type="button" key={f.nama} className="gl-btn gl-toko" disabled={u.koin < f.modal * BELI || ada + BELI > kapasitas(u.level)} onClick={() => setU(tebar(u, i))}>
                  <span>{f.nama} ({f.kg} kg)<small>di kolam: {u.stok[i]} ekor{f.kali > 1 ? ` · dibayar ${f.kali}× per kg` : ''}</small></span><b>{f.modal * BELI} koin</b>
                </button>
              ) : (
                <button type="button" key={f.nama} className="gl-btn gl-toko gl-kunci" disabled={i > u.terbuka || u.koin < f.syarat} onClick={() => setU(bukaKunci(u))}>
                  <span><Lock /> {f.nama}<small>{i > u.terbuka ? `buka ${IKAN[i - 1].nama} dulu` : 'sekali bayar untuk membuka'}</small></span><b>{f.syarat} koin</b>
                </button>
              )))}
              <h3>Rawat kolam</h3>
              <button type="button" className="gl-btn gl-toko" disabled={u.kenyang >= 100 || !ada || u.koin < biayaPakan(u)} onClick={() => setU((s) => beriPakan(s))}>
                <span>Beri pakan<small>ikan kenyang {Math.round(u.kenyang)}%</small></span><b>{biayaPakan(u)} koin</b>
              </button>
              <button type="button" className="gl-btn gl-toko" disabled={u.air >= 100 || u.koin < biayaAir(u)} onClick={() => setU((s) => bersihkanAir(s))}>
                <span>Bersihkan air<small>kebersihan {Math.round(u.air)}%</small></span><b>{biayaAir(u)} koin</b>
              </button>
            </>
          )}
          {panel === 'warung' && (
            <>
              {acc('warung')}
              <p>Pemancing datang ke stan ini untuk mengambil pesanan, lalu makan di meja. Berikan sebelum mereka bosan menunggu.</p>
              {MENU.map((m, i) => (
                <button type="button" key={m.nama} className="gl-btn gl-toko" disabled={u.koin < m.modal * PORSI} onClick={() => setU((s) => stokWarung(s, i))}>
                  <span>Stok {m.nama.toLowerCase()} +{PORSI}<small>sisa {u.warung[i]} porsi · dijual {m.jual} koin</small></span><b>{m.modal * PORSI} koin</b>
                </button>
              ))}
              <ul>{pesanan.map((p) => <li key={p.id}><span>{p.nama}: {MENU[p.pesan!].nama}{!u.warung[p.pesan!] && ' (stok habis)'}</span><span>{p.sabar} dtk</span></li>)}</ul>
            </>
          )}
          {panel === 'loket' && (
            <>
              {acc('loket')}
              {atur('Tiket dasar', 'tiket', 10, 80)}
              <ul>
                {PAKET.map((p, i) => <li key={p.nama}><span>Paket {p.nama} ({p.detik} dtk)</span><b>{Math.round(hargaTiket(u.tiket, i) * (u.lomba ? LOMBA.tiket : 1))} koin</b></li>)}
              </ul>
              {atur('Beli ikan per kg', 'hargaKg', 10, 40)}
              <p>Harga baru berlaku untuk tiket berikutnya. Hari ini: tiket {u.omzetTiket}, ikan {u.omzetIkan} koin.</p>
              {bangkrut && <button type="button" className="gl-btn gl-toko" onClick={() => setU({ ...u, koin: 300 })}>Pinjam modal (jadi 300 koin)</button>}
              <button type="button" className="gl-btn gl-toko" onClick={() => setU(saklar(u))}>{u.buka ? 'Tutup galatama' : 'Buka galatama'}</button>
              <ul>
                {u.tamu.filter((p) => p.ke === 'mancing').map((p) => <li key={p.id}><span>{p.nama} · {PAKET[p.paket].nama}</span><span>{p.ikan.length} ekor · {p.t} dtk</span></li>)}
              </ul>
            </>
          )}
          {panel === 'timbang' && (
            <>
              {acc('timbang')}
              {sedang ? (
                <>
                  <p>{sedang.nama}: {sedang.ditimbang} dari {sedang.ikan.length} ekor masuk keranjang.</p>
                  <output className="gl-angka">{(ons(sedang.ikan.slice(0, sedang.ditimbang).reduce((a, b) => a + b, 0))).toFixed(1)} kg</output>
                  <ul>{sedang.ikan.slice(0, sedang.ditimbang).map((kg, i) => <li key={i}><span>{IKAN[sedang.jenis[i] ?? 0].nama} #{i + 1}</span><span>{kg.toFixed(2)} kg</span></li>)}</ul>
                </>
              ) : <p>Timbangan kosong. Pemancing menimbang setelah waktunya habis.</p>}
              <h3>Nota terakhir</h3>
              <ul>
                {u.nota.map((n, i) => <li key={i}><span>{n.nama} · {n.ekor} ekor<small>bruto {n.bruto.toFixed(1)} − keranjang {WADAH} = {n.neto.toFixed(1)} kg × {n.harga}</small></span><b>{n.bayar} koin</b></li>)}
              </ul>
              {!u.nota.length && <p>Belum ada nota.</p>}
            </>
          )}
          {panel === 'kantor' && (
            <>
              <p>Iuran Bu RT berikutnya: hari {u.tagih}.</p>
              <p>Lv {u.level}: {NAMA_LEVEL[u.level - 1]}. {u.level < MAX ? `Berikutnya ${NAMA_LEVEL[u.level]}: ${BONUS[u.level - 1]}.` : 'Sudah level tertinggi.'}</p>
              {u.buka && u.level < MAX && (
                <>
                  <p>Perluasan hanya bisa saat galatama tutup dan kosong.</p>
                  <button type="button" className="gl-btn gl-toko" onClick={() => setU(saklar(u))}><span>Tutup galatama</span></button>
                </>
              )}
              {!u.buka && jalan && <p>Menunggu {u.tamu.length} orang selesai dan pulang. Tombol aktif setelah kosong.</p>}
              <button type="button" className="gl-btn gl-toko" disabled={jalan || u.level >= MAX || u.koin < hargaPerluas(u.level)} onClick={() => { setU(perluas(u)); setPanel(null) }}>
                <span>Perluas kolam</span><b>{u.level >= MAX ? 'Maks' : `${hargaPerluas(u.level)} koin`}</b>
              </button>
            </>
          )}
        </section>
      )}
    </div>
  )
}
