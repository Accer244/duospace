// Aturan Juragan Kontrakan. Tanpa DOM dan tanpa import agar bisa diuji langsung.
export const HARI = 40 // detik nyata per hari permainan
export const TIAP_TAGIH = 5
export const JEDA_CALON = 15
export const UBIN = 4
export const MAKS_PETAK = 9

export const PERABOT = {
  kasur: { nama: 'Kasur', harga: 300_000 },
  kipas: { nama: 'Kipas angin', harga: 150_000 },
  lemari: { nama: 'Lemari', harga: 250_000 },
  meja: { nama: 'Meja', harga: 150_000 },
  lampu: { nama: 'Lampu', harga: 75_000 },
  kompor: { nama: 'Kompor', harga: 200_000 },
  rak: { nama: 'Rak piring', harga: 100_000 },
  tv: { nama: 'TV', harga: 500_000 },
  karpet: { nama: 'Karpet', harga: 120_000 },
  dispenser: { nama: 'Dispenser', harga: 200_000 },
  kulkas: { nama: 'Kulkas', harga: 800_000 },
  tanaman: { nama: 'Tanaman', harga: 50_000 },
} as const
export type Jenis = keyof typeof PERABOT

export const KOMBINASI: { nama: string; isi: Jenis[]; bonus: number }[] = [
  { nama: 'Pojok Belajar', isi: ['meja', 'lampu'], bonus: 40_000 },
  { nama: 'Tidur Nyenyak', isi: ['kasur', 'kipas'], bonus: 60_000 },
  { nama: 'Dapur Mini', isi: ['kompor', 'rak'], bonus: 50_000 },
  { nama: 'Nonton Santai', isi: ['tv', 'karpet'], bonus: 90_000 },
  { nama: 'Serba Dingin', isi: ['kulkas', 'dispenser'], bonus: 130_000 },
  { nama: 'Sudut Asri', isi: ['tanaman', 'karpet'], bonus: 30_000 },
]

export const PENYEWA = {
  mahasiswa: { sebutan: 'Mahasiswa', nama: ['Bayu', 'Sinta', 'Rangga', 'Wulan'], mau: ['kasur', 'meja', 'lampu'] as Jenis[] },
  ojol: { sebutan: 'Ojol', nama: ['Mas Joko', 'Bang Udin', 'Mbak Yani'], mau: ['kasur', 'kipas', 'dispenser'] as Jenis[] },
  buruh: { sebutan: 'Buruh pabrik', nama: ['Pak Slamet', 'Mbak Rini', 'Mas Agus'], mau: ['kasur', 'kompor', 'lemari'] as Jenis[] },
  pasangan: { sebutan: 'Pasangan muda', nama: ['Dimas & Ayu', 'Rudi & Nia', 'Fajar & Lala'], mau: ['kasur', 'lemari', 'tv'] as Jenis[] },
}
export type Golongan = keyof typeof PENYEWA

export type Penghuni = { jenis: Golongan; nama: string; betah: number; lama: number; tagihan: number }
// arah: hadap tiap ubin (0-3). Boleh tidak ada pada simpanan lama.
export type Petak = { isi: (Jenis | null)[]; arah?: number[]; penghuni: Penghuni | null }
export type Usaha = { uang: number; petak: Petak[]; calon: { jenis: Golongan; nama: string } | null; jeda: number; hari: number; detik: number; temuan: string[] }

const kosong = (): Petak => ({ isi: Array<Jenis | null>(UBIN * UBIN).fill(null), penghuni: null })
export const awal = (): Usaha => ({ uang: 1_500_000, petak: [kosong(), kosong(), kosong()], calon: null, jeda: 0, hari: 1, detik: 0, temuan: [] })

export const kombinasi = (p: Petak) => KOMBINASI.filter((k) => k.isi.every((j) => p.isi.includes(j)))
export const sewa = (p: Petak) =>
  200_000 + p.isi.reduce((n, j) => n + (j ? PERABOT[j].harga / 10 : 0), 0) + kombinasi(p).reduce((n, k) => n + k.bonus, 0)
export const hargaPetak = (u: Usaha) => (u.petak.length - 2) * 1_000_000

function ganti(u: Usaha, i: number, p: Petak, uang = u.uang): Usaha {
  const temuan = [...new Set([...u.temuan, ...kombinasi(p).map((k) => k.nama)])]
  return { ...u, uang, temuan, petak: u.petak.map((lama, n) => (n === i ? p : lama)) }
}
export const arahUbin = (p: Petak, i: number) => p.arah?.[i] ?? 0
const ubah = (p: Petak, i: number, j: Jenis | null, a = 0): Petak => ({
  ...p,
  isi: p.isi.map((lama, n) => (n === i ? j : lama)),
  arah: p.isi.map((_, n) => (n === i ? a : arahUbin(p, n))),
})

export function taruh(u: Usaha, petak: number, jenis: Jenis, ubin: number, arah = 0): Usaha {
  const p = u.petak[petak]
  if (!p || p.isi[ubin] !== null || u.uang < PERABOT[jenis].harga) return u
  return ganti(u, petak, ubah(p, ubin, jenis, arah), u.uang - PERABOT[jenis].harga)
}

export function pindah(u: Usaha, petak: number, dari: number, ke: number): Usaha {
  const p = u.petak[petak]
  const j = p?.isi[dari]
  if (!p || !j || p.isi[ke] !== null) return u
  return ganti(u, petak, ubah(ubah(p, dari, null), ke, j, arahUbin(p, dari)))
}

export function putar(u: Usaha, petak: number, ubin: number): Usaha {
  const p = u.petak[petak]
  const j = p?.isi[ubin]
  if (!p || !j) return u
  return ganti(u, petak, ubah(p, ubin, j, (arahUbin(p, ubin) + 1) % 4))
}

export function jual(u: Usaha, petak: number, ubin: number): Usaha {
  const p = u.petak[petak]
  const j = p?.isi[ubin]
  if (!p || !j) return u
  return ganti(u, petak, ubah(p, ubin, null), u.uang + PERABOT[j].harga / 2)
}

export function terima(u: Usaha, petak: number): Usaha {
  const p = u.petak[petak]
  if (!u.calon || !p || p.penghuni) return u
  return { ...ganti(u, petak, { ...p, penghuni: { ...u.calon, betah: 70, lama: 0, tagihan: 0 } }), calon: null, jeda: 0 }
}

export const tolak = (u: Usaha): Usaha => (u.calon ? { ...u, calon: null, jeda: 0 } : u)

export function tagih(u: Usaha, petak: number): Usaha {
  const p = u.petak[petak]
  if (!p?.penghuni?.tagihan) return u
  return ganti(u, petak, { ...p, penghuni: { ...p.penghuni, tagihan: 0 } }, u.uang + p.penghuni.tagihan)
}

export function bukaPetak(u: Usaha): Usaha {
  const harga = hargaPetak(u)
  if (u.petak.length >= MAKS_PETAK || u.uang < harga) return u
  return { ...u, uang: u.uang - harga, petak: [...u.petak, kosong()] }
}

function gantiHari(p: Petak): Petak {
  const h = p.penghuni
  if (!h) return p
  const kurang = PENYEWA[h.jenis].mau.filter((j) => !p.isi.includes(j)).length
  const betah = Math.min(100, h.betah + (kurang ? -4 * kurang : 5))
  if (betah <= 0) return { ...p, penghuni: null } // pindah; tagihan yang belum diambil hangus
  const lama = h.lama + 1
  return { ...p, penghuni: { ...h, betah, lama, tagihan: h.tagihan + (lama % TIAP_TAGIH ? 0 : sewa(p)) } }
}

export function maju(u: Usaha, detik: number, acak: () => number): Usaha {
  let v = u
  for (let i = 0; i < detik; i++) {
    v = { ...v, detik: v.detik + 1 }
    if (v.detik >= HARI) v = { ...v, detik: 0, hari: v.hari + 1, petak: v.petak.map(gantiHari) }
    if (!v.calon && v.petak.some((p) => !p.penghuni)) {
      v = { ...v, jeda: v.jeda + 1 }
      if (v.jeda >= JEDA_CALON) {
        const semua = Object.keys(PENYEWA) as Golongan[]
        const jenis = semua[Math.floor(acak() * semua.length)]
        const nama = PENYEWA[jenis].nama
        v = { ...v, jeda: 0, calon: { jenis, nama: nama[Math.floor(acak() * nama.length)] } }
      }
    }
  }
  return v
}

const angka = (n: unknown) => Number.isFinite(n) && (n as number) >= 0
const orang = (o: { jenis: Golongan; nama: string }) => Object.keys(PENYEWA).includes(o.jenis) && typeof o.nama === 'string'

export function baca(teks: string | null): Usaha {
  try {
    const u = JSON.parse(teks ?? '') as Usaha
    const sah = [u.uang, u.jeda, u.hari, u.detik].every(angka) && Array.isArray(u.temuan) && u.petak.length >= 3 && u.petak.length <= MAKS_PETAK &&
      u.petak.every((p) => p.isi.length === UBIN * UBIN && p.isi.every((j) => j === null || Object.keys(PERABOT).includes(j)) &&
        (p.arah === undefined || (Array.isArray(p.arah) && p.arah.every((a) => [0, 1, 2, 3].includes(a)))) &&
        (p.penghuni === null || (orang(p.penghuni) && [p.penghuni.betah, p.penghuni.lama, p.penghuni.tagihan].every(angka)))) &&
      (u.calon === null || orang(u.calon))
    return sah ? u : awal()
  } catch {
    return awal()
  }
}
