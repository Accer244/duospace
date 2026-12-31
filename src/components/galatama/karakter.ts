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
  ['Mitos 1', 'Mitos 2', 'Mitos 3'], // nama bawaan; diganti pemilik lewat menu Koleksi
]
export const KARAKTER = DAFTAR.flatMap((nama, rarity) => nama.map((n) => ({ nama: n, rarity })))
export const MITOS_AWAL = KARAKTER.findIndex((k) => k.rarity === 4)
export const namaKarakter = (i: number, mitos: string[]) => (KARAKTER[i].rarity === 4 ? mitos[i - MITOS_AWAL]?.trim() : '') || KARAKTER[i].nama

/** Undi rarity, lalu karakternya. Karakter istimewa tidak muncul dobel di waktu yang sama. */
export function undiKarakter(hadir: (number | undefined)[], acak: () => number) {
  let r = acak() * 100
  const rarity = Math.max(0, RARITY.findIndex((x) => (r -= x.peluang) < 0))
  const semua = KARAKTER.map((k, i) => ({ ...k, i }))
  let pool = semua.filter((k) => k.rarity === rarity && (!rarity || !hadir.includes(k.i)))
  if (!pool.length) pool = semua.filter((k) => !k.rarity)
  return pool[Math.min(pool.length - 1, Math.floor(acak() * pool.length))].i
}
