// Gambar isometrik Juragan Kontrakan di canvas 2D. Semua bentuk digambar sendiri, tanpa aset luar.
import { air, bidang, kotak, orang, terendam, titik, type Pandang } from './bentuk'
import { asal, GERBANG_X, JALAN_Y } from './denah'
import { arahUbin, kejadian, tinggiAir, MAKS_PETAK, RUSAK, UBIN, type Golongan, type Jenis, type Usaha } from './engine'
import { diLuar, type Orang, type Warga } from './jalan'
import { belakang, depan } from './lingkungan'

const TINGGI_DINDING = 1.3
export const jumlahTampil = (u: Usaha) => Math.min(MAKS_PETAK, u.petak.length + 1)
export type Kamera = { z: number; x: number; y: number }

// fokus null = petak yang dimiliki sampai gerbang (bisa digeser dan diperbesar); angka = satu petak.
export function pandang(u: Usaha, fokus: number | null, lebar: number, tinggi: number, kam: Kamera): Pandang {
  let kiri = Infinity, kanan = -Infinity, atas = Infinity, bawah = -Infinity
  const masuk = (x: number, y: number, w: number, d: number) => {
    kiri = Math.min(kiri, x - (y + d))
    kanan = Math.max(kanan, x + w - y)
    atas = Math.min(atas, (x + y) / 2 - TINGGI_DINDING)
    bawah = Math.max(bawah, (x + w + y + d) / 2)
  }
  if (fokus === null) {
    for (let i = 0; i < u.petak.length; i++) masuk(...asal(i), UBIN, UBIN)
    masuk(GERBANG_X - 1, JALAN_Y - 3, 6, 7)
  } else masuk(...asal(fokus), UBIN, UBIN)
  const z = fokus === null ? kam.z : 1
  const skala = Math.min((lebar - 16) / (kanan - kiri), (tinggi - 16) / (bawah - atas)) * z
  return {
    skala,
    ox: lebar / 2 - ((kiri + kanan) / 2) * skala + (fokus === null ? kam.x : 0),
    oy: tinggi / 2 - ((atas + bawah) / 2) * skala + (fokus === null ? kam.y : 0),
  }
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

// Tiap perabot: daftar balok [x, y, z, lebar, dalam, tinggi, warna] dalam satuan ubin. Bagian depannya ke arah +y.
type Balok = [number, number, number, number, number, number, string]
const KAKI = (warna: string, t: number, x1 = 0.14, x2 = 0.78, y1 = 0.2, y2 = 0.72): Balok[] =>
  [[x1, y1, 0, 0.08, 0.08, t, warna], [x2, y1, 0, 0.08, 0.08, t, warna], [x1, y2, 0, 0.08, 0.08, t, warna], [x2, y2, 0, 0.08, 0.08, t, warna]]
const BENTUK: Record<Jenis, Balok[]> = {
  kasur: [
    [0.08, 0.02, 0, 0.84, 0.1, 0.6, '#6e432a'], [0.08, 0.12, 0, 0.84, 0.86, 0.16, '#8a5a3c'], [0.11, 0.14, 0.16, 0.78, 0.82, 0.14, '#f6f3ee'],
    [0.16, 0.18, 0.3, 0.3, 0.2, 0.09, '#ffffff'], [0.54, 0.18, 0.3, 0.3, 0.2, 0.09, '#ffffff'], [0.1, 0.44, 0.3, 0.8, 0.1, 0.06, '#c7dbf7'], [0.1, 0.54, 0.3, 0.8, 0.43, 0.05, '#5b8bd9'],
  ],
  kipas: [
    [0.3, 0.3, 0, 0.4, 0.4, 0.07, '#4a5263'], [0.46, 0.46, 0.07, 0.08, 0.08, 0.55, '#a7afbf'], [0.38, 0.38, 0.6, 0.24, 0.16, 0.2, '#4a5263'],
    [0.24, 0.55, 0.5, 0.52, 0.06, 0.52, '#dff1fb'], [0.46, 0.61, 0.56, 0.08, 0.02, 0.4, '#5aa9e6'], [0.3, 0.61, 0.72, 0.4, 0.02, 0.08, '#5aa9e6'],
  ],
  lemari: [
    [0.1, 0.18, 0, 0.8, 0.6, 0.08, '#6e432a'], [0.12, 0.2, 0.08, 0.76, 0.56, 1.0, '#a5703f'], [0.08, 0.16, 1.08, 0.84, 0.64, 0.08, '#6e432a'],
    [0.16, 0.76, 0.16, 0.32, 0.02, 0.86, '#bb8552'], [0.52, 0.76, 0.16, 0.32, 0.02, 0.86, '#bb8552'], [0.42, 0.78, 0.55, 0.04, 0.02, 0.18, '#f2d27a'], [0.54, 0.78, 0.55, 0.04, 0.02, 0.18, '#f2d27a'],
  ],
  meja: [
    ...KAKI('#7a4e2b', 0.42), [0.08, 0.14, 0.42, 0.84, 0.72, 0.08, '#c89561'], [0.2, 0.28, 0.5, 0.28, 0.22, 0.05, '#d9534f'], [0.22, 0.3, 0.55, 0.24, 0.18, 0.05, '#4f7cd8'],
    [0.64, 0.5, 0.5, 0.12, 0.12, 0.14, '#ffffff'],
  ],
  lampu: [
    [0.34, 0.34, 0, 0.32, 0.32, 0.06, '#4a5263'], [0.47, 0.47, 0.06, 0.06, 0.06, 0.68, '#a7afbf'],
    [0.28, 0.28, 0.72, 0.44, 0.44, 0.1, '#f2b93b'], [0.33, 0.33, 0.82, 0.34, 0.34, 0.12, '#ffd966'], [0.4, 0.4, 0.94, 0.2, 0.2, 0.08, '#fff0b3'],
  ],
  kompor: [
    [0.1, 0.2, 0, 0.8, 0.62, 0.42, '#b98a5e'], [0.06, 0.18, 0.42, 0.88, 0.66, 0.06, '#eceef2'], [0.18, 0.28, 0.48, 0.24, 0.24, 0.05, '#33384a'], [0.58, 0.28, 0.48, 0.24, 0.24, 0.05, '#33384a'],
    [0.6, 0.3, 0.53, 0.2, 0.2, 0.14, '#aab2c0'], [0.24, 0.82, 0.24, 0.1, 0.03, 0.1, '#33384a'], [0.66, 0.82, 0.24, 0.1, 0.03, 0.1, '#33384a'], [0.38, 0.64, 0.48, 0.24, 0.12, 0.03, '#2fa561'],
  ],
  rak: [
    [0.14, 0.22, 0, 0.06, 0.48, 0.9, '#8f97a8'], [0.8, 0.22, 0, 0.06, 0.48, 0.9, '#8f97a8'], [0.2, 0.24, 0.14, 0.6, 0.44, 0.05, '#c3c9d5'], [0.2, 0.24, 0.48, 0.6, 0.44, 0.05, '#c3c9d5'], [0.2, 0.24, 0.82, 0.6, 0.44, 0.05, '#c3c9d5'],
    [0.28, 0.34, 0.19, 0.22, 0.22, 0.18, '#f28c8c'], [0.56, 0.34, 0.19, 0.18, 0.22, 0.14, '#8fd19e'], [0.28, 0.34, 0.53, 0.06, 0.24, 0.22, '#ffffff'], [0.4, 0.34, 0.53, 0.06, 0.24, 0.22, '#ffffff'], [0.52, 0.34, 0.53, 0.06, 0.24, 0.22, '#ffffff'],
  ],
  tv: [
    [0.06, 0.24, 0, 0.88, 0.5, 0.3, '#8a5a3c'], [0.12, 0.74, 0.07, 0.34, 0.02, 0.16, '#a8744c'], [0.54, 0.74, 0.07, 0.34, 0.02, 0.16, '#a8744c'],
    [0.4, 0.42, 0.3, 0.2, 0.14, 0.06, '#33384a'], [0.08, 0.44, 0.36, 0.84, 0.08, 0.52, '#1d2028'], [0.13, 0.52, 0.41, 0.74, 0.01, 0.42, '#4aa3e8'], [0.18, 0.53, 0.62, 0.22, 0.01, 0.16, '#a9dcff'],
  ],
  karpet: [[0.03, 0.03, 0, 0.94, 0.94, 0.02, '#a83e5f'], [0.12, 0.12, 0.02, 0.76, 0.76, 0.01, '#f3c6d3'], [0.24, 0.24, 0.03, 0.52, 0.52, 0.01, '#c65d7b'], [0.4, 0.4, 0.04, 0.2, 0.2, 0.01, '#ffe7a8']],
  dispenser: [
    [0.28, 0.3, 0, 0.44, 0.42, 0.66, '#eef1f6'], [0.34, 0.72, 0.22, 0.32, 0.02, 0.28, '#3c4257'], [0.38, 0.74, 0.38, 0.08, 0.04, 0.08, '#d9463f'], [0.54, 0.74, 0.38, 0.08, 0.04, 0.08, '#2f6fd0'],
    [0.42, 0.44, 0.66, 0.16, 0.16, 0.07, '#5aa9e6'], [0.32, 0.34, 0.73, 0.36, 0.36, 0.36, '#8fd3f7'], [0.38, 0.4, 1.09, 0.24, 0.24, 0.07, '#5aa9e6'],
  ],
  kulkas: [
    [0.18, 0.2, 0, 0.64, 0.58, 1.18, '#d5e4ee'], [0.2, 0.78, 0.05, 0.6, 0.02, 0.68, '#e9f2f8'], [0.2, 0.78, 0.78, 0.6, 0.02, 0.36, '#e9f2f8'],
    [0.7, 0.8, 0.36, 0.04, 0.03, 0.3, '#5b6475'], [0.7, 0.8, 0.84, 0.04, 0.03, 0.22, '#5b6475'], [0.28, 0.8, 0.92, 0.14, 0.01, 0.12, '#ffd966'],
  ],
  tanaman: [
    [0.34, 0.34, 0, 0.32, 0.32, 0.24, '#b5613f'], [0.31, 0.31, 0.24, 0.38, 0.38, 0.06, '#d1805c'], [0.46, 0.46, 0.3, 0.08, 0.08, 0.22, '#6e432a'],
    [0.22, 0.4, 0.42, 0.3, 0.3, 0.2, '#3f9a55'], [0.48, 0.26, 0.48, 0.3, 0.3, 0.2, '#4caf6a'], [0.36, 0.34, 0.64, 0.3, 0.3, 0.22, '#6fcf85'],
  ],
}

// Putar balok di dalam ubinnya, lalu urutkan dari belakang ke depan.
function hadap(jenis: Jenis, arah: number): Balok[] {
  let daftar = BENTUK[jenis]
  for (let i = 0; i < arah; i++) daftar = daftar.map(([x, y, z, w, d, h, warna]): Balok => [1 - y - d, x, z, d, w, h, warna])
  const dulu = (a: Balok, b: Balok) => {
    const e = 0.001
    if (a[2] + a[5] <= b[2] + e) return -1
    if (b[2] + b[5] <= a[2] + e) return 1
    if (a[0] + a[3] <= b[0] + e || a[1] + a[4] <= b[1] + e) return -1
    if (b[0] + b[3] <= a[0] + e || b[1] + b[4] <= a[1] + e) return 1
    return 0
  }
  return [...daftar].sort(dulu)
}
const BAJU: Record<Golongan, string> = { mahasiswa: '#4f7cd8', ojol: '#2fa561', buruh: '#d98a2b', pasangan: '#c65d9b' }

export function gambar(c: CanvasRenderingContext2D, u: Usaha, v: Pandang, fokus: number | null, dipilih: number | null, lebar: number, tinggi: number, t: number, w: Warga) {
  belakang(c, v, lebar, tinggi)
  const h = tinggiAir(u)
  // air di lorong dan halaman
  if (h > 0) air(c, v, -0.8, -0.8, 21.8, 28.9, h)
  const lukis = (o: Orang) => terendam(c, v, o.x, o.y, h, t, () => badan(o))
  const badan = (o: Orang) => {
    // anak digambar lebih kecil dengan titik pijak yang sama
    const k = o.peran === 'anak' ? 0.6 : 1
    const kecil = { skala: v.skala * k, ox: v.ox + (o.x - o.y) * v.skala * (1 - k), oy: v.oy + ((o.x + o.y) / 2) * v.skala * (1 - k) }
    orang(c, kecil, o.x, o.y, o.peran === 'pasangan' ? '#e0567a' : o.peran === 'anak' ? '#f2c14e' : BAJU[o.jenis], 0, o.ax, o.ay, o.fase, o.jalan, o.wanita, o.peran !== 'anak' && o.wanita && u.petak.some((p, i) => p.penghuni?.hamil !== undefined && w.keluarga[i]?.includes(o)))
  }
  const semua = [...w.keluarga.flat(), w.calon, ...w.pergi].filter((o): o is Orang => !!o && !diLuar(o) && !o.tidur).sort((a, b) => a.x + a.y - b.x - b.y)
  // petak (sel 5x5) tempat orang berdiri; menentukan urutan gambar terhadap dinding
  const sel = (o: Orang) => (o.y >= JALAN_Y - 1.5 || o.x < 0 ? -1 : (3 - Math.min(3, Math.floor(o.y / 7))) * 3 + Math.min(2, Math.floor(o.x / 7)))
  // dari baris belakang ke depan
  for (const i of Array.from({ length: MAKS_PETAK }, (_, n) => n).sort((a, b) => asal(a)[1] - asal(b)[1] || asal(a)[0] - asal(b)[0])) {
    if (fokus !== null && i !== fokus) continue
    const [x, y] = asal(i)
    const p = u.petak[i]
    if (i >= jumlahTampil(u)) {
      // lahan yang belum bisa dibeli: rumput liar
      for (const [dx, dy] of [[0.5, 0.7], [2.4, 1.3], [1.2, 2.8], [3, 3]]) kotak(c, v, x + dx, y + dy, 0, 0.35, 0.35, 0.25, '#6da85a')
      if (fokus === null) semua.filter((o) => sel(o) === i).forEach(lukis)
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
    // Orang di dalam petak digambar sesuai kedalamannya di antara perabot.
    const dalam = semua.filter((o) => o.x >= x && o.x < x + UBIN && o.y >= y && o.y < y + UBIN)
    const urut = p.isi.map((_, n) => n).sort((m, n) => (m % UBIN) + Math.floor(m / UBIN) - ((n % UBIN) + Math.floor(n / UBIN)))
    for (const n of urut) {
      const a = x + (n % UBIN)
      const b = y + Math.floor(n / UBIN)
      const j = p.isi[n]
      if (j) {
        if (j !== 'karpet') bidang(c, [titik(v, a + 0.08, b + 0.12), titik(v, a + 0.98, b + 0.12), titik(v, a + 0.98, b + 0.98), titik(v, a + 0.08, b + 0.98)], 'rgba(40,30,30,0.14)')
        for (const [bx, by, bz, lb, d, h, warna] of hadap(j, arahUbin(p, n))) kotak(c, v, a + bx, b + by, bz, lb, d, h, warna)
      }
      dalam.filter((o) => Math.floor(o.x) === a && Math.floor(o.y) === b).forEach(lukis)
    }
    // yang tidur: kepala di bantal, berjajar di kasur
    const tidur = (w.keluarga[i] ?? []).filter((o) => o.tidur)
    const kasur = p.isi.indexOf('kasur')
    if (tidur.length && kasur >= 0) {
      const a = x + (kasur % UBIN)
      const b = y + Math.floor(kasur / UBIN)
      tidur.forEach((o, n) => {
        const [px, py] = titik(v, a + 0.28 + n * 0.22, b + 0.3, 0.46)
        c.beginPath()
        c.arc(px, py, (o.peran === 'anak' ? 0.1 : 0.15) * v.skala, 0, Math.PI * 2)
        c.fillStyle = o.wanita ? '#241a14' : '#6b4a36'
        c.fill()
      })
      const [zx, zy] = titik(v, a + 0.5, b + 0.5, 1.4)
      c.font = `${Math.max(12, v.skala * 0.8)}px sans-serif`
      c.textAlign = 'center'
      c.fillText('💤', zx, zy - Math.abs(Math.sin(t * 1.5)) * 4)
    }
    // pagar depan rendah dengan pintu di tengah sisi bawah
    const pagar = '#b98a5e'
    kotak(c, v, x, y + UBIN - 0.08, 0, 1.9, 0.08, 0.35, pagar)
    kotak(c, v, x + 3.1, y + UBIN - 0.08, 0, 1.9, 0.08, 0.35, pagar)
    kotak(c, v, x + UBIN - 0.08, y, 0, 0.08, UBIN, 0.35, pagar)
    for (const px of [1.85, 3.05]) kotak(c, v, x + px, y + UBIN - 0.12, 0, 0.12, 0.12, 0.7, '#6e432a')
    // air masuk petak: lantai dan bagian bawah perabot terendam
    if (h > 0) {
      air(c, v, x, y, UBIN, UBIN, h)
      dalam.forEach(lukis)
    }
    // yang di lorong dekat petak ini
    if (fokus === null) semua.filter((o) => sel(o) === i && !dalam.includes(o)).forEach(lukis)
    if (p.penghuni && p.penghuni.nikah !== undefined && p.penghuni.lama - p.penghuni.nikah < 1) {
      const [hx, hy] = titik(v, x + 1, y + 1, 2.4)
      c.font = `${Math.max(16, v.skala)}px sans-serif`
      c.textAlign = 'center'
      c.fillText('💍❤️', hx, hy - Math.abs(Math.sin(t * 2)) * 6)
      // janur kuning di depan pintu
      for (const [px, arah] of [[1.5, 1], [3.5, -1]]) {
        c.beginPath()
        c.moveTo(...titik(v, x + px, y + UBIN + 0.3, 0))
        c.quadraticCurveTo(...titik(v, x + px, y + UBIN + 0.3, 2.6), ...titik(v, x + px + arah * 0.9, y + UBIN + 0.3, 1.7))
        c.strokeStyle = '#f2c200'
        c.lineWidth = 0.14 * v.skala
        c.stroke()
      }
    }
    if (p.rusak) {
      if (p.rusak !== 'listrik') bidang(c, [titik(v, x + 3, y + 0.5), titik(v, x + 4.2, y + 0.9), titik(v, x + 3.8, y + 2), titik(v, x + 2.8, y + 1.5)], 'rgba(74,163,232,0.6)')
      const [rx, ry] = titik(v, x + 4, y + 1, 2)
      c.font = `${Math.max(16, v.skala)}px sans-serif`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(RUSAK[p.rusak].ikon, rx, ry - Math.abs(Math.sin(t * 3)) * 5)
    }
    if (p.penghuni?.tagihan) {
      const [tx, ty] = titik(v, x + UBIN / 2, y + UBIN / 2, 2)
      c.font = `${Math.max(16, v.skala)}px sans-serif`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('💰', tx, ty)
    }
  }
  if (fokus === null) {
    depan(c, v, t, kejadian(u.hari), !!u.warung, h)
    semua.filter((o) => sel(o) === -1).forEach(lukis)
  }
  // malam: layar menggelap, petak berpenghuni dengan lampu bersinar
  if (u.detik >= 100 || u.detik < 10) {
    c.fillStyle = 'rgba(18,26,66,0.38)'
    c.fillRect(0, 0, lebar, tinggi)
    u.petak.forEach((p, i) => {
      const n = p.isi.indexOf('lampu')
      if (n < 0 || !p.penghuni || (fokus !== null && i !== fokus)) return
      const [x, y] = asal(i)
      const [lx, ly] = titik(v, x + (n % UBIN) + 0.5, y + Math.floor(n / UBIN) + 0.5, 0.9)
      const sinar = c.createRadialGradient(lx, ly, 0, lx, ly, v.skala * 3.5)
      sinar.addColorStop(0, 'rgba(255,214,120,0.55)')
      sinar.addColorStop(1, 'rgba(255,214,120,0)')
      c.fillStyle = sinar
      c.beginPath()
      c.arc(lx, ly, v.skala * 3.5, 0, Math.PI * 2)
      c.fill()
    })
  }
}
