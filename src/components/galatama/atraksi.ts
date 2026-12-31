/** Wahana tiap level (lv 4-15) di luar pagar. Mengembalikan fungsi animasi. */
import * as THREE from 'three'
import { pasang } from './manusia'

type W = (warna: string, kasar?: number, logam?: number) => THREE.MeshStandardMaterial
const kotak = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
const tabung = (a: number, b: number, h: number, n = 14) => new THREE.CylinderGeometry(a, b, h, n)

export function atraksi(lv: number, statis: THREE.Group, gerak: THREE.Group, w: W, luarX: number, belakang: number) {
  const anim: ((t: number) => void)[] = []
  const X = luarX + 4
  const di = (x: number, z: number) => {
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    statis.add(g)
    pasang(g, kotak(7, 0.06, 6), w('#a79f93', 0.95), 0, 0, 0)
    return g
  }
  const b = (g: THREE.Object3D, warna: string, x: number, y: number, z: number, lx: number, ly: number, lz: number) => pasang(g, kotak(lx, ly, lz), w(warna), x, y, z)
  const s = (g: THREE.Object3D, warna: string, x: number, y: number, z: number, r: number) => pasang(g, new THREE.SphereGeometry(r, 14, 10), w(warna), x, y, z)
  const c = (g: THREE.Object3D, warna: string, x: number, y: number, z: number, a: number, bwh: number, h: number) => pasang(g, tabung(a, bwh, h), w(warna), x, y, z)

  if (lv >= 4) { // Warung kopi
    const g = di(-X, 5)
    b(g, '#8b5128', -2.2, 0.8, 0, 1, 1.6, 4)
    b(g, '#c0392b', -2.2, 2.5, 0, 1.8, 0.2, 4.6)
    for (const z of [-1.6, 1.6]) {
      c(g, '#8b5128', 0.8, 0.75, z, 0.7, 0.7, 0.08)
      c(g, '#4b4f55', 0.8, 1.3, z, 0.05, 0.05, 2.4)
      pasang(g, new THREE.ConeGeometry(1.4, 0.6, 8), w(z < 0 ? '#e67e22' : '#1f8a70'), 0.8, 2.7, z)
      for (const x of [-0.2, 1.8]) c(g, '#1f55c4', x, 0.25, z, 0.22, 0.2, 0.5)
    }
  }
  if (lv >= 5) { // Parkiran
    const g = di(X, 9)
    for (const [z, warna] of [[-1.8, '#b0413e'], [0, '#3b4252'], [1.8, '#e8e4da']] as const) {
      b(g, warna, 0, 0.55, z, 2.8, 0.55, 1.3)
      b(g, '#1c2533', -0.2, 1.05, z, 1.5, 0.5, 1.2)
      for (const a of [-0.9, 0.9]) for (const d of [-0.65, 0.65]) c(g, '#15161a', a, 0.28, z + d, 0.28, 0.28, 0.18).rotation.x = Math.PI / 2
    }
  }
  if (lv >= 6) { // Taman air mancur
    const g = di(-X, -3)
    for (const [r, y] of [[2.6, 0.25], [1.3, 0.9], [0.6, 1.6]]) {
      c(g, '#c4bfb4', 0, y, 0, r, r * 0.9, 0.4)
      c(g, '#3fb6d8', 0, y + 0.22, 0, r - 0.18, r - 0.18, 0.05)
    }
    const air = new THREE.MeshStandardMaterial({ color: '#eefaff', transparent: true, opacity: 0.75 })
    const jet = pasang(gerak, new THREE.ConeGeometry(0.3, 2, 10), air, -X, 2.8, -3)
    anim.push((t) => jet.scale.set(1, 0.8 + Math.sin(t * 5) * 0.2, 1))
  }
  if (lv >= 7) { // Panggung dangdut
    const g = di(-15, belakang - 4)
    b(g, '#6b3f22', 0, 0.4, 0, 6, 0.8, 3.4)
    b(g, '#7b2d8b', 0, 2.6, -1.6, 6, 3.6, 0.2)
    for (const x of [-2.4, 2.4]) { b(g, '#15161a', x, 1.6, 0.6, 0.9, 1.6, 0.8); s(g, '#ffd34d', x, 4.6, -1.5, 0.28) }
    const biduan = new THREE.Group()
    biduan.position.set(-15, 0.8, belakang - 4)
    gerak.add(biduan)
    c(biduan, '#e0336a', 0, 0.6, 0, 0.18, 0.5, 1.2)
    s(biduan, '#c98a62', 0, 1.5, 0, 0.28)
    s(biduan, '#241a14', 0, 1.62, -0.08, 0.3)
    anim.push((t) => { biduan.position.x = -15 + Math.sin(t * 1.6) * 1.2; biduan.rotation.z = Math.sin(t * 6) * 0.1 })
  }
  if (lv >= 8) { // Taman bermain anak
    const g = di(X, 1)
    for (const x of [-2.4, -0.4]) c(g, '#e67e22', x, 1.2, 0, 0.08, 0.08, 2.4)
    b(g, '#e67e22', -1.4, 2.4, 0, 2.1, 0.12, 0.12)
    b(g, '#2b6cb0', -1.4, 0.7, 0, 0.7, 0.08, 0.35)
    for (const x of [-1.7, -1.1]) c(g, '#4b4f55', x, 1.55, 0, 0.02, 0.02, 1.7)
    b(g, '#2f8a5a', 1.6, 1, -0.9, 0.9, 2, 0.9)
    b(g, '#f1c40f', 1.6, 1.05, 0.7, 0.7, 0.1, 2.8).rotation.x = 0.66
  }
  if (lv >= 9) { // Podium juara
    const g = di(X, -6)
    for (const [x, h, warna] of [[0, 1.4, '#e8b32c'], [-1.3, 1, '#c7ccd1'], [1.3, 0.7, '#b87333']] as const) {
      b(g, warna, x, h / 2, 0, 1.2, h, 1.2)
      c(g, '#e8b32c', x, h + 0.55, 0, 0.35, 0.12, 0.6)
      c(g, '#e8b32c', x, h + 0.15, 0, 0.22, 0.28, 0.2)
    }
  }
  if (lv >= 10) { // Patung lele emas
    const g = di(-X, belakang + 1.5)
    const emas = w('#e8b32c', 0.25, 0.85)
    c(g, '#c4bfb4', 0, 0.6, 0, 1.2, 1.5, 1.2)
    const ikan = new THREE.Group()
    ikan.position.y = 3.2
    ikan.rotation.z = 0.5
    g.add(ikan)
    pasang(ikan, new THREE.SphereGeometry(1, 20, 14), emas).scale.set(2.1, 0.8, 0.7)
    pasang(ikan, new THREE.ConeGeometry(0.8, 1.3, 4), emas, -2.4, 0, 0).rotation.z = -Math.PI / 2
    for (const z of [-0.5, 0.5]) pasang(ikan, tabung(0.02, 0.05, 1.4, 5), emas, 2.2, -0.2, z).rotation.z = -1.1
  }
  if (lv >= 11) { // Tribun penonton
    const g = di(16, belakang - 4)
    for (let i = 0; i < 3; i++) {
      b(g, '#8d8679', 0, 0.3 + i * 0.3, 1 - i, 6.4, 0.6 + i * 0.6, 1)
      for (let j = 0; j < 7; j++) {
        c(g, ['#3d6fb0', '#c9a227', '#b0413e', '#2f8a5a'][(i + j) % 4], -2.7 + j * 0.9, 0.95 + i * 0.6, 1 - i, 0.18, 0.25, 0.6)
        s(g, '#c98a62', -2.7 + j * 0.9, 1.45 + i * 0.6, 1 - i, 0.2)
      }
    }
  }
  if (lv >= 12) { // Bianglala
    const z = belakang - 10, y = 6.5, R = 5
    for (const sx of [-1, 1]) b(statis, '#4b4f55', sx * 1.9, y / 2, z, 0.3, y + 0.8, 0.3).rotation.z = sx * 0.25
    const roda = new THREE.Group()
    roda.position.set(0, y, z)
    gerak.add(roda)
    pasang(roda, new THREE.TorusGeometry(R, 0.14, 8, 48), w('#e8e4da'))
    const kabin: THREE.Object3D[] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      b(roda, '#e8e4da', Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0, R, 0.07, 0.07).rotation.z = a
      const k = new THREE.Group()
      k.position.set(Math.cos(a) * R, Math.sin(a) * R, 0)
      roda.add(k)
      b(k, ['#c0392b', '#1f55c4', '#f1c40f', '#2f8a5a', '#7b2d8b'][i % 5], 0, -0.5, 0, 1, 0.9, 1)
      kabin.push(k)
    }
    anim.push((t) => { roda.rotation.z = t * 0.25; kabin.forEach((k) => (k.rotation.z = -t * 0.25)) })
  }
  if (lv >= 13) { // Helipad dan helikopter
    const g = di(X + 2, belakang - 3)
    c(g, '#3b4252', 0, 0.1, 0, 3, 3, 0.1)
    s(g, '#c0392b', 0, 1.1, 0, 0.9).scale.set(1.5, 1, 1)
    b(g, '#c0392b', -2, 1.2, 0, 2.2, 0.28, 0.28)
    b(g, '#e8e4da', -3, 1.6, 0, 0.3, 0.9, 0.1)
    for (const z of [-0.7, 0.7]) b(g, '#15161a', 0, 0.3, z, 2.2, 0.1, 0.1)
    const baling = new THREE.Group()
    baling.position.set(X + 2, 2.15, belakang - 3)
    gerak.add(baling)
    b(baling, '#15161a', 0, 0, 0, 4.6, 0.05, 0.22)
    b(baling, '#15161a', 0, 0, 0, 0.22, 0.05, 4.6)
    anim.push((t) => (baling.rotation.y = t * 4))
  }
  if (lv >= 14) { // Balon udara
    const balon = new THREE.Group()
    gerak.add(balon)
    s(balon, '#e0566a', 0, 0, 0, 2.2).scale.y = 1.2
    pasang(balon, new THREE.TorusGeometry(2.2, 0.22, 8, 32), w('#f1c40f')).rotation.x = Math.PI / 2
    b(balon, '#8b5128', 0, -3.6, 0, 1, 0.8, 1)
    for (const x of [-0.45, 0.45]) c(balon, '#4b4f55', x, -2.8, 0, 0.02, 0.02, 1.2)
    anim.push((t) => balon.position.set(-X + Math.sin(t * 0.2) * 3, 11 + Math.sin(t * 0.7) * 0.5, belakang - 2))
  }
  if (lv >= 15) { // Kembang api
    ;['#ffd34d', '#ff5d7a', '#62d6ff'].forEach((warna, i) => {
      const n = 90, arah = new Float32Array(n * 3)
      for (let j = 0; j < n; j++) {
        const y = 1 - (2 * (j + 0.5)) / n, r = Math.sqrt(1 - y * y), a = j * 2.4
        arah.set([Math.cos(a) * r, y, Math.sin(a) * r], j * 3)
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(arah, 3))
      const mat = new THREE.PointsMaterial({ color: warna, size: 0.65, transparent: true, fog: false })
      const p = new THREE.Points(geo, mat)
      p.position.set((i - 1) * 9, 13 + (i % 2) * 2, belakang - 3)
      gerak.add(p)
      anim.push((t) => { const f = (t * 0.45 + i / 3) % 1; p.scale.setScalar(0.3 + f * 4); mat.opacity = 1 - f })
    })
  }
  return (t: number) => anim.forEach((f) => f(t))
}
