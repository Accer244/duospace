import { KARAKTER, RARITY, kaliTiket, undiKarakter } from './karakter'
/** Aturan Juragan Galatama: pemain pemilik pemancingan. Semua uang hanya koin permainan. */
/** `syarat` = koin sekali bayar untuk membuka jenis itu; `kali` = pengali harga beli per kg dari pemancing. */
export const IKAN = [
  { nama: 'Lele kecil', kg: 0.5, modal: 7, sulit: 1, syarat: 0, kali: 1 },
  { nama: 'Lele sedang', kg: 1.5, modal: 20, sulit: 0.7, syarat: 1000, kali: 1 },
  { nama: 'Lele babon', kg: 4, modal: 52, sulit: 0.35, syarat: 2500, kali: 1 },
  { nama: 'Ikan mas', kg: 2, modal: 36, sulit: 0.55, syarat: 5000, kali: 1.5 },
  { nama: 'Patin', kg: 5, modal: 90, sulit: 0.35, syarat: 9000, kali: 1.5 },
  { nama: 'Gurame', kg: 3, modal: 90, sulit: 0.3, syarat: 15000, kali: 2.5 },
] as const
/** Paket tiket: lama mancing (detik) dan pengali harga tiket dasar. */
export const PAKET = [
  { nama: 'Santai', detik: 40, kali: 1 },
  { nama: 'Reguler', detik: 70, kali: 1.6 },
  { nama: 'Puas', detik: 100, kali: 2.2 },
] as const
export const MAX = 15
export const BELI = 5 // jumlah ekor sekali tebar
export const WADAH = 0.3 // berat keranjang kosong (kg)

/** Warung: stok dibeli per 10 porsi. `modal` dan `jual` per porsi. */
export const MENU = [
  { nama: 'Kopi', modal: 3, jual: 7 },
  { nama: 'Mi rebus', modal: 6, jual: 13 },
  { nama: 'Umpan', modal: 5, jual: 11 },
] as const
export const PORSI = 10
export const SABAR_JAJAN = 60 // detik pemancing menunggu pesanannya
export const LAMA_MAKAN = 25
export const UMPAN_JAGO = 1.3 // umpan warung membuat pemancing lebih jago

export type Keadaan = 'datang' | 'antre' | 'ke_kursi' | 'mancing' | 'ke_timbang' | 'antre_timbang' | 'timbang' | 'pulang'
  | 'ke_warung' | 'antre_warung' | 'ke_meja' | 'makan'
export type Tamu = {
  id: number; nama: string; ke: Keadaan; kar?: number
  sudut: number; jarak: number // tempat duduk di tepi kolam, dipilih acak
  t: number // detik tersisa pada keadaan ini
  lomba?: boolean // tiketnya dibeli saat lomba, jadi ikannya ikut dinilai
  dompet: number; jago: number; paket: number; hargaKg: number
  ikan: number[]; jenis: number[]; ditimbang: number; ucap: string // ikan[n] = berat, jenis[n] = indeks IKAN
  sabar?: number // sisa detik mau menunggu dilayani di loket atau timbangan
  pesan?: number // indeks MENU yang sedang dipesan
  sisa?: number // sisa waktu mancing yang disimpan selama ke warung dan makan
  jajan?: boolean // sudah pernah memesan di sesi ini
}
export type Nota = { nama: string; ekor: number; bruto: number; neto: number; harga: number; bayar: number }
export type Usaha = {
  lombaHari: number // hari lomba berikutnya
  lomba: { nama: string; kg: number; tiket: number } | null // lomba yang sedang berlangsung: pemimpin dan uang tiket peserta
  menit: number // jam permainan, dihitung dari 00:00
  tagih: number; rt: number; rtKoin: number; iuran: number // Bu RT: hari datang berikutnya, sisa detik menunggu, koin saat ia datang, persen terakhir
  koin: number; stok: number[]; terbuka: number; level: number; nama_baik: number; tiket: number; hargaKg: number
  hari: number; buka: boolean; detik: number; nomor: number; tamu: Tamu[]; nota: Nota[]
  omzetTiket: number; omzetIkan: number; dilayani: number; laporan: string
  koleksi: Record<number, number> // koleksi: nomor karakter -> jumlah kunjungan
  karyawan: Record<Pos, Pekerja | null>
  tebarJenis: number // jenis ikan yang ditebar karyawan toko
  warung: number[] // stok porsi per MENU
  air: number; kenyang: number // kebersihan air dan kenyang ikan, 0-100
}
export const AWAL: Usaha = {
  koin: 500, stok: IKAN.map(() => 0), terbuka: 1, level: 1, nama_baik: 50, tiket: 30, hargaKg: 22, hari: 1, buka: false, detik: 0, nomor: 0,
  tamu: [], nota: [], omzetTiket: 0, omzetIkan: 0, dilayani: 0, laporan: 'Tebar ikan dulu, lalu buka galatama.',
  lombaHari: 2, lomba: null, koleksi: {}, karyawan: { loket: null, toko: null, timbang: null }, tebarJenis: 0, warung: MENU.map(() => 0), air: 100, kenyang: 100, menit: 360, tagih: 3, rt: 0, rtKoin: 0, iuran: 0,
}

/** Karyawan: biaya rekrut sekali bayar, lalu gaji tiap ganti hari. `jeda` = detik antar pelayanan. */
export type Pos = 'loket' | 'toko' | 'timbang'
export const POS = ['loket', 'toko', 'timbang'] as const
export const NAMA_POS: Record<Pos, string> = { loket: 'Loket Tiket', toko: 'Toko Ikan', timbang: 'Timbangan' }
export const TINGKAT = [
  { nama: 'Paling lambat', rekrut: 400, gaji: 60, jeda: 10 },
  { nama: 'Lambat', rekrut: 700, gaji: 100, jeda: 7 },
  { nama: 'Sedang', rekrut: 1200, gaji: 170, jeda: 5 },
  { nama: 'Cepat', rekrut: 2000, gaji: 280, jeda: 3 },
  { nama: 'Sangat cepat', rekrut: 3500, gaji: 450, jeda: 2 },
] as const
export type Pekerja = { tingkat: number; semangat: number } // semangat 0-100; habis = keluar
export const BOSAN = { min: 20, acak: 16, ingat: 35 } as const // semangat turun 20-35 tiap hari

export function rekrut(u: Usaha, pos: Pos, tingkat: number): Usaha {
  const t = TINGKAT[tingkat]
  return !t || u.karyawan[pos] || u.koin < t.rekrut ? u
    : { ...u, koin: u.koin - t.rekrut, karyawan: { ...u.karyawan, [pos]: { tingkat, semangat: 100 } }, laporan: `Karyawan ${NAMA_POS[pos]} (${t.nama.toLowerCase()}) mulai bekerja.` }
}
export const berhentikan = (u: Usaha, pos: Pos): Usaha => ({ ...u, karyawan: { ...u.karyawan, [pos]: null }, laporan: `Karyawan ${NAMA_POS[pos]} diberhentikan.` })

/** Bonus sebesar satu kali gaji mengembalikan semangat. */
export function bonus(u: Usaha, pos: Pos): Usaha {
  const k = u.karyawan[pos]
  if (!k || k.semangat >= 100 || u.koin < TINGKAT[k.tingkat].gaji) return u
  return { ...u, koin: u.koin - TINGKAT[k.tingkat].gaji, karyawan: { ...u.karyawan, [pos]: { ...k, semangat: 100 } }, laporan: `Karyawan ${NAMA_POS[pos]} semangat lagi.` }
}

/** Saat hari berganti: gaji dibayar, semangat turun. Gaji kurang atau terlalu bosan = keluar. */
function gantiHari(u: Usaha, acak: () => number): Usaha {
  let { koin, laporan } = u
  const karyawan = { ...u.karyawan }
  for (const pos of POS) {
    const k = karyawan[pos]
    if (!k) continue
    const { gaji } = TINGKAT[k.tingkat]
    if (koin < gaji) { karyawan[pos] = null; laporan = `Gaji kurang, karyawan ${NAMA_POS[pos]} keluar.`; continue }
    koin -= gaji
    const semangat = k.semangat - BOSAN.min - Math.floor(acak() * BOSAN.acak)
    karyawan[pos] = semangat > 0 ? { ...k, semangat } : null
    if (semangat <= 0) laporan = `Karyawan ${NAMA_POS[pos]} bosan dan memilih keluar.`
    else if (semangat <= BOSAN.ingat) laporan = `Karyawan ${NAMA_POS[pos]} mulai bosan. Beri bonus.`
    else laporan = 'Gaji karyawan dibayar.'
  }
  return { ...u, koin, karyawan, laporan }
}

/** Karyawan toko menebar saat isi kolam di bawah separuh, tanpa memakai uang cadangan gaji. */
function isiKolam(u: Usaha): Usaha {
  if (total(u.stok) >= kapasitas(u.level) / 2) return u
  const cadangan = POS.reduce((a, pos) => a + (u.karyawan[pos] ? TINGKAT[u.karyawan[pos].tingkat].gaji : 0), 0)
  const i = u.tebarJenis < u.terbuka ? u.tebarJenis : 0
  return u.koin - IKAN[i].modal * BELI < cadangan ? u : tebar(u, i)
}

/** Kerja karyawan dalam satu detik, secepat tingkatnya. */
function kerja(u: Usaha, acak: () => number): Usaha {
  const { loket, toko, timbang } = u.karyawan
  let v = loket && u.detik % TINGKAT[loket.tingkat].jeda === 0 ? layaniLoket(u, acak) : u
  if (timbang && u.detik % TINGKAT[timbang.tingkat].jeda === 0) v = mulaiTimbang(bayarTimbang(v, acak))
  if (toko && u.detik % TINGKAT[toko.tingkat].jeda === 0) v = isiKolam(v)
  return v
}

export const MENIT_PER_DETIK = 4 // sehari penuh = 6 menit nyata
export const JAM_RT = 8 * 60
export const TUNGGU_RT = 20
export const waktu = (menit: number) => (menit < 300 || menit >= 1080 ? 'Malam' : menit < 660 ? 'Pagi' : menit < 900 ? 'Siang' : 'Sore')
export const jamTeks = (menit: number) => `${String(Math.floor(menit / 60)).padStart(2, '0')}:${String(menit % 60).padStart(2, '0')}`

/** Bu RT mengambil persen dari koin yang dimiliki saat ia datang, jadi belanja sambil menunggu tidak mengurangi iuran. */
function bayarRT(u: Usaha, persen: 20 | 50): Usaha {
  const bayar = Math.min(u.koin, Math.round((u.rtKoin * persen) / 100))
  return { ...u, koin: u.koin - bayar, rt: 0, rtKoin: 0, iuran: persen,
    laporan: persen === 20 ? `Bu RT Dindin masuk. Iuran 20%: ${bayar} koin.` : `Bu RT Dindin terlalu lama menunggu. Iuran 50%: ${bayar} koin.` }
}
export const izinkanRT = (u: Usaha) => (u.rt > 0 ? bayarRT(u, 20) : u)

export const RAMAI = { Pagi: 1, Siang: 0.6, Sore: 1.5, Malam: 0.4 } as const // pengali peluang datang
export const LANGKA_MALAM = 2
export const LOMBA = { tiap: 3, mulai: 9 * 60, selesai: 18 * 60, tiket: 1.5, ramai: 1.5, hadiah: 0.3 }

/** Membuka dan menutup lomba. Hadiah juara diambil dari sebagian uang tiket peserta, jadi pemilik tidak rugi. */
function aturLomba(u: Usaha): Usaha {
  const jam = u.menit >= LOMBA.mulai && u.menit < LOMBA.selesai
  if (u.lomba) {
    if (jam && u.hari === u.lombaHari) return u
    const hadiah = Math.min(u.koin, Math.round(u.lomba.tiket * LOMBA.hadiah))
    return { ...u, lomba: null, lombaHari: u.hari + LOMBA.tiap, koin: u.koin - hadiah,
      nama_baik: u.lomba.nama ? Math.min(100, u.nama_baik + 5) : u.nama_baik,
      laporan: u.lomba.nama ? `Juara lomba: ${u.lomba.nama}, ikan ${u.lomba.kg.toFixed(1)} kg. Hadiah ${hadiah} koin.` : `Lomba selesai tanpa juara. Hadiah ${hadiah} koin.` }
  }
  if (u.hari < u.lombaHari) return u
  // Terlewat (galatama tidak dibuka, atau simpanan lama): jadwalkan lagi.
  if (u.hari > u.lombaHari || u.menit >= LOMBA.selesai) return { ...u, lombaHari: u.hari + LOMBA.tiap }
  return jam && u.buka ? { ...u, lomba: { nama: '', kg: 0, tiket: 0 }, laporan: 'Lomba ikan terberat dimulai!' } : u
}

export const total = (stok: number[]) => stok.reduce((a, b) => a + b, 0)
export const kapasitas = (level: number) => level * 40
export const hargaPerluas = (level: number) => level * level * 400
export const hargaTiket = (tiket: number, paket: number) => Math.round(tiket * PAKET[paket].kali)
const bulat = (n: number) => Math.round(n * 100) / 100
/** Timbangan membaca per ons (0,1 kg). */
export const ons = (kg: number) => Math.round(kg * 10) / 10

/** Peluang seorang NPC datang tiap detik: nama baik dan ikan babon menarik orang, harga mahal mengusir. */
export const minat = (u: Usaha) =>
  Math.max(0.05, Math.min(0.45, 0.16 + (u.nama_baik - 50) / 500 + Math.min(0.06, total(u.stok.slice(2)) / 150) - (u.tiket - 30) / 300 - (u.hargaKg - 22) / 200 + (u.level - 1) * 0.02))

export function tebar(u: Usaha, i: number): Usaha {
  const biaya = IKAN[i].modal * BELI
  if (i >= u.terbuka || u.koin < biaya || total(u.stok) + BELI > kapasitas(u.level)) return u
  return { ...u, koin: u.koin - biaya, stok: u.stok.map((n, j) => (j === i ? n + BELI : n)) }
}

/** Membuka jenis ikan berikutnya, berurutan. */
export function bukaKunci(u: Usaha): Usaha {
  const f = IKAN[u.terbuka]
  return !f || u.koin < f.syarat ? u : { ...u, koin: u.koin - f.syarat, terbuka: u.terbuka + 1, laporan: `${f.nama} sekarang tersedia di Toko Ikan.` }
}

export function stokWarung(u: Usaha, i: number): Usaha {
  const biaya = MENU[i].modal * PORSI
  return u.koin < biaya ? u : { ...u, koin: u.koin - biaya, warung: u.warung.map((n, j) => (j === i ? n + PORSI : n)) }
}

/** Pemilik menyerahkan pesanan di stan; makanan dan minuman dibawa ke meja, umpan langsung ke tempat mancing. */
export function antarPesanan(u: Usaha): Usaha {
  const p = u.tamu.find((q) => q.ke === 'antre_warung' && q.pesan !== undefined && u.warung[q.pesan] > 0)
  if (!p || p.pesan === undefined) return u
  const i = p.pesan, { nama, jual } = MENU[i]
  return {
    ...u, koin: u.koin + jual, warung: u.warung.map((n, j) => (j === i ? n - 1 : n)),
    tamu: ganti(u, p, nama === 'Umpan'
      ? { ke: 'ke_kursi', t: 8, pesan: undefined, jago: p.jago * UMPAN_JAGO, ucap: 'Makasih, Bos!' }
      : { ke: 'ke_meja', t: 8, ucap: 'Makan di meja dulu, ya.' }),
    laporan: `${p.nama} beli ${nama.toLowerCase()}: ${jual} koin.`,
  }
}

export const biayaPakan = (u: Usaha) => 10 + Math.ceil(total(u.stok) / 2)
export const biayaAir = (u: Usaha) => u.level * 30
export const beriPakan = (u: Usaha): Usaha =>
  u.kenyang >= 100 || !total(u.stok) || u.koin < biayaPakan(u) ? u : { ...u, koin: u.koin - biayaPakan(u), kenyang: 100, laporan: 'Ikan sudah diberi pakan.' }
export const bersihkanAir = (u: Usaha): Usaha =>
  u.air >= 100 || u.koin < biayaAir(u) ? u : { ...u, koin: u.koin - biayaAir(u), air: 100, laporan: 'Air kolam bersih lagi.' }
export const RAWAT = { air: 40, kenyang: 30 } as const // di bawah ini pemancing kecewa
/** Pengali peluang makan umpan: 1 bila terawat, turun sampai 0,25 bila diabaikan. */
export const lahap = (u: { air: number; kenyang: number }) => Math.max(0.25, Math.min(1, u.air / 60) * Math.min(1, u.kenyang / 50))

export function perluas(u: Usaha): Usaha {
  const h = hargaPerluas(u.level)
  return u.buka || u.tamu.length || u.level >= MAX || u.koin < h ? u : { ...u, koin: u.koin - h, level: u.level + 1 }
}

export function saklar(u: Usaha): Usaha {
  if (!u.buka) return { ...u, buka: true, laporan: 'Galatama BUKA. Pemancing boleh masuk.' }
  // Yang belum punya tiket pulang; yang sudah bayar boleh menyelesaikan sesinya.
  const tamu = u.tamu.map((p) => (p.ke === 'datang' || p.ke === 'antre' ? { ...p, ke: 'pulang' as const, t: 14, ucap: 'Yah, sudah tutup.' } : p))
  return { ...u, buka: false, tamu, laporan: 'Galatama TUTUP. Tidak ada tamu baru.' }
}

/** Tempat di sekeliling kolam (sisi gerbang dikosongkan): dari beberapa titik acak, ambil yang paling lega. */
export function cariTempat(lain: { sudut: number }[], acak = Math.random) {
  let sudut = 0, lega = -1
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * 0.75 + 0.05 + acak() * (Math.PI * 1.5 - 0.1) // sisi depan untuk antrean
    const d = Math.min(9, ...lain.map((p) => Math.abs(Math.atan2(Math.sin(a - p.sudut), Math.cos(a - p.sudut)))))
    if (d > lega) { lega = d; sudut = a }
  }
  return { sudut, jarak: 0.7 + acak() * 0.9 }
}

const pilih = <T,>(a: readonly T[], acak: () => number) => a[Math.min(a.length - 1, Math.floor(acak() * a.length))]

/** Lama pemancing mau menunggu dilayani (detik) sebelum pulang. */
export const SABAR = { loket: 90, timbang: 150 } as const

const ganti = (u: Usaha, p: Tamu, ubah: Partial<Tamu>) => u.tamu.map((q) => (q.id === p.id ? { ...q, ...ubah } : q))
const batas = (n: number) => Math.max(0, Math.min(100, n))

/** Pemilik (kelak juga karyawan) menerima pemancing terdepan di loket. */
export function layaniLoket(u: Usaha, acak = Math.random): Usaha {
  const p = u.tamu.find((q) => q.ke === 'antre')
  if (!p) return u
  const tolak = (ucap: string): Usaha => ({ ...u, nama_baik: batas(u.nama_baik - 1), tamu: ganti(u, p, { ke: 'pulang', t: 14, ucap }), laporan: `${p.nama} batal beli tiket.` })
  if (!total(u.stok)) return tolak('Kolamnya kosong, Gan!')
  // Pilih paket terlama yang masih muat di dompet; NPC bisa batal.
  let paket = PAKET.length - 1
  while (paket >= 0 && hargaTiket(u.tiket, paket) > p.dompet) paket--
  if (paket < 0) return tolak(pilih(['Wah, kemahalan.', 'Lain kali saja.', 'Dompet tipis, Bos.'], acak))
  if (paket && acak() < 0.35) paket-- // tidak semua mau ambil paket terlama
  const kali = kaliTiket(p.kar ?? 0)
  const harga = Math.round(hargaTiket(u.tiket, paket) * (u.lomba ? LOMBA.tiket : 1)) * kali
  return {
    ...u, koin: u.koin + harga, omzetTiket: u.omzetTiket + harga,
    lomba: u.lomba && { ...u.lomba, tiket: u.lomba.tiket + harga },
    tamu: ganti(u, p, { lomba: !!u.lomba, paket, hargaKg: u.hargaKg, ke: 'ke_kursi', t: 7, ucap: pilih([`Paket ${PAKET[paket].nama}, ya.`, `Ambil ${PAKET[paket].nama}, Bos.`, 'Semoga dapat babon!'], acak) }),
    laporan: `${p.nama} beli tiket ${PAKET[paket].nama} ${harga} koin${kali > 1 ? ` (x${kali})` : ''}.`,
  }
}

/** Menaikkan ikan pemancing terdepan ke timbangan; satu orang sekali timbang. */
export function mulaiTimbang(u: Usaha): Usaha {
  const p = u.tamu.find((q) => q.ke === 'antre_timbang')
  return !p || u.tamu.some((q) => q.ke === 'timbang') ? u : { ...u, tamu: ganti(u, p, { ke: 'timbang', t: 0, ucap: 'Timbang, Bos.' }) }
}

/** Isi nota pemancing yang sedang ditimbang. */
export function hitungNota(p: Tamu): Nota {
  const berat = p.ikan.reduce((a, b) => a + b, 0), neto = ons(berat)
  // Harga per kg rata-rata sesuai jenis ikan di keranjang.
  const harga = Math.round((p.ikan.reduce((a, kg, n) => a + kg * IKAN[p.jenis[n] ?? 0].kali, 0) / berat) * p.hargaKg * 10) / 10
  return { nama: p.nama, ekor: p.ikan.length, bruto: ons(neto + WADAH), neto, harga, bayar: Math.round(neto * harga) }
}

/** Menerima pembayaran setelah semua ikan masuk keranjang. */
export function bayarTimbang(u: Usaha, acak = Math.random): Usaha {
  const p = u.tamu.find((q) => q.ke === 'timbang')
  if (!p || p.ditimbang < p.ikan.length) return u
  const n = hitungNota(p)
  return {
    ...u, koin: u.koin + n.bayar, omzetIkan: u.omzetIkan + n.bayar, dilayani: u.dilayani + 1,
    nama_baik: batas(u.nama_baik + (p.hargaKg > 28 ? 0 : 1)),
    nota: [n, ...u.nota].slice(0, 5),
    tamu: ganti(u, p, { ke: 'pulang', t: 14, ucap: pilih(['Mantap, Bos!', 'Besok datang lagi.', 'Lumayan buat makan.'], acak) }),
    laporan: `${p.nama} bayar ${n.neto.toFixed(1)} kg ikan: ${n.bayar} koin.`,
  }
}

/** Satu detik permainan. Loket dan timbangan tidak pernah otomatis; `jaga.timbang` = ada yang menjaga timbangan. */
export function langkah(u: Usaha, acak = Math.random, jaga: { timbang?: boolean } = {}): Usaha {
  const menit = (u.menit + MENIT_PER_DETIK) % 1440
  const hari = u.hari + (menit < u.menit ? 1 : 0)
  let { nama_baik, omzetTiket, omzetIkan, dilayani, nomor, laporan, koleksi } = u
  const { koin, nota } = u
  const stok = [...u.stok]
  // Kondisi kolam hanya menurun selama ada kegiatan; makin padat ikannya, makin cepat keruh.
  let { air, kenyang } = u
  if ((u.buka || u.tamu.length) && total(stok)) {
    air = Math.max(0, air - 0.08 - (total(stok) / kapasitas(u.level)) * 0.2)
    kenyang = Math.max(0, kenyang - 0.2)
  }
  const kotor = air < RAWAT.air, lapar = kenyang < RAWAT.kenyang
  if (kotor && u.air >= RAWAT.air) laporan = 'Air kolam mulai keruh. Bersihkan di Toko Ikan.'
  if (lapar && u.kenyang >= RAWAT.kenyang) laporan = 'Ikan kelaparan dan lemas. Beri pakan di Toko Ikan.'
  let tamu = u.tamu.map((p) => ({ ...p, t: Math.max(0, p.t - 1), ikan: [...p.ikan], jenis: [...p.jenis] }))
  const nilai = (d: number) => { nama_baik = Math.max(0, Math.min(100, nama_baik + d)) }
  const ubah = (p: Tamu, ke: Keadaan, t: number, ucap = '') => Object.assign(p, { ke, t, ucap })

  // Tidak ada batas jumlah: ramai tidaknya hanya ditentukan peluang datang.
  const kini = waktu(menit)
  let lomba = u.lomba && { ...u.lomba }
  if (u.buka && acak() < Math.min(0.75, minat(u) * RAMAI[kini] * (lomba ? LOMBA.ramai : 1))) {
    const kar = undiKarakter(tamu.map((p) => p.kar), acak, kini === 'Malam' ? LANGKA_MALAM : 1), r = RARITY[KARAKTER[kar].rarity]
    let nama: string = KARAKTER[kar].nama
    if (!koleksi[kar]) laporan = `Koleksi baru: ${nama} (${r.nama})!`
    else if (KARAKTER[kar].rarity >= 3) laporan = `${r.nama} datang: ${nama}!`
    koleksi = { ...koleksi, [kar]: (koleksi[kar] ?? 0) + 1 }
    if (tamu.some((p) => p.nama === nama)) nama += ` ${nomor + 1}`
    tamu.push({ id: ++nomor, ...cariTempat(tamu, acak), nama, kar, ke: 'datang', t: 7 + Math.floor(acak() * 4), // cukup lama untuk lewat gerbang sampai loket
      dompet: 25 + r.dompet + Math.floor(acak() * 90), jago: (0.7 + acak() * 0.7) * r.jago, paket: 0, hargaKg: u.hargaKg, ikan: [], jenis: [], ditimbang: 0, ucap: '' })
  }

  for (const p of tamu) {
    if (p.ke === 'datang' && !p.t) {
      ubah(p, 'antre', 0)
      p.sabar = SABAR.loket
      laporan = `${p.nama} menunggu di loket.`
    } else if (p.ke === 'antre' || p.ke === 'antre_timbang' || p.ke === 'timbang') {
      if (p.ke === 'timbang' && (jaga.timbang || u.karyawan.timbang)) {
        // Ikan masuk keranjang beberapa ekor sekaligus bila hasilnya banyak.
        p.ditimbang = Math.min(p.ikan.length, p.ditimbang + Math.ceil(p.ikan.length / 3))
        continue
      }
      p.sabar = (p.sabar ?? (p.ke === 'antre' ? SABAR.loket : SABAR.timbang)) - 1
      if (p.sabar <= 0) {
        nilai(p.ke === 'antre' ? -1 : -2)
        laporan = `${p.nama} pulang karena tidak ada yang melayani.`
        ubah(p, 'pulang', 14, 'Nggak ada yang jaga...')
      }
    } else if (p.ke === 'ke_warung' && !p.t) {
      ubah(p, 'antre_warung', 0)
      p.sabar = SABAR_JAJAN
      if (p.pesan !== undefined) laporan = `${p.nama} menunggu ${MENU[p.pesan].nama.toLowerCase()} di warung.`
    } else if (p.ke === 'antre_warung') {
      p.sabar = (p.sabar ?? SABAR_JAJAN) - 1
      if (p.sabar <= 0) { p.pesan = undefined; ubah(p, 'ke_kursi', 8, 'Pesanannya lama...') }
    } else if (p.ke === 'ke_meja' && !p.t) ubah(p, 'makan', LAMA_MAKAN)
    else if (p.ke === 'makan' && !p.t) { p.pesan = undefined; ubah(p, 'ke_kursi', 8, 'Kenyang, lanjut!') }
    else if (p.ke === 'ke_kursi' && !p.t) { ubah(p, 'mancing', p.sisa ?? PAKET[p.paket].detik); p.sisa = undefined }
    else if (p.ke === 'mancing') {
      const ada = total(stok)
      p.ucap = ''
      // Waktu mancing dihentikan dulu selama jajan.
      if (p.pesan === undefined && !p.jajan && p.t > 15) {
        const tersedia = MENU.map((_, i) => i).filter((i) => u.warung[i] > 0)
        if (tersedia.length && acak() < 0.04) Object.assign(p, { jajan: true, pesan: pilih(tersedia, acak) })
      }
      if (p.pesan !== undefined) {
        p.sisa = p.t
        ubah(p, 'ke_warung', 8, `Mau ${MENU[p.pesan].nama.toLowerCase()}, Bos!`)
        continue
      }
      if (ada && acak() < (0.02 + Math.min(1, ada / (u.level * 25)) * 0.07) * p.jago * lahap({ air, kenyang })) {
        let r = acak() * ada
        const i = stok.findIndex((n) => (r -= n) < 0)
        if (i >= 0 && acak() < IKAN[i].sulit) {
          stok[i]--
          p.ikan.push(bulat(IKAN[i].kg * (0.7 + acak() * 0.65)))
          p.jenis.push(i)
          const kg = p.ikan[p.ikan.length - 1]
          if (lomba && p.lomba && kg > lomba.kg) lomba = { ...lomba, nama: p.nama, kg }
          p.ucap = i >= 2 ? `${IKAN[i].nama}! Strike!` : pilih(['Strike!', 'Nah, makan!', 'Dapat!'], acak)
        } else if (i >= 2) p.ucap = 'Aduh, mocel!'
      }
      if (!p.t) {
        p.pesan = undefined
        const keluh = kotor ? 'Airnya keruh...' : lapar ? 'Ikannya lemas.' : ''
        if (keluh) nilai(-1)
        if (p.ikan.length) ubah(p, 'ke_timbang', 7, keluh || 'Waktunya nimbang.')
        else { ubah(p, 'pulang', 14, keluh || pilih(['Boncos...', 'Ikannya pintar.', 'Besok balas!'], acak)); nilai(-2); dilayani++ }
      }
    } else if (p.ke === 'ke_timbang' && !p.t) {
      ubah(p, 'antre_timbang', 0)
      p.sabar = SABAR.timbang
      laporan = `${p.nama} menunggu di timbangan.`
    }
  }
  tamu = tamu.filter((p) => p.ke !== 'pulang' || p.t > 0)

  if (!u.buka && !tamu.length && omzetTiket + omzetIkan > 0) {
    laporan = `Tutup buku hari ${hari}: ${dilayani} pemancing, tiket ${omzetTiket} + ikan ${omzetIkan} koin.`
    omzetTiket = omzetIkan = dilayani = 0
  }
  let baru = aturLomba({ ...u, air, kenyang, lomba, koin, stok, nama_baik, tamu, nota, omzetTiket, omzetIkan, dilayani, nomor, laporan, koleksi, hari, menit, detik: u.detik + 1 })
  // Saat lomba baru selesai karyawan jeda sedetik agar pengumuman juara tidak tertimpa.
  if (!u.lomba || baru.lomba) baru = kerja(baru, acak)
  if (hari > u.hari) baru = gantiHari(baru, acak)
  if (u.rt > 1) return { ...baru, rt: u.rt - 1 }
  if (u.rt === 1) return bayarRT(baru, 50)
  if (hari >= u.tagih && menit >= JAM_RT)
    return { ...baru, rt: TUNGGU_RT, rtKoin: baru.koin, tagih: hari + 2, laporan: 'Tok tok! Bu RT Dindin menunggu di gerbang.' }
  return baru
}
