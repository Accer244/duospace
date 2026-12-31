/** Pemukiman warga di sekitar galatama: trotoar, jalan raya, rumah, warung, pos ronda, warga, dan motor. Hanya tampilan. */
import * as THREE from 'three'
import { gayaDuduk, gayaJalan, pasang, type Manusia } from './manusia'

type W = (warna: string, kasar?: number, logam?: number) => THREE.MeshStandardMaterial
const kotak = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
const tabung = (a: number, b: number, h: number, n = 10) => new THREE.CylinderGeometry(a, b, h, n)
const DINDING = ['#e8c39e', '#a9cfc0', '#f1dd8f', '#c9b6dd', '#f0ece0', '#e59a86', '#9fc0e0']
const ATAP = ['#a8432a', '#7a3a28', '#3f4a5e', '#8c5a34']

/** Jarak ujung trotoar dari tengah: pemancing muncul di ujung kiri dan menghilang di ujung kanan. */
export const ujungTrotoar = (luarX: number) => luarX + 16

export function lingkungan(statis: THREE.Group, gerak: THREE.Group, w: W, nyala: THREE.Material,
  orang: (i: number) => Manusia, ukuran: { lv: number; luarX: number; depan: number; belakang: number }) {
  const { lv, luarX, depan, belakang } = ukuran
  const b = (g: THREE.Object3D, warna: string, x: number, y: number, z: number, lx: number, ly: number, lz: number) => pasang(g, kotak(lx, ly, lz), w(warna), x, y, z)
  const jendela = new THREE.MeshStandardMaterial({ color: '#8fb6c9', emissive: '#ffc766', emissiveIntensity: 0, roughness: 0.3 })

  // Trotoar dekat, jalan raya, trotoar seberang. Permukaan trotoar setinggi lantai agar kaki tidak tenggelam.
  const PANJANG = 160
  for (const [z, lebar] of [[depan + 2.7, 3.2], [depan + 11.3, 2]]) {
    b(statis, '#b9b3a8', 0, -0.025, z, PANJANG, 0.05, lebar)
    for (let x = -ujungTrotoar(luarX) - 4; x <= ujungTrotoar(luarX) + 4; x += 1.6) b(statis, '#948e83', x, 0.002, z, 0.05, 0.004, lebar)
  }
  b(statis, '#3a3d42', 0, -0.035, depan + 7.3, PANJANG, 0.03, 5.9)
  for (let x = -60; x <= 60; x += 3) b(statis, '#e8e4da', x, -0.018, depan + 7.3, 1.5, 0.006, 0.12)
  for (const z of [depan + 4.4, depan + 10.2]) for (let x = -50; x <= 50; x += 1) b(statis, x % 2 ? '#e8e4da' : '#2b2d31', x, 0, z, 1, 0.1, 0.18)
  // Zebra cross di depan gerbang.
  for (let z = depan + 4.9; z < depan + 9.9; z += 0.9) b(statis, '#e8e4da', 0, -0.016, z, 2.6, 0.008, 0.45)

  /** Rumah warga; sisi depan (+z lokal) menghadap ke arah `putar`. */
  function rumah(x: number, z: number, putar: number, i: number) {
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    g.rotation.y = putar
    statis.add(g)
    const l = 3.6 + (i % 3) * 0.3, t = 2.3 + (i % 2) * 0.4
    b(g, DINDING[i % DINDING.length], 0, t / 2, 0, l, t, 3.2)
    const atap = pasang(g, new THREE.ConeGeometry(l * 0.76, 1.3, 4), w(ATAP[i % ATAP.length]), 0, t + 0.65, 0)
    atap.rotation.y = Math.PI / 4
    atap.scale.z = 3.6 / (l * 1.07)
    b(g, '#6b3f22', -0.6, 0.85, 1.62, 0.8, 1.7, 0.06)
    for (const px of [0.55, 1.3]) {
      b(g, '#f4f1ea', px, 1.35, 1.61, 0.62, 0.72, 0.04)
      pasang(g, kotak(0.5, 0.6, 0.04), jendela, px, 1.35, 1.64)
    }
    b(g, '#8d8679', 0, 0.06, 1.95, l, 0.12, 0.7)
    // Pagar kecil, lalu selang-seling jemuran atau pot tanaman.
    for (let px = -l / 2; px <= l / 2 + 0.01; px += l / 8) if (Math.abs(px + 0.6) > 0.55) b(g, '#f4f1ea', px, 0.35, 2.45, 0.08, 0.7, 0.08)
    if (i % 2) {
      for (const px of [-l / 2 - 0.3, -l / 2 - 1.5]) b(g, '#4b4f55', px, 0.8, 1.6, 0.06, 1.6, 0.06)
      b(g, '#4b4f55', -l / 2 - 0.9, 1.55, 1.6, 1.2, 0.02, 0.02)
      for (let k = 0; k < 3; k++) b(g, ['#c62828', '#2563c9', '#f2f0e8'][k], -l / 2 - 1.3 + k * 0.4, 1.28, 1.6, 0.3, 0.5, 0.02)
    } else for (const px of [0.4, 1.5]) {
      pasang(g, tabung(0.18, 0.13, 0.3), w('#8c5a34'), px, 0.27, 2)
      pasang(g, new THREE.IcosahedronGeometry(0.28, 0), w('#3f7a2c'), px, 0.6, 2)
    }
  }
  // Seberang jalan, samping kiri-kanan, dan belakang; menjauh bila wahana level tinggi butuh tempat.
  for (let i = 0; i < 11; i++) if (i !== 3 && i !== 7) rumah((i - 5) * 5.6, depan + 14.6, Math.PI, i)
  const sisi = luarX + (lv >= 4 ? 11.5 : 6.5)
  for (let z = belakang + 1, i = 0; z <= depan - 2.5; z += 5.4, i++) { rumah(-sisi, z, Math.PI / 2, i + 2); rumah(sisi, z, -Math.PI / 2, i + 5) }
  const jauhBelakang = belakang - (lv >= 7 ? 19 : 6)
  for (let i = 0; i < 9; i++) rumah((i - 4) * 5.8, jauhBelakang, 0, i + 4)

  function tulisan(teks: string, latar: string, lebar: number, x: number, y: number, z: number) {
    const c = document.createElement('canvas')
    c.width = 512; c.height = 112
    const k = c.getContext('2d')!
    k.fillStyle = latar; k.fillRect(0, 0, 512, 112)
    k.fillStyle = '#ffffff'; k.font = '800 58px system-ui, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'
    k.fillText(teks, 256, 60, 490)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    // Menghadap ke jalan (-z).
    pasang(gerak, new THREE.PlaneGeometry(lebar, (lebar * 112) / 512), new THREE.MeshStandardMaterial({ map: t }), x, y, z).rotation.y = Math.PI
  }
  // Warung dan pos ronda di seberang jalan.
  const zs = depan + 13.6
  b(statis, '#f1dd8f', -11.2, 1.1, zs + 0.8, 3.6, 2.2, 1.6)
  b(statis, '#c62828', -11.2, 2.4, zs - 0.1, 4.2, 0.12, 2.2)
  b(statis, '#8b5128', -11.2, 0.8, zs - 0.3, 3, 0.12, 0.6)
  for (let k = 0; k < 7; k++) pasang(statis, tabung(0.13, 0.13, 0.34), w(['#2e8b3d', '#f2c230', '#c62828'][k % 3]), -12.4 + k * 0.4, 1.03, zs - 0.3)
  tulisan('WARUNG BU SITI', '#7a1f1f', 3.2, -11.2, 2.75, zs - 0.95)
  for (const x of [10, 12.4]) for (const z of [zs - 0.4, zs + 1.6]) b(statis, '#8b5128', x, 1.2, z, 0.14, 2.4, 0.14)
  b(statis, '#8b5128', 11.2, 0.6, zs + 0.6, 2.6, 0.12, 2.2)
  b(statis, '#3f4a5e', 11.2, 2.5, zs + 0.6, 3.2, 0.16, 2.7)
  pasang(statis, tabung(0.16, 0.16, 0.7), w('#8c5a34'), 10.3, 1.9, zs - 0.4).rotation.z = 0.2 // kentongan
  tulisan('POS RONDA RT 03', '#1f5c34', 2.6, 11.2, 2.9, zs - 0.75)

  // Tiang listrik dan kabel di trotoar seberang, lampu jalan di trotoar dekat.
  for (let x = -36; x <= 36; x += 12) {
    pasang(statis, tabung(0.09, 0.13, 5.4), w('#6f6a62'), x + 3, 2.7, depan + 10.8)
    b(statis, '#4b4f55', x + 3, 5.2, depan + 10.8, 0.1, 0.08, 1.1)
    for (const dz of [-0.45, 0.45]) b(statis, '#15161a', x + 9, 5.28, depan + 10.8 + dz, 12, 0.02, 0.02)
    pasang(statis, tabung(0.06, 0.09, 3.4), w('#2f3a33'), x - 3, 1.7, depan + 4)
    pasang(statis, new THREE.SphereGeometry(0.18, 10, 8), nyala, x - 3, 3.5, depan + 4)
  }

  // Warga berjalan di trotoar seberang dan motor lewat.
  const ujung = ujungTrotoar(luarX) + 6
  const putar = (v: number) => ((((v + ujung) % (ujung * 2)) + ujung * 2) % (ujung * 2)) - ujung
  const warga = Array.from({ length: 6 }, (_, i) => {
    const m = orang(125 + i) // nomor di luar koleksi pemancing, jadi tidak kembar dengan mereka
    gerak.add(m.g)
    return { m, arah: i % 2 ? 1 : -1, laju: 1.3 + (i % 3) * 0.35, mula: i * 9.7, z: depan + 10.9 + (i % 3) * 0.4 }
  })
  const motor = Array.from({ length: 3 }, (_, i) => {
    const g = new THREE.Group()
    const warna = ['#c62828', '#2563c9', '#23232b'][i]
    for (const x of [-0.6, 0.6]) pasang(g, tabung(0.3, 0.3, 0.14, 16), w('#15161a'), x, 0.3, 0).rotation.x = Math.PI / 2
    b(g, warna, 0, 0.58, 0, 1.2, 0.3, 0.32)
    b(g, '#4b4f55', 0.55, 0.95, 0, 0.08, 0.55, 0.6)
    const p = orang(131 + i)
    p.g.position.set(-0.1, 0.2, 0)
    p.g.rotation.y = Math.PI / 2
    gayaDuduk(p, 0)
    g.add(p.g)
    gerak.add(g)
    const arah = i % 2 ? -1 : 1
    g.rotation.y = arah > 0 ? 0 : Math.PI
    return { g, arah, laju: 6 + i * 1.3, mula: i * 21, z: depan + (arah > 0 ? 7 : 7.6) } // motor di tengah jalan; lajur tepi dipakai mobil promosi
  })

  return (t: number, terang: number) => {
    jendela.emissiveIntensity = (1 - terang) * 1.4
    for (const o of warga) {
      o.m.g.position.set(putar(o.mula + o.arah * o.laju * t), 0, o.z)
      o.m.g.rotation.y = (o.arah * Math.PI) / 2
      gayaJalan(o.m, t * o.laju * 4 + o.mula, true)
    }
    for (const o of motor) o.g.position.set(putar(o.mula + o.arah * o.laju * t), 0, o.z)
  }
}
