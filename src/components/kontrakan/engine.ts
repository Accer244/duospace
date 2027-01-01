// Aturan Juragan Kontrakan. Tanpa DOM dan tanpa import agar bisa diuji langsung.
export const HARI = 120 // detik nyata per hari permainan
export const TIAP_TAGIH = 3
export const JEDA_CALON = 20
export const UBIN = 5
export const MAKS_PETAK = 12
export const TIAP_LISTRIK = 4 // hari antar tagihan listrik dan air
export const TENGGANG = 2 // hari sebelum diputus
export const RUSAK = {
  atap: { nama: 'Atap bocor', ikon: '🔧', biaya: 150_000 },
  listrik: { nama: 'Listrik korslet', ikon: '⚡', biaya: 100_000 },
  air: { nama: 'Air macet', ikon: '💧', biaya: 80_000 },
} as const
export type Rusak = keyof typeof RUSAK
const ELEKTRONIK = ['kipas', 'lampu', 'tv', 'dispenser', 'kulkas']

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

// nikah: hari ke berapa ia menikah di sini; anak: sudah punya anak.
export type Penghuni = { jenis: Golongan; nama: string; betah: number; lama: number; tagihan: number; nikah?: number; anak?: boolean; jodoh?: string; hamil?: number; minta?: Jenis; hadiah?: number }
// pos: menunggu di pos ronda; lihat: sedang berkeliling; pilih: sudah memilih petak.
export type Calon = { jenis: Golongan; nama: string; tahap?: 'pos' | 'lihat' | 'pilih'; pilih?: number }
const PEREMPUAN = ['Sinta', 'Wulan', 'Mbak Yani', 'Mbak Rini']
export const perempuan = (nama: string) => PEREMPUAN.includes(nama)
export const JODOH_PRIA = ['Bima', 'Galih', 'Yoga']
export const JODOH_WANITA = ['Putri', 'Ratna', 'Melati']
// pernikahan selalu antara laki-laki dan perempuan
export const jodohUntuk = (nama: string, n: number) => (perempuan(nama) ? JODOH_PRIA : JODOH_WANITA)[(nama.length + n) % 3]
export const hariMinggu = (hari: number) => hari % 7 === 0
export const menikah = (h: Penghuni) => h.jenis === 'pasangan' || h.nikah !== undefined
// arah: hadap tiap ubin (0-3). Boleh tidak ada pada simpanan lama.
export type Petak = { isi: (Jenis | null)[]; arah?: number[]; penghuni: Penghuni | null; rusak?: Rusak }
export type Usaha = { uang: number; petak: Petak[]; calon: Calon | null; jeda: number; hari: number; detik: number; temuan: string[]; kabar?: string[]; listrik?: number; tempo?: number; warung?: boolean; kas?: number }

const kosong = (): Petak => ({ isi: Array<Jenis | null>(UBIN * UBIN).fill(null), penghuni: null })
export const awal = (): Usaha => ({ uang: 1_500_000, petak: [kosong(), kosong(), kosong()], calon: null, jeda: 0, hari: 1, detik: 0, temuan: [], kabar: [] })

export const kombinasi = (p: Petak) => KOMBINASI.filter((k) => k.isi.every((j) => p.isi.includes(j)))
export const sewa = (p: Petak) =>
  200_000 + (p.penghuni?.nikah !== undefined ? 100_000 : 0) + (p.penghuni?.anak ? 50_000 : 0) + p.isi.reduce((n, j) => n + (j ? PERABOT[j].harga / 10 : 0), 0) + kombinasi(p).reduce((n, k) => n + k.bonus, 0)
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
  return penuhi(ganti(u, petak, ubah(p, ubin, jenis, arah), u.uang - PERABOT[jenis].harga), petak)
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

const kabari = (u: Usaha, teks: string): Usaha => ({ ...u, kabar: [teks, ...(u.kabar ?? [])].slice(0, 6) })

// Petak kosong yang paling banyak memenuhi keinginan; -1 bila tidak ada satu pun yang terpenuhi.
export function petakCocok(u: Usaha, jenis: Golongan) {
  let terbaik = -1
  let nilai = 0
  u.petak.forEach((p, i) => {
    if (p.penghuni) return
    const cocok = PENYEWA[jenis].mau.filter((j) => p.isi.includes(j)).length
    const n = cocok && cocok * 10 + kombinasi(p).length
    if (n > nilai) {
      nilai = n
      terbaik = i
    }
  })
  return terbaik
}

export const persilakan = (u: Usaha): Usaha =>
  u.calon && (u.calon.tahap ?? 'pos') === 'pos' && u.petak.some((p) => !p.penghuni) ? { ...u, calon: { ...u.calon, tahap: 'lihat' } } : u

export function selesaiLihat(u: Usaha): Usaha {
  if (u.calon?.tahap !== 'lihat') return u
  const pilih = petakCocok(u, u.calon.jenis)
  if (pilih < 0) return kabari({ ...u, calon: null, jeda: 0 }, `${u.calon.nama} tidak menemukan petak yang cocok dan pulang.`)
  return { ...u, calon: { ...u.calon, tahap: 'pilih', pilih } }
}

export function terima(u: Usaha): Usaha {
  const c = u.calon
  const petak = c?.pilih ?? -1
  const p = u.petak[petak]
  if (!c || c.tahap !== 'pilih' || !p || p.penghuni) return u
  const v = ganti(u, petak, { ...p, penghuni: { jenis: c.jenis, nama: c.nama, betah: 70, lama: 0, tagihan: 0 } })
  return { ...v, calon: null, jeda: 0 }
}

export const tolak = (u: Usaha): Usaha => (u.calon ? { ...u, calon: null, jeda: 0 } : u)

export function tagih(u: Usaha, petak: number): Usaha {
  const p = u.petak[petak]
  if (!p?.penghuni?.tagihan) return u
  return ganti(u, petak, { ...p, penghuni: { ...p.penghuni, tagihan: 0 } }, u.uang + p.penghuni.tagihan)
}

// Listrik dan air satu petak per tagihan; petak kosong tidak ditagih.
export const biayaListrik = (p: Petak) => (p.penghuni ? 30_000 + p.isi.filter((j) => j && ELEKTRONIK.includes(j)).length * 15_000 : 0)
export const diputus = (u: Usaha) => !!u.listrik && u.hari > (u.tempo ?? 0)

export function bayarListrik(u: Usaha): Usaha {
  if (!u.listrik || u.uang < u.listrik) return u
  return { ...u, uang: u.uang - u.listrik, listrik: 0 }
}

export function perbaiki(u: Usaha, petak: number): Usaha {
  const p = u.petak[petak]
  if (!p?.rusak || u.uang < RUSAK[p.rusak].biaya) return u
  return ganti(u, petak, { ...p, rusak: undefined }, u.uang - RUSAK[p.rusak].biaya)
}

export const HARGA_WARUNG = 2_000_000
export const HARGA_SEMBAKO = 50_000
export const CERITA: Record<Golongan, string> = {
  mahasiswa: 'Sedang menyusun skripsi dan sering begadang.',
  ojol: 'Narik dari pagi, ingin bisa istirahat dengan nyaman.',
  buruh: 'Kerja giliran di pabrik dan senang masak sendiri.',
  pasangan: 'Baru menikah dan sedang menabung untuk rumah.',
}

// Kejadian kampung berulang tiap 15 hari.
export const kejadian = (hari: number) =>
  hari % 15 === 5 ? ('arisan' as const) : hari % 15 === 10 ? ('lomba' as const) : hari % 15 === 0 ? ('banjir' as const) : null
// Tinggi air dalam satuan ubin (orang dewasa sekitar 1,1): naik pagi, surut menjelang hari berganti.
export const tinggiAir = (u: Usaha) => (kejadian(u.hari) === 'banjir' ? 0.5 * Math.min(1, (u.detik + 1) / 15, (HARI - u.detik) / 15) : 0)
export const KEJADIAN = {
  arisan: '🫖 Arisan warga hari ini. Penghuni senang.',
  lomba: '🎌 Lomba kampung hari ini! Penghuni gembira.',
  banjir: '🌊 Banjir! Air beberapa petak bermasalah.',
}

export function bukaWarung(u: Usaha): Usaha {
  if (u.warung || u.uang < HARGA_WARUNG) return u
  return { ...u, uang: u.uang - HARGA_WARUNG, warung: true, kas: 0 }
}
export const ambilKas = (u: Usaha): Usaha => (u.kas ? { ...u, uang: u.uang + u.kas, kas: 0 } : u)
const belanja = (p: Petak) => (p.penghuni ? (menikah(p.penghuni) ? 25_000 : 15_000) + (p.penghuni.anak ? 5_000 : 0) : 0)

export function sembako(u: Usaha, petak: number): Usaha {
  const p = u.petak[petak]
  const h = p?.penghuni
  if (!h || h.hadiah === u.hari || u.uang < HARGA_SEMBAKO) return u
  return ganti(u, petak, { ...p, penghuni: { ...h, betah: Math.min(100, h.betah + 8), hadiah: u.hari } }, u.uang - HARGA_SEMBAKO)
}

// Permintaan penghuni yang sudah dipenuhi: dapat tip dan betah naik.
function penuhi(u: Usaha, i: number): Usaha {
  const p = u.petak[i]
  const h = p?.penghuni
  if (!h?.minta || !p.isi.includes(h.minta)) return u
  const v = ganti(u, i, { ...p, penghuni: { ...h, minta: undefined, betah: Math.min(100, h.betah + 10) } }, u.uang + 100_000)
  return kabari(v, `🎁 ${h.nama} senang permintaannya dipenuhi (tip Rp100.000).`)
}

export function bukaPetak(u: Usaha): Usaha {
  const harga = hargaPetak(u)
  if (u.petak.length >= MAKS_PETAK || u.uang < harga) return u
  return { ...u, uang: u.uang - harga, petak: [...u.petak, kosong()] }
}

// Satu hari berlalu untuk satu petak. Mengembalikan petak baru dan kabar (bila ada).
function gantiHari(p: Petak, mati: boolean, acak: () => number): [Petak, string?] {
  const h = p.penghuni
  if (!h) return [p]
  const kurang = PENYEWA[h.jenis].mau.filter((j) => !p.isi.includes(j)).length
  const ganggu = (p.rusak ? 10 : 0) + (mati ? 8 : 0)
  const dasar = kurang ? -4 * kurang : 5
  const betah = Math.min(100, h.betah + (ganggu ? Math.min(0, dasar) - ganggu : dasar))
  // pindah; tagihan yang belum diambil hangus
  if (betah <= 0) return [{ ...p, penghuni: null, rusak: undefined }, `${h.nama} tidak betah dan pindah.`]
  const baru: Penghuni = { ...h, betah, lama: h.lama + 1 }
  let teks: string | undefined
  if (!menikah(baru) && betah >= 80 && baru.lama >= 4) {
    baru.nikah = baru.lama
    baru.jodoh = jodohUntuk(h.nama, baru.lama)
    teks = `💍 ${h.nama} menikah dengan ${baru.jodoh}!`
  } else if (menikah(baru) && !baru.anak && baru.hamil === undefined && betah >= 80 && baru.lama - (baru.nikah ?? 0) >= 4) {
    baru.hamil = baru.lama
    teks = `🤰 Keluarga ${h.nama} sedang menanti anak.`
  } else if (!baru.anak && baru.hamil !== undefined && baru.lama - baru.hamil >= 3) {
    baru.anak = true
    delete baru.hamil
    teks = `👶 Keluarga ${h.nama} dikaruniai anak!`
  }
  const hasil = { ...p, penghuni: baru }
  if (baru.lama % TIAP_TAGIH === 0) baru.tagihan += sewa(hasil)
  // kerusakan muncul acak, satu per petak
  if (!p.rusak && acak() > 0.88) {
    const semua = Object.keys(RUSAK) as Rusak[]
    hasil.rusak = semua[Math.floor(acak() * semua.length)]
    teks ??= `${RUSAK[hasil.rusak].ikon} ${RUSAK[hasil.rusak].nama} di petak ${h.nama}.`
  }
  // sesekali meminta satu barang yang belum ada
  if (!baru.minta && acak() > 0.9) {
    const belum = (Object.keys(PERABOT) as Jenis[]).filter((j) => !p.isi.includes(j))
    baru.minta = belum[Math.floor(acak() * belum.length)]
    if (baru.minta) teks ??= `🙏 ${h.nama} minta ${PERABOT[baru.minta].nama}.`
  }
  return [hasil, teks]
}

export function maju(u: Usaha, detik: number, acak: () => number): Usaha {
  let v = u
  for (let i = 0; i < detik; i++) {
    v = { ...v, detik: v.detik + 1 }
    if (v.detik >= HARI) {
      const mati = diputus({ ...v, hari: v.hari + 1 })
      const hasil = v.petak.map((p) => gantiHari(p, mati, acak))
      v = { ...v, detik: 0, hari: v.hari + 1, petak: hasil.map((h) => h[0]) }
      for (const [, teks] of hasil) if (teks) v = kabari(v, teks)
      const acara = kejadian(v.hari)
      if (acara) {
        const naik = acara === 'arisan' ? 5 : acara === 'lomba' ? 10 : 0
        v = kabari({
          ...v,
          petak: v.petak.map((p) => {
            if (!p.penghuni) return p
            if (acara === 'banjir') return !p.rusak && acak() > 0.5 ? { ...p, rusak: 'air' as const } : p
            return { ...p, penghuni: { ...p.penghuni, betah: Math.min(100, p.penghuni.betah + naik) } }
          }),
        }, KEJADIAN[acara])
      }
      if (v.warung) v = { ...v, kas: (v.kas ?? 0) + v.petak.reduce((n, p) => n + belanja(p), 0) }
      const biaya = v.petak.reduce((n, p) => n + biayaListrik(p), 0)
      if ((v.hari - 1) % TIAP_LISTRIK === 0 && biaya) {
        // tunggakan lama tetap memakai tenggat lamanya
        v = kabari({ ...v, listrik: (v.listrik ?? 0) + biaya, tempo: v.listrik ? v.tempo : v.hari + TENGGANG }, 'Tagihan listrik dan air datang.')
      }
    }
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

// Simpanan versi 4x4 dipindahkan ke petak 5x5 pada posisi yang sama.
function lebarkan(p: Petak): Petak {
  if (p.isi.length !== 16) return p
  const geser = <T,>(a: T[], kosong: T) => Array.from({ length: UBIN * UBIN }, (_, n) => (n % UBIN < 4 && n < 20 ? a[Math.floor(n / UBIN) * 4 + (n % UBIN)] : kosong))
  return { ...p, isi: geser<Jenis | null>(p.isi, null), arah: p.arah && geser(p.arah, 0) }
}

export function baca(teks: string | null): Usaha {
  try {
    const u = JSON.parse(teks ?? '') as Usaha
    u.petak = u.petak.map(lebarkan)
    u.kabar = Array.isArray(u.kabar) ? u.kabar.filter((k) => typeof k === 'string') : []
    const c = u.calon
    if (!(u.kas === undefined || angka(u.kas)) || ![undefined, true, false].includes(u.warung)) return awal()
    if (!u.petak.every((p) => !p.penghuni || ((p.penghuni.minta === undefined || Object.keys(PERABOT).includes(p.penghuni.minta)) && (p.penghuni.hadiah === undefined || angka(p.penghuni.hadiah))))) return awal()
    if (!u.petak.every((p) => !p.penghuni || ((p.penghuni.jodoh === undefined || typeof p.penghuni.jodoh === 'string') && (p.penghuni.hamil === undefined || angka(p.penghuni.hamil))))) return awal()
    if (![u.listrik, u.tempo].every((n) => n === undefined || angka(n))) return awal()
    if (!u.petak.every((p) => p.rusak === undefined || Object.keys(RUSAK).includes(p.rusak))) return awal()
    const sah = [u.uang, u.jeda, u.hari, u.detik].every(angka) && Array.isArray(u.temuan) && u.petak.length >= 3 && u.petak.length <= MAKS_PETAK &&
      u.petak.every((p) => p.isi.length === UBIN * UBIN && p.isi.every((j) => j === null || Object.keys(PERABOT).includes(j)) &&
        (p.arah === undefined || (Array.isArray(p.arah) && p.arah.every((a) => [0, 1, 2, 3].includes(a)))) &&
        (p.penghuni === null || (orang(p.penghuni) && [p.penghuni.betah, p.penghuni.lama, p.penghuni.tagihan].every(angka)))) &&
      (c === null || (orang(c) && (c.tahap === undefined || ['pos', 'lihat', 'pilih'].includes(c.tahap)) && (c.tahap !== 'pilih' || angka(c.pilih))))
    return sah ? u : awal()
  } catch {
    return awal()
  }
}

// Kode cadangan untuk memindahkan progres ke HP lain.
export const keKode = (u: Usaha) => btoa(encodeURIComponent(JSON.stringify(u)))
export function dariKode(kode: string): Usaha | null {
  try {
    const teks = decodeURIComponent(atob(kode.trim()))
    const asli = JSON.parse(teks) as Usaha
    const u = baca(teks)
    // baca() mengembalikan keadaan awal bila isinya tidak sah
    return u.uang === asli.uang && u.hari === asli.hari && u.petak.length === asli.petak.length ? u : null
  } catch {
    return null
  }
}
