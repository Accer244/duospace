// Gerak orang di layar: datang dari jalan, menunggu, masuk petak, mondar-mandir, dan pergi.
// Hanya tampilan; aturan main tetap di engine.ts. Tanpa import nilai agar bisa diuji langsung.
import type { Golongan, Usaha } from './engine'

export type Posisi = [number, number]
export type Orang = { x: number; y: number; ax: number; ay: number; rute: Posisi[]; jalan: boolean; fase: number; jeda: number; jenis: Golongan; nama: string }
export type Warga = { calon: Orang | null; penghuni: (Orang | null)[]; pergi: Orang[]; t: number }

const LAJU = 2.4 // ubin per detik
const GERBANG: Posisi = [-8, 15.5]
const asal = (i: number): Posisi => [(i % 3) * 5, Math.floor(i / 3) * 5]
const lorong = (i: number): Posisi => [asal(i)[0] + 4.5, asal(i)[1] + 4.5]
export const depanPetak = (i: number): Posisi => [asal(i)[0] + 2, asal(i)[1] + 4.5]
// dari jalan lewat lorong antarpetak, tidak menembus dinding
export const ruteDatang = (i: number): Posisi[] => [[lorong(i)[0], GERBANG[1]], lorong(i), depanPetak(i)]
const rutePulang = (dari: Posisi): Posisi[] => {
  const kolom = Math.min(2, Math.max(0, Math.floor(dari[0] / 5)))
  const x = kolom * 5 + 4.5
  const y = Math.floor(Math.max(0, dari[1]) / 5) * 5 + 4.5
  return dari[1] >= 15 ? [GERBANG] : [[dari[0], y], [x, y], [x, GERBANG[1]], GERBANG]
}
const tengah = (i: number, n: number): Posisi => [asal(i)[0] + (n % 4) + 0.5, asal(i)[1] + Math.floor(n / 4) + 0.5]

const baru = ([x, y]: Posisi, o: { jenis: Golongan; nama: string }, rute: Posisi[] = []): Orang =>
  ({ x, y, ax: 0, ay: 1, rute, jalan: false, fase: 0, jeda: 1, jenis: o.jenis, nama: o.nama })
const sama = (a: Orang, b: { jenis: Golongan; nama: string }) => a.jenis === b.jenis && a.nama === b.nama

function langkah(o: Orang, dt: number) {
  let sisa = LAJU * dt
  o.jalan = o.rute.length > 0
  while (o.rute.length && sisa > 0) {
    const [tx, ty] = o.rute[0]
    const jarak = Math.hypot(tx - o.x, ty - o.y)
    if (jarak > 0) {
      o.ax = (tx - o.x) / jarak
      o.ay = (ty - o.y) / jarak
    }
    const maju = Math.min(jarak, sisa)
    o.x += o.ax * maju
    o.y += o.ay * maju
    o.fase += maju * 5
    sisa -= maju
    if (maju >= jarak) {
      o.x = tx
      o.y = ty
      o.rute.shift()
    }
  }
}

export const kosongWarga = (u: Usaha): Warga => ({
  calon: null,
  penghuni: u.petak.map((p, i) => (p.penghuni ? baru(tengah(i, Math.max(0, p.isi.lastIndexOf(null))), p.penghuni) : null)),
  pergi: [],
  t: -1,
})

// Samakan orang di layar dengan keadaan permainan, lalu gerakkan sampai waktu t (detik).
export function gerakkan(w: Warga, u: Usaha, t: number, acak: () => number) {
  const dt = w.t < 0 ? 0 : Math.min(0.2, Math.max(0, t - w.t))
  w.t = t

  u.petak.forEach((p, i) => {
    const o = w.penghuni[i]
    const h = p.penghuni
    if (o && (!h || !sama(o, h))) {
      o.rute = rutePulang([o.x, o.y])
      w.pergi.push(o)
      w.penghuni[i] = null
    }
    if (h && !w.penghuni[i]) {
      const n = Math.max(0, p.isi.lastIndexOf(null))
      const datang = w.calon && sama(w.calon, h) ? w.calon : baru(GERBANG, h)
      if (datang === w.calon) w.calon = null
      // lanjut dari posisinya sekarang: mundur ke jalan dulu hanya bila petak tujuan lain
      const diDepan = Math.hypot(datang.x - depanPetak(i)[0], datang.y - depanPetak(i)[1]) < 0.01
      const ke = diDepan ? [] : datang.y >= 15 ? ruteDatang(i) : [...rutePulang([datang.x, datang.y]).slice(0, -1), ...ruteDatang(i)]
      datang.rute = [...ke, [tengah(i, n)[0], depanPetak(i)[1]], tengah(i, n)]
      w.penghuni[i] = datang
    }
  })

  const kosong = u.petak.findIndex((p) => !p.penghuni)
  if (w.calon && (!u.calon || !sama(w.calon, u.calon))) {
    w.calon.rute = rutePulang([w.calon.x, w.calon.y])
    w.pergi.push(w.calon)
    w.calon = null
  }
  if (u.calon && !w.calon && kosong >= 0) w.calon = baru(GERBANG, u.calon, ruteDatang(kosong))

  w.penghuni.forEach((o, i) => {
    if (!o) return
    const isi = u.petak[i].isi
    if (!o.rute.length) {
      // mondar-mandir hanya ke ubin kosong di sebelahnya
      o.jeda -= dt
      const [bx, by] = asal(i)
      const x = Math.floor(o.x - bx)
      const y = Math.floor(o.y - by)
      if (o.jeda <= 0) {
        const pilihan = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .map(([dx, dy]) => [x + dx, y + dy])
          .filter(([a, b]) => a >= 0 && a < 4 && b >= 0 && b < 4 && isi[b * 4 + a] === null)
        if (pilihan.length) {
          const [a, b] = pilihan[Math.floor(acak() * pilihan.length)]
          o.rute = [tengah(i, b * 4 + a)]
        }
        o.jeda = 1.5 + acak() * 3
      }
    }
    langkah(o, dt)
  })
  if (w.calon) {
    langkah(w.calon, dt)
    if (!w.calon.rute.length) {
      w.calon.ax = 0
      w.calon.ay = -1
    }
  }
  w.pergi.forEach((o) => langkah(o, dt))
  w.pergi = w.pergi.filter((o) => o.rute.length)
}
