// Gambar isometrik Juragan Kontrakan di canvas 2D. Semua bentuk digambar sendiri, tanpa aset luar.
import { bidang, kotak, orang, titik, type Pandang } from './bentuk'
import { MAKS_PETAK, UBIN, type Golongan, type Jenis, type Usaha } from './engine'
import { belakang, depan } from './lingkungan'

const LANGKAH = UBIN + 1 // jarak antarpetak dalam ubin (1 ubin jalan)
const TINGGI_DINDING = 1.3
const asal = (i: number): [number, number] => [(i % 3) * LANGKAH, Math.floor(i / 3) * LANGKAH]
export const jumlahTampil = (u: Usaha) => Math.min(MAKS_PETAK, u.petak.length + 1)

// fokus null = seluruh lahan 9 petak beserta lingkungan; angka = perbesar satu petak.
export function pandang(fokus: number | null, lebar: number, tinggi: number): Pandang {
  let kiri = Infinity, kanan = -Infinity, atas = Infinity, bawah = -Infinity
  for (const i of fokus === null ? Array.from({ length: MAKS_PETAK }, (_, n) => n) : [fokus]) {
    const [x, y] = asal(i)
    kiri = Math.min(kiri, x - (y + UBIN))
    kanan = Math.max(kanan, x + UBIN - y)
    atas = Math.min(atas, (x + y) / 2 - TINGGI_DINDING)
    bawah = Math.max(bawah, (x + y) / 2 + UBIN)
  }
  const skala = Math.min((lebar - 16) / (kanan - kiri), (tinggi - 16) / (bawah - atas))
  return { skala, ox: lebar / 2 - ((kiri + kanan) / 2) * skala, oy: tinggi / 2 - ((atas + bawah) / 2) * skala }
}

// Ketukan layar -> petak dan ubin.
export function kena(u: Usaha, v: Pandang, sx: number, sy: number): { petak: number; ubin: number } | null {
  const a = (sx - v.ox) / v.skala
  const b = ((sy - v.oy) / v.skala) * 2
  const gx = (a + b) / 2
  const gy = (b - a) / 2
  for (let i = 0; i < jumlahTampil(u); i++) {
    const [x, y] = asal(i)
    const dx = Math.floor(gx - x)
    const dy = Math.floor(gy - y)
    if (dx >= 0 && dx < UBIN && dy >= 0 && dy < UBIN) return { petak: i, ubin: dy * UBIN + dx }
  }
  return null
}

// Tiap perabot: daftar balok [x, y, z, lebar, dalam, tinggi, warna] dalam satuan ubin.
type Balok = [number, number, number, number, number, number, string]
const BENTUK: Record<Jenis, Balok[]> = {
  kasur: [[0.08, 0.08, 0, 0.84, 0.84, 0.18, '#8a5a3c'], [0.12, 0.12, 0.18, 0.76, 0.76, 0.12, '#7fa8e8'], [0.16, 0.16, 0.3, 0.68, 0.22, 0.08, '#ffffff']],
  kipas: [[0.35, 0.35, 0, 0.3, 0.3, 0.06, '#5b6475'], [0.47, 0.47, 0.06, 0.06, 0.06, 0.55, '#8d96a8'], [0.28, 0.45, 0.55, 0.44, 0.1, 0.44, '#bfe3f5']],
  lemari: [[0.12, 0.2, 0, 0.76, 0.55, 1.05, '#a5703f'], [0.4, 0.75, 0.45, 0.05, 0.02, 0.18, '#f2d27a'], [0.55, 0.75, 0.45, 0.05, 0.02, 0.18, '#f2d27a']],
  meja: [[0.15, 0.2, 0, 0.08, 0.08, 0.4, '#7a4e2b'], [0.77, 0.2, 0, 0.08, 0.08, 0.4, '#7a4e2b'], [0.15, 0.72, 0, 0.08, 0.08, 0.4, '#7a4e2b'], [0.77, 0.72, 0, 0.08, 0.08, 0.4, '#7a4e2b'], [0.1, 0.15, 0.4, 0.8, 0.7, 0.08, '#c89561']],
  lampu: [[0.38, 0.38, 0, 0.24, 0.24, 0.05, '#5b6475'], [0.47, 0.47, 0.05, 0.06, 0.06, 0.7, '#8d96a8'], [0.32, 0.32, 0.7, 0.36, 0.36, 0.22, '#ffd966']],
  kompor: [[0.15, 0.25, 0, 0.7, 0.5, 0.4, '#d8dce4'], [0.22, 0.34, 0.4, 0.22, 0.22, 0.06, '#33384a'], [0.56, 0.34, 0.4, 0.22, 0.22, 0.06, '#33384a']],
  rak: [[0.15, 0.25, 0, 0.7, 0.45, 0.08, '#b6bcc9'], [0.15, 0.25, 0.35, 0.7, 0.45, 0.06, '#b6bcc9'], [0.15, 0.25, 0.7, 0.7, 0.45, 0.06, '#b6bcc9'], [0.25, 0.35, 0.41, 0.2, 0.2, 0.12, '#f28c8c'], [0.55, 0.35, 0.41, 0.2, 0.2, 0.12, '#8fd19e']],
  tv: [[0.1, 0.25, 0, 0.8, 0.45, 0.3, '#8a5a3c'], [0.15, 0.42, 0.3, 0.7, 0.1, 0.48, '#22262f'], [0.2, 0.52, 0.36, 0.6, 0.01, 0.36, '#5aa9e6']],
  karpet: [[0.04, 0.04, 0, 0.92, 0.92, 0.03, '#c65d7b'], [0.2, 0.2, 0.03, 0.6, 0.6, 0.01, '#f3c6d3']],
  dispenser: [[0.3, 0.3, 0, 0.4, 0.4, 0.65, '#eef1f6'], [0.34, 0.34, 0.65, 0.32, 0.32, 0.36, '#6fc3f0']],
  kulkas: [[0.2, 0.22, 0, 0.6, 0.55, 1.1, '#cfe0ea'], [0.7, 0.77, 0.72, 0.05, 0.02, 0.24, '#5b6475'], [0.7, 0.77, 0.3, 0.05, 0.02, 0.3, '#5b6475']],
  tanaman: [[0.35, 0.35, 0, 0.3, 0.3, 0.25, '#c0714f'], [0.25, 0.25, 0.25, 0.5, 0.5, 0.3, '#4caf6a'], [0.35, 0.35, 0.55, 0.3, 0.3, 0.22, '#6fcf85']],
}
const BAJU: Record<Golongan, string> = { mahasiswa: '#4f7cd8', ojol: '#2fa561', buruh: '#d98a2b', pasangan: '#c65d9b' }

export function gambar(c: CanvasRenderingContext2D, u: Usaha, v: Pandang, fokus: number | null, dipilih: number | null, lebar: number, tinggi: number, t: number) {
  belakang(c, v, lebar, tinggi)
  for (let i = 0; i < MAKS_PETAK; i++) {
    if (fokus !== null && i !== fokus) continue
    const [x, y] = asal(i)
    const p = u.petak[i]
    if (i >= jumlahTampil(u)) {
      // lahan yang belum bisa dibeli: rumput liar
      for (const [dx, dy] of [[0.5, 0.7], [2.4, 1.3], [1.2, 2.8], [3, 3]]) kotak(c, v, x + dx, y + dy, 0, 0.35, 0.35, 0.25, '#6da85a')
      continue
    }
    const lantai: [number, number][] = [titik(v, x, y), titik(v, x + UBIN, y), titik(v, x + UBIN, y + UBIN), titik(v, x, y + UBIN)]
    if (!p) {
      bidang(c, lantai, '#c9c7d3')
      const [tx, ty] = titik(v, x + UBIN / 2, y + UBIN / 2)
      c.font = `${Math.max(14, v.skala * 1.4)}px sans-serif`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = '#4b4862'
      c.fillText('🔒', tx, ty)
      continue
    }
    bidang(c, [titik(v, x, y), titik(v, x + UBIN, y), titik(v, x + UBIN, y, TINGGI_DINDING), titik(v, x, y, TINGGI_DINDING)], '#f4d9a8')
    bidang(c, [titik(v, x, y), titik(v, x, y + UBIN), titik(v, x, y + UBIN, TINGGI_DINDING), titik(v, x, y, TINGGI_DINDING)], '#e3c08c')
    for (let n = 0; n < UBIN * UBIN; n++) {
      const a = x + (n % UBIN)
      const b = y + Math.floor(n / UBIN)
      bidang(c, [titik(v, a, b), titik(v, a + 1, b), titik(v, a + 1, b + 1), titik(v, a, b + 1)], n === dipilih && i === fokus ? '#ffe27a' : ((n % UBIN) + Math.floor(n / UBIN)) % 2 ? '#d9e4ec' : '#eaf1f6')
    }
    // Penghuni berdiri di ubin kosong paling depan; digambar sesuai urutan kedalaman.
    const tempat = p.penghuni ? p.isi.lastIndexOf(null) : -1
    const urut = p.isi.map((_, n) => n).sort((m, n) => (m % UBIN) + Math.floor(m / UBIN) - ((n % UBIN) + Math.floor(n / UBIN)))
    for (const n of urut) {
      const a = x + (n % UBIN)
      const b = y + Math.floor(n / UBIN)
      const j = p.isi[n]
      if (j) for (const [bx, by, bz, w, d, h, warna] of BENTUK[j]) kotak(c, v, a + bx, b + by, bz, w, d, h, warna)
      if (n === tempat && p.penghuni) orang(c, v, a + 0.5, b + 0.5, BAJU[p.penghuni.jenis])
    }
    if (p.penghuni?.tagihan) {
      const [tx, ty] = titik(v, x + UBIN / 2, y + UBIN / 2, 2)
      c.font = `${Math.max(16, v.skala)}px sans-serif`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('💰', tx, ty)
    }
  }
  if (fokus === null) depan(c, v, t)
}
