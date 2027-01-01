// Bentuk dasar isometrik, dipakai kontrakan dan lingkungannya.
export type Pandang = { skala: number; ox: number; oy: number }

// x,y dalam ubin, z ke atas; satu ubin selebar 2 satuan dan setinggi 1 satuan sebelum diskala.
export const titik = (v: Pandang, x: number, y: number, z = 0): [number, number] => [v.ox + (x - y) * v.skala, v.oy + ((x + y) / 2 - z) * v.skala]

export function bidang(c: CanvasRenderingContext2D, p: [number, number][], warna: string) {
  c.beginPath()
  p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fillStyle = warna
  c.fill()
  // garis tipis agar tiap bagian tegas
  c.strokeStyle = 'rgba(40,30,30,0.22)'
  c.lineWidth = 0.7
  c.stroke()
}

const gelap = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((k) => Math.round(k * f)).join(',')})`
}

export function kotak(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number, z: number, w: number, d: number, h: number, warna: string) {
  bidang(c, [titik(v, x, y + d, z), titik(v, x + w, y + d, z), titik(v, x + w, y + d, z + h), titik(v, x, y + d, z + h)], gelap(warna, 0.82))
  bidang(c, [titik(v, x + w, y, z), titik(v, x + w, y + d, z), titik(v, x + w, y + d, z + h), titik(v, x + w, y, z + h)], gelap(warna, 0.66))
  bidang(c, [titik(v, x, y, z + h), titik(v, x + w, y, z + h), titik(v, x + w, y + d, z + h), titik(v, x, y + d, z + h)], warna)
}

// arah (ax, ay) = hadap jalan; fase menggerakkan kaki dan tangan.
export function orang(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number, baju: string, z = 0, ax = 0, ay = 1, fase = 0, jalan = false, wanita = false, hamil = false) {
  const ayun = jalan ? Math.sin(fase) : 0
  const naik = jalan ? Math.abs(Math.cos(fase)) * 0.04 : 0
  bidang(c, [titik(v, x - 0.25, y), titik(v, x, y - 0.25), titik(v, x + 0.25, y), titik(v, x, y + 0.25)], 'rgba(0,0,0,0.18)')
  const garis = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, warna: string, tebal: number) => {
    c.beginPath()
    c.moveTo(...titik(v, x1, y1, z1))
    c.lineTo(...titik(v, x2, y2, z2))
    c.strokeStyle = warna
    c.lineWidth = tebal * v.skala
    c.lineCap = 'round'
    c.stroke()
  }
  const sx = -ay, sy = ax // arah samping badan
  for (const sisi of [-1, 1]) {
    const maju = ayun * sisi * 0.22
    const angkat = jalan ? Math.max(0, ayun * sisi) * 0.08 : 0
    garis(x + sx * sisi * 0.08, y + sy * sisi * 0.08, z + 0.34 + naik, x + sx * sisi * 0.09 + ax * maju, y + sy * sisi * 0.09 + ay * maju, z + 0.03 + angkat, '#3c4257', 0.2)
  }
  const tangan = (sisi: number) => {
    const maju = -ayun * sisi * 0.18
    garis(x + sx * sisi * 0.19, y + sy * sisi * 0.19, z + 0.66 + naik, x + sx * sisi * 0.23 + ax * maju, y + sy * sisi * 0.23 + ay * maju, z + 0.36 + naik, '#e8b48c', 0.13)
  }
  // tangan di sisi jauh digambar sebelum badan
  const jauh = sx + sy > 0 ? -1 : 1
  tangan(jauh)
  garis(x, y, z + 0.4 + naik, x, y, z + 0.65 + naik, baju, wanita ? 0.36 : 0.42)
  if (wanita) bidang(c, [titik(v, x - sx * 0.12, y - sy * 0.12, z + 0.5 + naik), titik(v, x + sx * 0.12, y + sy * 0.12, z + 0.5 + naik), titik(v, x + sx * 0.25, y + sy * 0.25, z + 0.24), titik(v, x - sx * 0.25, y - sy * 0.25, z + 0.24)], baju)
  if (hamil) garis(x + ax * 0.08, y + ay * 0.08, z + 0.48 + naik, x + ax * 0.15, y + ay * 0.15, z + 0.48 + naik, baju, 0.36)
  tangan(-jauh)
  const bulat = (dx: number, dy: number, dz: number, r: number, warna: string) => {
    const [px, py] = titik(v, x + dx, y + dy, z + dz)
    c.beginPath()
    c.arc(px, py, r * v.skala, 0, Math.PI * 2)
    c.fillStyle = warna
    c.fill()
  }
  // perempuan berambut panjang
  if (wanita) garis(x - ax * 0.1, y - ay * 0.1, z + 0.92 + naik, x - ax * 0.12, y - ay * 0.12, z + 0.6 + naik, '#241a14', 0.34)
  bulat(0, 0, 0.94 + naik, wanita ? 0.25 : 0.23, wanita ? '#241a14' : '#33251c')
  // wajah hanya terlihat bila menghadap ke depan layar
  if (ax + ay >= -0.1) bulat(ax * 0.07, ay * 0.07, 0.9 + naik, 0.19, '#e8b48c')
}

export const WARNA_AIR = 'rgba(112,126,104,0.62)' // air banjir keruh

// Genangan di atas bidang tanah x..x+w, y..y+d: permukaan dan dua sisi depannya.
export function air(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number, w: number, d: number, h: number) {
  bidang(c, [titik(v, x, y, h), titik(v, x + w, y, h), titik(v, x + w, y + d, h), titik(v, x, y + d, h)], WARNA_AIR)
  bidang(c, [titik(v, x, y + d), titik(v, x + w, y + d), titik(v, x + w, y + d, h), titik(v, x, y + d, h)], WARNA_AIR)
  bidang(c, [titik(v, x + w, y), titik(v, x + w, y + d), titik(v, x + w, y + d, h), titik(v, x + w, y, h)], WARNA_AIR)
}

// Gambar sesuatu yang berdiri di (x, y) dan sembunyikan bagian yang di bawah permukaan air, lalu beri riak.
export function terendam(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number, h: number, t: number, lukis: () => void) {
  if (h <= 0) return lukis()
  const [px, py] = titik(v, x, y, h)
  c.save()
  c.beginPath()
  c.rect(px - v.skala * 2, py - v.skala * 4, v.skala * 4, v.skala * 4)
  c.clip()
  lukis()
  c.restore()
  const r = v.skala * (0.4 + ((t * 0.8) % 1) * 0.25)
  c.beginPath()
  c.ellipse(px, py, r, r / 2, 0, 0, Math.PI * 2)
  c.strokeStyle = 'rgba(235,245,240,0.8)'
  c.lineWidth = Math.max(1, v.skala * 0.06)
  c.stroke()
}
