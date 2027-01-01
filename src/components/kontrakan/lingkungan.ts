// Suasana kampung di sekitar kontrakan. Hanya hiasan; tidak memengaruhi aturan main.
import { air, bidang, kotak, terendam, orang, titik, type Pandang } from './bentuk'
import { asal, DALAM, GERBANG_X, LEBAR } from './denah'

type Titik = [number, number]
const petakTanah = (c: CanvasRenderingContext2D, v: Pandang, x: number, y: number, w: number, d: number, warna: string) =>
  bidang(c, [titik(v, x, y), titik(v, x + w, y), titik(v, x + w, y + d), titik(v, x, y + d)], warna)

function rumah(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number, dinding: string, atap: string) {
  const w = 2.6, d = 2.2, h = 1.3, puncak = 2.3, m = y + d / 2
  kotak(c, v, x, y, 0, w, d, h, dinding)
  kotak(c, v, x + 0.5, y + d, 0, 0.6, 0.02, 0.9, '#7a4e2b')
  kotak(c, v, x + 1.5, y + d, 0.45, 0.65, 0.02, 0.45, '#9fd3f0')
  bidang(c, [titik(v, x, y, h), titik(v, x + w, y, h), titik(v, x + w, m, puncak), titik(v, x, m, puncak)], '#8f3f2d')
  bidang(c, [titik(v, x + w, y, h), titik(v, x + w, m, puncak), titik(v, x + w, y + d, h)], dinding)
  bidang(c, [titik(v, x - 0.15, y + d + 0.25, h - 0.1), titik(v, x + w + 0.15, y + d + 0.25, h - 0.1), titik(v, x + w + 0.15, m, puncak), titik(v, x - 0.15, m, puncak)], atap)
}

function pohon(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number) {
  kotak(c, v, x, y, 0, 0.3, 0.3, 0.8, '#7a5233')
  kotak(c, v, x - 0.5, y - 0.5, 0.8, 1.3, 1.3, 0.8, '#3f9a55')
  kotak(c, v, x - 0.25, y - 0.25, 1.6, 0.8, 0.8, 0.55, '#57b96b')
}

function kelapa(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number) {
  kotak(c, v, x, y, 0, 0.22, 0.22, 2.4, '#8a6a45')
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as Titik[])
    bidang(c, [titik(v, x + 0.1, y + 0.1, 2.6), titik(v, x + dx * 0.7 + dy * 0.25, y + dy * 0.7 + dx * 0.25, 2.5), titik(v, x + dx * 1.3, y + dy * 1.3, 1.9), titik(v, x + dx * 0.7 - dy * 0.25, y + dy * 0.7 - dx * 0.25, 2.5)], '#3d9150')
}

function tiang(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number) {
  kotak(c, v, x, y, 0, 0.14, 0.14, 2.8, '#6d6a70')
  kotak(c, v, x - 0.3, y, 2.6, 0.75, 0.14, 0.08, '#55525a')
}

function warung(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number) {
  kotak(c, v, x, y, 0, 2.2, 1.4, 0.75, '#c89561')
  for (let i = 0; i < 4; i++) kotak(c, v, x + 0.15 + i * 0.5, y + 1.05, 0.75, 0.25, 0.25, 0.3, ['#f28c8c', '#ffd966', '#8fd19e', '#6fc3f0'][i])
  for (const px of [0, 2.08]) kotak(c, v, x + px, y + 1.28, 0.75, 0.12, 0.12, 0.85, '#7a4e2b')
  for (let i = 0; i < 6; i++) kotak(c, v, x - 0.2 + i * 0.44, y - 0.1, 1.6, 0.44, 1.8, 0.1, i % 2 ? '#f4f1ea' : '#d9534f')
}

function posRonda(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number) {
  kotak(c, v, x, y, 0, 1.8, 1.5, 0.35, '#9a6b42')
  for (const [px, py] of [[0, 0], [1.65, 0], [0, 1.35], [1.65, 1.35]] as Titik[]) kotak(c, v, x + px, y + py, 0.35, 0.15, 0.15, 1.1, '#7a4e2b')
  kotak(c, v, x - 0.2, y - 0.2, 1.45, 2.2, 1.9, 0.18, '#4f8f5b')
  kotak(c, v, x + 0.75, y + 1.4, 1.05, 0.2, 0.2, 0.4, '#c58a4a') // kentongan
}

function motor(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number) {
  kotak(c, v, x, y, 0, 0.25, 0.18, 0.3, '#23252c')
  kotak(c, v, x + 0.75, y, 0, 0.25, 0.18, 0.3, '#23252c')
  kotak(c, v, x + 0.1, y - 0.03, 0.18, 0.8, 0.24, 0.25, '#d9463f')
  orang(c, v, x + 0.45, y + 0.09, '#2f6fd0', 0.22)
}

const ayam = (c: CanvasRenderingContext2D, v: Pandang, x: number, y: number) => {
  kotak(c, v, x, y, 0.08, 0.32, 0.2, 0.2, '#f4f1ea')
  kotak(c, v, x + 0.24, y + 0.03, 0.24, 0.14, 0.14, 0.16, '#f4f1ea')
  kotak(c, v, x + 0.28, y + 0.06, 0.4, 0.06, 0.08, 0.06, '#d9463f')
}

// Digambar sebelum petak: tanah, jalan raya, lorong, dan semua yang ada di belakang kontrakan.
export function belakang(c: CanvasRenderingContext2D, v: Pandang, lebar: number, tinggi: number) {
  c.fillStyle = '#a9cf85'
  c.fillRect(0, 0, lebar, tinggi)
  for (let i = -3; i < 12; i++) {
    petakTanah(c, v, -11, i * 3, 4.6, 2.8, i % 2 ? '#93c46c' : '#c3d97f')
    petakTanah(c, v, i * 3, -11, 2.8, 4.6, i % 2 ? '#c3d97f' : '#93c46c')
  }
  petakTanah(c, v, -0.8, -0.8, LEBAR + 0.8, DALAM + 0.8, '#d8c39a')
  // lorong berpaving di antara petak, tersambung ke gerbang
  for (let n = 0; n < 4; n++) petakTanah(c, v, 0, n * 7 + 5.25, LEBAR - 0.5, 1.4, '#bdb6ad')
  petakTanah(c, v, GERBANG_X - 0.7, 0, 1.4, DALAM + 1, '#b0a89e')
  for (let i = 0; i < 12; i++) {
    const [x, y] = asal(i)
    petakTanah(c, v, x + 2, y + 5, 1, 0.5, '#bdb6ad') // teras depan pintu
  }
  petakTanah(c, v, -30, DALAM + 0.5, 90, 2.6, '#6f7078') // jalan raya
  petakTanah(c, v, LEBAR + 0.5, -30, 2.2, 90, '#6f7078')
  for (let i = -8; i < 34; i += 1.6) petakTanah(c, v, i, DALAM + 1.7, 0.8, 0.16, '#f4f1ea')
  const warna: [string, string][] = [['#f4e3c1', '#c4593f'], ['#cfe6d8', '#a4492f'], ['#f6d0c4', '#5b7fa8'], ['#e4dcf2', '#c4593f']]
  for (let i = 0; i < 8; i++) rumah(c, v, -4.6, 0.4 + i * 3.6, ...warna[i % 4])
  for (let i = 0; i < 6; i++) rumah(c, v, 0.6 + i * 3.6, -4.4, ...warna[(i + 2) % 4])
  for (const [x, y] of [[-6.8, 4], [-6.5, 14], [-6.8, 24], [4, -6.6], [15, -6.4]] as Titik[]) kelapa(c, v, x, y)
  for (const [x, y] of [[-1.5, 4], [-1.5, 11], [-1.5, 22], [3.5, -1.5], [14, -1.5]] as Titik[]) pohon(c, v, x, y)
}

// Digambar sesudah petak: benda di depan dan yang bergerak. t = detik.
export function depan(c: CanvasRenderingContext2D, v: Pandang, t: number, acara: string | null, milik: boolean, h: number) {
  const warnaKanan: [string, string][] = [['#f6d0c4', '#5b7fa8'], ['#cfe6d8', '#c4593f']]
  const ulang = (awal: number, laju: number) => ((((awal + t * laju + 8) % 44) + 44) % 44) - 8
  // banjir: air menggenangi jalan raya dan seberangnya sebelum bangunan depan digambar
  if (h > 0) air(c, v, -30, DALAM + 0.1, 90, 8, h)
  // gapura di gerbang masuk
  for (const dx of [-1, 0.85]) kotak(c, v, GERBANG_X + dx, DALAM - 0.1, 0, 0.2, 0.2, 1.8, '#a4492f')
  kotak(c, v, GERBANG_X - 1, DALAM - 0.1, 1.8, 2.05, 0.2, 0.3, '#c4593f')
  const pelan = h > 0 ? 0.4 : 1
  const pejalan = (x: number, y: number, baju: string, ax: number) =>
    terendam(c, v, x, y, h, t, () => orang(c, v, x, y, baju, 0, ax, 0, t * 5 * pelan, true))
  pejalan(ulang(2, 0.9 * pelan), DALAM + 0.35, '#8b76c9', 1)
  pejalan(ulang(19, -0.7 * pelan), DALAM + 0.55, '#e07a5f', -1)
  // saat banjir motor tidak bisa lewat dan ayam mengungsi
  if (h <= 0) {
    motor(c, v, ulang(12, -3.2), DALAM + 0.9)
    motor(c, v, ulang(0, 4), DALAM + 2.3)
    ayam(c, v, -0.2 + Math.sin(t / 2) * 0.4, DALAM - 1)
    ayam(c, v, 0.8, DALAM - 1.4 + Math.cos(t / 3) * 0.3)
  }
  for (const x of [-4, 3, 13, 20]) tiang(c, v, x, DALAM + 3.4)
  warung(c, v, 13, DALAM + 4)
  terendam(c, v, 15.6, DALAM + 5.6, h, t, () => orang(c, v, 15.6, DALAM + 5.6, '#2fa561'))
  posRonda(c, v, 8, DALAM + 4)
  if (milik) {
    warung(c, v, 4.4, DALAM + 4)
    const [wx, wy] = titik(v, 5.5, DALAM + 4.6, 2.6)
    c.font = `${Math.max(14, v.skala * 1.2)}px sans-serif`
    c.textAlign = 'center'
    c.fillText('🏪', wx, wy)
  }
  // batas air di dinding bangunan seberang jalan
  if (h > 0) for (const [x, w] of [[1, 2.6], [8, 1.8], [13, 2.2], [18, 2.6]]) air(c, v, x, DALAM + 4, w, 2.3, h)
  if (acara === 'lomba')
    for (let i = -4; i < 24; i += 0.9) bidang(c, [titik(v, i, DALAM + 0.4, 2.6), titik(v, i + 0.6, DALAM + 0.4, 2.6), titik(v, i + 0.3, DALAM + 0.4, 2)], Math.round(i / 0.9) % 2 ? '#ffffff' : '#d9302c')
  if (acara === 'arisan') {
    for (const px of [10.6, 12.4]) kotak(c, v, px, DALAM + 5.8, 0, 0.12, 0.12, 1.3, '#8a8f9c')
    kotak(c, v, 10.4, DALAM + 5, 1.3, 2.4, 1.8, 0.12, '#3b82c4')
    terendam(c, v, 11.1, DALAM + 6, h, t, () => orang(c, v, 11.1, DALAM + 6, '#c65d9b', 0, 0, -1, 0, false, true))
    terendam(c, v, 12, DALAM + 5.6, h, t, () => orang(c, v, 12, DALAM + 5.6, '#2fa561', 0, -1, 0))
  }
  terendam(c, v, 7.4, DALAM + 5.2, h, t, () => orang(c, v, 7.4, DALAM + 5.2, '#23365c')) // satpam jaga
  rumah(c, v, 1, DALAM + 4.2, '#f4e3c1', '#a4492f')
  rumah(c, v, 18, DALAM + 4.2, '#cfe6d8', '#5b7fa8')
  for (let i = 0; i < 6; i++) rumah(c, v, LEBAR + 3.6, 1 + i * 4.6, ...warnaKanan[i % 2])
  for (const [x, y] of [[-2.5, DALAM + 4.4], [23, 16]] as Titik[]) pohon(c, v, x, y)
}
