/** Karakter pemancing untuk Koleksi. Urutan tidak boleh diubah: simpanan memakai nomor urutnya. */
export const RARITY = [
  { nama: 'Biasa', peluang: 70, warna: '#b9c0c8', dompet: 0, jago: 1 },
  { nama: 'Langka', peluang: 20, warna: '#3b9cff', dompet: 20, jago: 1.15 },
  { nama: 'Epik', peluang: 7, warna: '#b266ff', dompet: 40, jago: 1.3 },
  { nama: 'Legenda', peluang: 2.5, warna: '#ffb01f', dompet: 70, jago: 1.5 },
  { nama: 'Mitos', peluang: 0.5, warna: '#ff3d5a', dompet: 120, jago: 1.8 },
] as const

const DAFTAR = [
  ['Bang Jago', 'Mas Asep', 'Pak Kumis', 'Kang Dedi', 'Om Joni', 'Cak Udin', 'Uda Rizal', 'Mbak Ayu', 'Bu Sri', 'Neng Rini', 'Pak Bambang', 'Mas Wawan'],
  ['Kang Bolang', 'Mbak Siti', 'Om Tono', 'Cak Dul', 'Pak RT', 'Bu Warung', 'Mas Ojol', 'Bang Sopir'],
  ['Juragan Beras', 'Pak Kades', 'Ratu Umpan', 'Si Tangan Dingin', 'Kapten Joran'],
  ['Mbah Pancing', 'Sultan Lele', 'Pendekar Kail'],
  ['Accer', 'Razllna'],
]
// Tambahan sesudah 31 karakter pertama; ditaruh di belakang agar nomor lama tidak bergeser.
const TAMBAHAN = [
  ['Kang Ujang', 'Mas Bejo', 'Pak Slamet', 'Bang Togar', 'Cak Paijo', 'Uda Fajar', 'Om Beni', 'Mbak Wati', 'Bu Tejo', 'Neng Lilis', 'Pak Harto', 'Mas Gilang', 'Kang Maman', 'Bang Ucok', 'Daeng Aco', 'Bli Made', 'Koh Aliong', 'Mas Parno', 'Pak Jarwo', 'Aa Iwan', 'Mbak Dewi', 'Bu Ningsih', 'Teh Euis', 'Mas Tukiman', 'Bang Rojali', 'Pak Sabar', 'Cak Mamat', 'Kang Entis', 'Om Frans', 'Lae Binsar', 'Mas Yanto', 'Pak Guru', 'Mbak Lastri', 'Bu Jamu', 'Neng Sari', 'Bang Jali', 'Pak Ogah', 'Mas Kribo'],
  ['Tukang Bakso', 'Tukang Parkir', 'Pak Satpam', 'Mas Barista', 'Bang Cukur', 'Pak Tani', 'Nelayan Joko', 'Tukang Sayur', 'Mas Bengkel', 'Pak Pos', 'Bu Bidan', 'Mas Kurir', 'Tukang Es Doger', 'Pak Hansip', 'Mbak Penjahit', 'Kang Cilok', 'Pak Sopir Truk', 'Mas Fotografer', 'Tukang Kayu', 'Pak Mantri', 'Bu Kantin', 'Mas Vlogger', 'Kang Siomay', 'Pak Ustaz', 'Mbak Apoteker', 'Bang Tambal Ban', 'Tukang Sate'],
  ['Juragan Sapi', 'Juragan Empang', 'Pak Lurah', 'Pak Camat', 'Raja Strike', 'Ratu Galatama', 'Si Mata Elang', 'Mister Umpan', 'Kapten Timbangan', 'Dokter Lele', 'Profesor Pelet', 'Jagoan Kampung', 'Bos Tambak', 'Si Anti Boncos', 'Nyonya Kolam', 'Panglima Senar', 'Detektif Ikan'],
  ['Mbah Jenggot', 'Nyai Umpan', 'Sultan Patin', 'Raja Gurame', 'Ratu Ikan Mas', 'Maestro Joran', 'Kakek Seribu Strike', 'Pendekar Pelampung', 'Datuk Kolam', 'Empu Kail', 'Si Pawang Lele', 'Jawara Babon'],
]
const susun = (d: string[][]) => d.flatMap((nama, rarity) => nama.map((n) => ({ nama: n, rarity })))
// Nomor 30 dulu Mitos ketiga; sekarang Legenda agar nomor sesudahnya tidak bergeser.
export const KARAKTER = [...susun(DAFTAR), { nama: 'Dewa Kolam', rarity: 3 }, ...susun(TAMBAHAN)]
export const MITOS_AWAL = KARAKTER.findIndex((k) => k.rarity === 4)
/** Pengali harga tiket: Mitos membayar tiga kali lipat. */
export const kaliTiket = (i: number) => (KARAKTER[i]?.rarity === 4 ? 3 : 1)

/** Undi rarity, lalu karakternya. Satu karakter tidak pernah hadir dua kali sekaligus, jadi tidak ada yang kembar. */
export function undiKarakter(hadir: (number | undefined)[], acak: () => number, langka = 1) {
  // `langka` > 1 memperbesar bobot semua rarity di atas Biasa (dipakai malam hari).
  const bobot = RARITY.map((x, i) => x.peluang * (i ? langka : 1))
  let r = acak() * bobot.reduce((a, b) => a + b, 0)
  const rarity = Math.max(0, bobot.findIndex((x) => (r -= x) < 0))
  const bebas = KARAKTER.map((k, i) => ({ ...k, i })).filter((k) => !hadir.includes(k.i))
  let pool = bebas.filter((k) => k.rarity === rarity)
  if (!pool.length) pool = bebas.filter((k) => !k.rarity)
  if (!pool.length) pool = bebas
  // Semua sedang hadir (praktis mustahil): pakai karakter pertama.
  return pool[Math.min(pool.length - 1, Math.floor(acak() * pool.length))]?.i ?? 0
}
