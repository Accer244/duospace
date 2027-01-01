// Gerak orang di layar: menunggu di pos ronda, melihat-lihat, masuk, berangkat kerja, pulang, dan pindah.
// Hanya tampilan; aturan main tetap di engine.ts. Tanpa import nilai agar bisa diuji langsung (denah digabung saat tes).
import { asal, GERBANG_X, JALAN_Y, pintu, POS } from './denah'
import type { Golongan, Usaha } from './engine'

export type Posisi = [number, number]
// titik rute; angka ketiga = lama berhenti di sana (detik)
type Titik = [number, number, number?]
export type Peran = 'utama' | 'pasangan' | 'anak'
export type Orang = { x: number; y: number; ax: number; ay: number; rute: Titik[]; jalan: boolean; fase: number; jeda: number; jenis: Golongan; nama: string; peran: Peran; keluar: boolean; wanita: boolean; tidur: boolean }
export type Warga = { calon: Orang | null; tujuan: string; keluarga: Orang[][]; pergi: Orang[]; t: number }

const LAJU = 3 // ubin per detik
const WANITA = ['Sinta', 'Wulan', 'Mbak Yani', 'Mbak Rini']
const UJUNG: Posisi = [-9, JALAN_Y]
const GERBANG: Posisi = [GERBANG_X, JALAN_Y]
const tengah = (i: number, n: number): Posisi => [asal(i)[0] + (n % 5) + 0.5, asal(i)[1] + Math.floor(n / 5) + 0.5]
const diDalam = (o: Orang, i: number) => o.x >= asal(i)[0] && o.x < asal(i)[0] + 5 && o.y >= asal(i)[1] && o.y < asal(i)[1] + 5

// Keluar dari posisi sekarang menuju gerbang lewat pintu dan lorong (tidak menembus dinding).
function keGerbang(o: { x: number; y: number }): Titik[] {
  if (o.y >= JALAN_Y - 0.5) return [GERBANG]
  const kolom = Math.min(2, Math.max(0, Math.floor(o.x / 7)))
  const baris = Math.min(3, Math.max(0, Math.floor(o.y / 7)))
  const lx = kolom * 7
  const ly = baris * 7
  const rute: Titik[] = []
  if (o.y - ly < 5 && o.x - lx < 5) rute.push([lx + 2.5, ly + 4.5], [lx + 2.5, ly + 5.9])
  else rute.push([o.x, ly + 5.9])
  rute.push([GERBANG_X, ly + 5.9], GERBANG)
  return rute
}
// Dari gerbang ke depan pintu petak i.
const dariGerbang = (i: number): Titik[] => [[GERBANG_X, pintu(i)[1]], pintu(i)]
// Dari mana pun ke depan pintu petak i.
const keDepan = (o: Orang, i: number): Titik[] => {
  const [px, py] = pintu(i)
  if (Math.abs(o.x - px) + Math.abs(o.y - py) < 0.05) return []
  if (o.y >= JALAN_Y - 0.5) return [GERBANG, ...dariGerbang(i)]
  // lewat lorong utama; titik gerbang di jalan raya tidak perlu disinggahi
  return [...keGerbang(o).slice(0, -1), ...dariGerbang(i)]
}
const masukPetak = (i: number, n: number): Titik[] => [[pintu(i)[0], asal(i)[1] + 4.5], tengah(i, n)]

const baru = ([x, y]: Posisi, o: { jenis: Golongan; nama: string }, peran: Peran = 'utama', rute: Titik[] = []): Orang =>
  ({ x, y, ax: 0, ay: 1, rute, jalan: false, fase: 0, jeda: 1, jenis: o.jenis, nama: o.nama, peran, keluar: false, wanita: false, tidur: false })
const sama = (a: Orang, b: { jenis: Golongan; nama: string }) => a.jenis === b.jenis && a.nama === b.nama
export const diLuar = (o: Orang) => o.keluar && !o.rute.length

function langkah(o: Orang, dt: number) {
  let sisa = LAJU * dt // dt sudah diperlambat saat banjir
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
      const tunggu = o.rute[0][2] ?? 0
      if (tunggu > 0) {
        // berhenti sebentar sambil melihat ke dalam petak
        o.rute[0] = [tx, ty, Math.max(0, tunggu - sisa / LAJU)]
        o.jalan = false
        o.ax = 0
        o.ay = -1
        if (o.rute[0][2]) return
      }
      o.rute.shift()
    }
  }
}

// jam kerja dalam detik hari permainan (0-119); pasangan belanja menjelang malam
const pergiKerja = (peran: Peran, i: number, detik: number, libur: boolean) =>
  peran === 'utama' ? !libur && detik >= 15 + i * 2 && detik < 65 + i * 2 : peran === 'pasangan' ? detik >= 78 && detik < 98 : false

const anggota = (u: Usaha, i: number): Peran[] => {
  const h = u.petak[i].penghuni
  if (!h) return []
  const berdua = h.jenis === 'pasangan' || h.nikah !== undefined
  return ['utama', ...(berdua ? ['pasangan' as const] : []), ...(h.anak ? ['anak' as const] : [])]
}

const ubinKosong = (isi: unknown[]) => {
  const n = isi.lastIndexOf(null)
  return n < 0 ? 22 : n
}

export const kosongWarga = (u: Usaha): Warga => ({
  calon: null,
  tujuan: '',
  keluarga: u.petak.map((p, i) => anggota(u, i).map((peran) => baru(tengah(i, ubinKosong(p.isi)), p.penghuni!, peran))),
  pergi: [],
  t: -1,
})

// Samakan orang di layar dengan keadaan permainan, lalu gerakkan sampai waktu t (detik).
// Mengembalikan true bila calon penyewa sudah selesai melihat-lihat.
export function gerakkan(w: Warga, u: Usaha, t: number, acak: () => number): boolean {
  const dt = w.t < 0 ? 0 : Math.min(0.2, Math.max(0, t - w.t))
  w.t = t
  const banjir = u.hari % 15 === 0
  const gerak = banjir ? dt * 0.4 : dt // berjalan lebih berat di air
  const usir = (o: Orang) => {
    if (diLuar(o)) return
    o.tidur = false
    o.rute = o.keluar ? o.rute : [...keGerbang(o), UJUNG]
    w.pergi.push(o)
  }

  u.petak.forEach((p, i) => {
    let k = (w.keluarga[i] ??= [])
    const h = p.penghuni
    if (k[0] && (!h || !sama(k[0], h))) {
      k.forEach(usir)
      k = w.keluarga[i] = []
    }
    if (!h) return
    for (const peran of anggota(u, i)) {
      if (k.some((o) => o.peran === peran)) continue
      let o = peran === 'utama' && w.calon && sama(w.calon, h) ? w.calon : null
      if (o) {
        w.calon = null
        o.rute = [...keDepan(o, i), ...masukPetak(i, ubinKosong(p.isi))]
      } else if (peran === 'anak') {
        o = baru(tengah(i, ubinKosong(p.isi)), h, peran)
      } else {
        o = baru(UJUNG, h, peran, [GERBANG, ...dariGerbang(i), ...masukPetak(i, ubinKosong(p.isi))])
      }
      o.peran = peran
      k.push(o)
    }
  })

  // calon penyewa
  const c = u.calon
  if (w.calon && (!c || !sama(w.calon, c))) {
    usir(w.calon)
    w.calon = null
  }
  let selesai = false
  if (c) {
    const tahap = c.tahap ?? 'pos'
    const kunci = `${c.nama}|${tahap}|${c.pilih ?? ''}`
    if (!w.calon) {
      w.calon = baru(UJUNG, c)
      w.tujuan = ''
    }
    const o = w.calon
    if (w.tujuan !== kunci) {
      w.tujuan = kunci
      if (tahap === 'pos') o.rute = [GERBANG, POS]
      else if (tahap === 'pilih') o.rute = keDepan(o, c.pilih ?? 0)
      else {
        // lihat semua petak kosong yang ada perabotnya; bila tidak ada, cukup satu
        const kosong = u.petak.map((p, i) => (p.penghuni ? -1 : i)).filter((i) => i >= 0)
        const berisi = kosong.filter((i) => u.petak[i].isi.some((j) => j !== null))
        const lihat = berisi.length ? berisi : kosong.slice(0, 1)
        o.rute = [GERBANG]
        lihat.forEach((i, n) => {
          const dari = n ? ([[pintu(lihat[n - 1])[0], pintu(lihat[n - 1])[1]]] as Titik[])[0] : GERBANG
          const lewat: Titik[] = n ? [[GERBANG_X, dari[1]], [GERBANG_X, pintu(i)[1]]] : [[GERBANG_X, pintu(i)[1]]]
          o.rute.push(...lewat, [pintu(i)[0], pintu(i)[1], 1.6])
        })
      }
    }
    langkah(o, gerak)
    selesai = tahap === 'lihat' && !o.rute.length
  }

  w.keluarga.forEach((k, i) => {
    const p = u.petak[i]
    if (!p) return
    for (const o of k) {
      // hari ketujuh libur kerja
      const harusPergi = !banjir && pergiKerja(o.peran, i, u.detik, u.hari % 7 === 0)
      // pasangan selalu laki-laki dan perempuan; nama 'pasangan muda' menyebut suami lebih dulu
      const utamaWanita = WANITA.includes(p.penghuni!.nama)
      o.wanita = o.peran === 'utama' ? utamaWanita : o.peran === 'pasangan' ? !utamaWanita : p.penghuni!.nama.length % 2 === 0
      // saat banjir kasur terendam, tidak ada yang tidur
      const malam = !banjir && (u.detik >= 100 || u.detik < 10)
      const kasur = p.isi.indexOf('kasur')
      if (o.tidur && (!malam || kasur < 0)) {
        o.tidur = false
        ;[o.x, o.y] = tengah(i, ubinKosong(p.isi))
      }
      if (o.tidur) continue
      if (malam && kasur >= 0 && !o.keluar && !o.rute.length && diDalam(o, i)) {
        const ke = tengah(i, kasur)
        if (Math.hypot(o.x - ke[0], o.y - ke[1]) < 0.05) {
          o.tidur = true
          continue
        }
        o.rute = [ke]
      }
      if (harusPergi && !o.keluar && !o.rute.length && diDalam(o, i)) {
        o.keluar = true
        o.rute = [...keGerbang(o), UJUNG]
      } else if (!harusPergi && o.keluar && !o.rute.length) {
        o.keluar = false
        o.rute = [GERBANG, ...dariGerbang(i), ...masukPetak(i, ubinKosong(p.isi))]
      }
      if (!o.rute.length && !o.keluar && diDalam(o, i)) {
        // mondar-mandir hanya ke ubin kosong di sebelahnya
        o.jeda -= dt
        const [bx, by] = asal(i)
        const x = Math.floor(o.x - bx)
        const y = Math.floor(o.y - by)
        if (o.jeda <= 0) {
          const pilihan = [[1, 0], [-1, 0], [0, 1], [0, -1]]
            .map(([dx, dy]) => [x + dx, y + dy])
            .filter(([a, b]) => a >= 0 && a < 5 && b >= 0 && b < 5 && p.isi[b * 5 + a] === null)
          if (pilihan.length) {
            const [a, b] = pilihan[Math.floor(acak() * pilihan.length)]
            o.rute = [tengah(i, b * 5 + a)]
          }
          o.jeda = 1.5 + acak() * 3
        }
      }
      langkah(o, gerak)
    }
  })
  w.pergi.forEach((o) => langkah(o, gerak))
  w.pergi = w.pergi.filter((o) => o.rute.length)
  return selesai
}
