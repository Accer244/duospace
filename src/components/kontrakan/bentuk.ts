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

export function orang(c: CanvasRenderingContext2D, v: Pandang, x: number, y: number, baju: string, z = 0) {
  kotak(c, v, x - 0.15, y - 0.1, z, 0.11, 0.2, 0.25, '#3c4257')
  kotak(c, v, x + 0.04, y - 0.1, z, 0.11, 0.2, 0.25, '#3c4257')
  kotak(c, v, x - 0.19, y - 0.14, z + 0.25, 0.38, 0.28, 0.34, baju)
  kotak(c, v, x - 0.17, y - 0.17, z + 0.59, 0.34, 0.34, 0.3, '#e8b48c')
  kotak(c, v, x - 0.18, y - 0.18, z + 0.86, 0.36, 0.36, 0.1, '#33251c')
}
