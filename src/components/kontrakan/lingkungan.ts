// Suasana kampung di sekitar kontrakan. Hanya hiasan; tidak memengaruhi aturan main.
import { bidang, kotak, orang, titik, type Pandang } from './bentuk'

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

// Digambar sebelum petak: tanah, jalan, dan semua yang ada di belakang kontrakan.
export function belakang(c: CanvasRenderingContext2D, v: Pandang, lebar: number, tinggi: number) {
  c.fillStyle = '#a9cf85'
  c.fillRect(0, 0, lebar, tinggi)
  // petak sawah di kejauhan
  for (let i = -3; i < 7; i++) {
    petakTanah(c, v, -10, i * 3, 4.6, 2.8, i % 2 ? '#93c46c' : '#c3d97f')
    petakTanah(c, v, i * 3, -10, 2.8, 4.6, i % 2 ? '#c3d97f' : '#93c46c')
  }
  petakTanah(c, v, -0.5, -0.5, 15, 15, '#d8c39a') // halaman tanah
  petakTanah(c, v, -30, 14.9, 70, 2.6, '#6f7078') // jalan depan
  petakTanah(c, v, 14.9, -30, 2.2, 70, '#6f7078') // jalan samping
  for (let i = -8; i < 24; i += 1.6) petakTanah(c, v, i, 16.1, 0.8, 0.16, '#f4f1ea')
  const warna: [string, string][] = [['#f4e3c1', '#c4593f'], ['#cfe6d8', '#a4492f'], ['#f6d0c4', '#5b7fa8'], ['#e4dcf2', '#c4593f']]
  for (let i = 0; i < 4; i++) {
    rumah(c, v, -4.4, 0.4 + i * 3.6, ...warna[i])
    rumah(c, v, 0.6 + i * 3.6, -4.2, ...warna[(i + 2) % 4])
  }
  pohon(c, v, -3.6, -3.4)
  for (const [x, y] of [[-6.5, 3.8], [-6.2, 11], [3.8, -6.4], [11, -6.2]] as Titik[]) kelapa(c, v, x, y)
  for (const [x, y] of [[-1.3, 3.5], [-1.3, 10.7], [3.5, -1.3], [10.7, -1.3]] as Titik[]) pohon(c, v, x, y)
}

// Digambar sesudah petak: benda di depan dan yang bergerak. t = detik.
export function depan(c: CanvasRenderingContext2D, v: Pandang, t: number) {
  const ulang = (awal: number, laju: number) => ((((awal + t * laju + 8) % 32) + 32) % 32) - 8
  orang(c, v, ulang(2, 0.9), 14.6, '#8b76c9', 0, 1, 0, t * 5, true)
  orang(c, v, ulang(19, -0.7), 14.75, '#e07a5f', 0, -1, 0, t * 4, true)
  orang(c, v, 15.2, ulang(7, 0.6), '#3d9b8f', 0, 0, 1, t * 4, true)
  motor(c, v, ulang(12, -3.2), 15.4)
  motor(c, v, ulang(0, 4), 16.7)
  ayam(c, v, -0.2 + Math.sin(t / 2) * 0.4, 14.2)
  ayam(c, v, 0.8, 13.9 + Math.cos(t / 3) * 0.3)
  for (const x of [-4, 3, 10, 17]) tiang(c, v, x, 17.8)
  warung(c, v, 12, 18.6)
  orang(c, v, 14.6, 20.2, '#2fa561')
  posRonda(c, v, 8, 18.4)
  rumah(c, v, 1, 18.6, '#f4e3c1', '#a4492f')
  rumah(c, v, 18.4, 2, '#cfe6d8', '#c4593f')
  rumah(c, v, 18.4, 8.5, '#f6d0c4', '#5b7fa8')
  for (const [x, y] of [[-2.5, 18.8], [5.5, 19.2], [17.8, 13], [18, -1]] as Titik[]) pohon(c, v, x, y)
}
