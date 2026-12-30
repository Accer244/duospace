/** Aturan Juragan Galatama: pemain pemilik pemancingan. Semua uang hanya koin permainan. */
export const IKAN = [
  { nama: 'Lele kecil', kg: 0.5, modal: 7, sulit: 1 },
  { nama: 'Lele sedang', kg: 1.5, modal: 20, sulit: 0.7 },
  { nama: 'Lele babon', kg: 4, modal: 52, sulit: 0.35 },
] as const
export const MAX = 5
export const DURASI = 40
export const BELI = 5 // jumlah ekor sekali tebar
export const AWAL_TIKET = 30
export const NAMA = ['Bang Jago', 'Mas Kumis', 'Bu Lele', 'Pak RT', 'Kang Asep', 'Mbak Sri', 'Om Joni', 'Cak Dul', 'Uda Rizal', 'Neng Ayu', 'Pak Haji', 'Si Bolang']

export type Pemancing = { nama: string; ekor: number; kg: number }
export type Usaha = {
  koin: number; stok: number[]; level: number; nama_baik: number; tiket: number; hargaKg: number
  hari: number; sisa: number; pemancing: Pemancing[]; laporan: string
}
export const AWAL: Usaha = { koin: 500, stok: [0, 0, 0], level: 1, nama_baik: 50, tiket: AWAL_TIKET, hargaKg: 22, hari: 1, sisa: 0, pemancing: [], laporan: 'Tebar ikan dulu, lalu buka pemancingan.' }

export const total = (stok: number[]) => stok.reduce((a, b) => a + b, 0)
export const kapasitas = (level: number) => level * 40
export const hargaPerluas = (level: number) => level * level * 400
/** Perkiraan tamu: nama baik dan ikan babon menarik orang, harga mahal mengusir. */
export const peminat = (u: Usaha) =>
  Math.max(0, Math.min(u.level * 2 + 2, Math.round(2 + u.nama_baik / 12 + Math.min(2, u.stok[2] / 5) - (u.tiket - 30) / 10 - (u.hargaKg - 22) / 5)))

export function tebar(u: Usaha, i: number): Usaha {
  const biaya = IKAN[i].modal * BELI
  if (u.sisa || u.koin < biaya || total(u.stok) + BELI > kapasitas(u.level)) return u
  return { ...u, koin: u.koin - biaya, stok: u.stok.map((n, j) => (j === i ? n + BELI : n)) }
}

export function perluas(u: Usaha): Usaha {
  const h = hargaPerluas(u.level)
  return u.sisa || u.level >= MAX || u.koin < h ? u : { ...u, koin: u.koin - h, level: u.level + 1 }
}

/** NPC datang dan langsung membayar tiket. */
export function buka(u: Usaha, acak = Math.random): Usaha {
  const n = peminat(u)
  if (u.sisa || !total(u.stok)) return u
  if (!n) return { ...u, laporan: 'Tidak ada yang datang. Turunkan harga tiket atau harga ikan.' }
  const mulai = Math.floor(acak() * NAMA.length)
  const pemancing = Array.from({ length: n }, (_, i) => ({ nama: NAMA[(mulai + i) % NAMA.length], ekor: 0, kg: 0 }))
  return { ...u, koin: u.koin + n * u.tiket, sisa: DURASI, pemancing, laporan: `${n} pemancing masuk. Tiket: +${n * u.tiket} koin.` }
}

/** Satu detik memancing. Detik terakhir: timbang ikan, NPC bayar. */
export function langkah(u: Usaha, acak = Math.random): Usaha {
  if (!u.sisa) return u
  const stok = [...u.stok]
  const pemancing = u.pemancing.map((p) => {
    const ada = total(stok)
    if (!ada || acak() > 0.02 + Math.min(1, ada / (u.level * 25)) * 0.07) return p
    let r = acak() * ada
    const i = stok.findIndex((n) => (r -= n) < 0)
    if (i < 0 || acak() > IKAN[i].sulit) return p
    stok[i]--
    return { ...p, ekor: p.ekor + 1, kg: p.kg + IKAN[i].kg }
  })
  const sisa = u.sisa - 1
  if (sisa) return { ...u, stok, pemancing, sisa }
  const kg = pemancing.reduce((a, p) => a + p.kg, 0)
  const bayar = Math.round(kg * u.hargaKg)
  const puas = pemancing.filter((p) => p.ekor).length
  const ubah = Math.round((puas / pemancing.length - 0.6) * 25)
  return {
    ...u, stok, pemancing, sisa, koin: u.koin + bayar, hari: u.hari + 1,
    nama_baik: Math.max(0, Math.min(100, u.nama_baik + ubah)),
    laporan: `Selesai. ${kg.toFixed(1)} kg ikan dibayar ${bayar} koin. ${puas} dari ${pemancing.length} pemancing dapat ikan, nama baik ${ubah >= 0 ? '+' : ''}${ubah}.`,
  }
}
