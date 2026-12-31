import * as THREE from 'three'

export const bahan = (color: string, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })

export function pasang(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | string, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? bahan(mat) : mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}

export type Manusia = { g: THREE.Group; badan: THREE.Group; paha: THREE.Group[]; betis: THREE.Group[]; lengan: THREE.Group[] }

// Bentuk dibuat sekali lalu dipakai bersama semua orang.
const simpanan = new Map<string, THREE.BufferGeometry>()
function sekali(kunci: string, buat: () => THREE.BufferGeometry) {
  let geo = simpanan.get(kunci)
  if (!geo) simpanan.set(kunci, (geo = buat()))
  return geo
}

/** Bentuk putar dari profil [jari-jari, tinggi] (bawah ke atas) yang dihaluskan. */
const lekuk = (kunci: string, profil: [number, number][], sisi = 20) => sekali(kunci, () =>
  new THREE.LatheGeometry(new THREE.SplineCurve(profil.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(profil.length * 3).map((v) => v.set(Math.max(0, v.x), v.y)), sisi))
const bola = (r: number) => sekali(`bola${r}`, () => new THREE.SphereGeometry(r, 12, 10))
const pil = (r: number, p: number) => sekali(`pil${r}:${p}`, () => new THREE.CapsuleGeometry(r, p, 4, 10))

/** Orang dengan sendi pinggul, lutut, dan bahu supaya bisa berjalan dan duduk. Menghadap +z. */
export function manusia(baju: string, celana: string, topi: 'caping' | 'kupluk' | 'rambut' | 'sanggul' | 'peci' | 'hijab', warnaKulit = '#c98e66'): Manusia {
  const g = new THREE.Group()
  const badan = new THREE.Group()
  g.add(badan)
  const kulit = bahan(warnaKulit, 0.6), kain = bahan(baju, 0.85), jins = bahan(celana, 0.9), sepatu = bahan('#2a2320', 0.45)
  const rambut = bahan('#1f1712', 0.7), putih = bahan('#f4efe8', 0.4), mata = bahan('#1d1712', 0.3), bibir = bahan('#9c4f45', 0.55)
  /** Bagian kecil tidak perlu membuat bayangan. */
  const kecil = (induk: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    const o = pasang(induk, geo, m, x, y, z)
    o.scale.set(sx, sy, sz)
    o.castShadow = false
    return o
  }

  // Badan: pinggul, pinggang ramping, dada, lalu bahu yang landai.
  pasang(badan, lekuk('pinggul', [[0, 0.8], [0.14, 0.83], [0.2, 0.92], [0.185, 1.02], [0.17, 1.05]]), jins).scale.z = 0.72
  pasang(badan, lekuk('torso', [[0.18, 1], [0.175, 1.1], [0.21, 1.25], [0.245, 1.38], [0.25, 1.46], [0.2, 1.54], [0.1, 1.59], [0, 1.6]], 24), kain).scale.z = 0.68
  kecil(badan, sekali('sabuk', () => new THREE.TorusGeometry(0.178, 0.022, 8, 28)), sepatu, 0, 1.03, 0, 1, 0.72, 1).rotation.x = Math.PI / 2
  kecil(badan, sekali('kerah', () => new THREE.TorusGeometry(0.085, 0.022, 8, 24)), kain, 0, 1.58, 0).rotation.x = Math.PI / 2
  pasang(badan, lekuk('leher', [[0.082, 1.52], [0.064, 1.6], [0.07, 1.68]], 16), kulit)

  // Kepala berdagu, dengan mata, alis, hidung, mulut, dan telinga.
  pasang(badan, lekuk('kepala', [[0, -0.19], [0.065, -0.18], [0.12, -0.13], [0.155, -0.05], [0.168, 0.04], [0.158, 0.12], [0.11, 0.185], [0, 0.21]], 28), kulit, 0, 1.83, 0)
  for (const s of [-1, 1]) {
    kecil(badan, bola(0.027), putih, s * 0.062, 1.845, 0.15, 1, 0.68, 0.45)
    kecil(badan, bola(0.014), mata, s * 0.062, 1.845, 0.163, 1, 1, 0.5)
    kecil(badan, pil(0.008, 0.038), rambut, s * 0.064, 1.882, 0.156).rotation.z = Math.PI / 2 + s * 0.12
    if (topi !== 'hijab') kecil(badan, bola(0.036), kulit, s * 0.165, 1.825, 0, 0.45, 1.1, 0.75)
  }
  kecil(badan, pil(0.018, 0.04), kulit, 0, 1.815, 0.168).rotation.x = -0.28
  kecil(badan, pil(0.01, 0.045), bibir, 0, 1.745, 0.142).rotation.z = Math.PI / 2

  if (topi === 'hijab') {
    const jilbab = bahan('#e0558f', 0.85)
    jilbab.side = THREE.DoubleSide
    const celah = 0.9 // bukaan wajah, menghadap +z
    pasang(badan, sekali('hijab', () => new THREE.SphereGeometry(0.205, 32, 20, Math.PI / 2 + celah, Math.PI * 2 - celah * 2)), jilbab, 0, 1.84, -0.01).scale.y = 1.15
    pasang(badan, sekali('dahi', () => new THREE.SphereGeometry(0.207, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.27)), jilbab, 0, 1.84, -0.01).scale.y = 1.15
    // Juntaian melebar halus menutup leher, dada atas, dan bahu.
    pasang(badan, lekuk('juntai', [[0.33, 1.25], [0.32, 1.4], [0.27, 1.52], [0.17, 1.62], [0.14, 1.72]], 28), jilbab).scale.z = 0.72
  } else if (topi === 'caping') {
    const anyam = bahan('#c9a451', 0.9)
    anyam.side = THREE.DoubleSide
    pasang(badan, lekuk('caping', [[0.4, 0], [0.3, 0.055], [0.17, 0.13], [0.07, 0.2], [0, 0.22]], 32), anyam, 0, 1.94, 0)
    kecil(badan, sekali('tepi', () => new THREE.TorusGeometry(0.395, 0.012, 6, 40)), anyam, 0, 1.942, 0).rotation.x = Math.PI / 2
  } else if (topi === 'peci') {
    const beludru = bahan('#15151a', 0.95)
    pasang(badan, lekuk('peci', [[0.166, 0], [0.165, 0.07], [0.155, 0.13], [0.11, 0.155], [0, 0.158]], 28), beludru, 0, 1.93, -0.01).scale.set(1, 1, 1.08)
  } else {
    const tutup = topi === 'kupluk' ? bahan('#a3302a', 0.8) : rambut
    // Rambut atau topi mengikuti bentuk kepala, miring ke belakang agar dahi terbuka.
    pasang(badan, sekali('ubun', () => new THREE.SphereGeometry(0.19, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.5)), tutup, 0, 1.875, -0.012).rotation.x = -0.3
    pasang(badan, sekali('tengkuk', () => new THREE.SphereGeometry(0.182, 28, 18, Math.PI, Math.PI, Math.PI * 0.35, Math.PI * 0.4)), rambut, 0, 1.845, -0.012).scale.y = 1.08
    if (topi === 'sanggul') pasang(badan, bola(0.1), rambut, 0, 1.9, -0.19).scale.set(1.1, 0.95, 0.85)
    if (topi === 'kupluk') kecil(badan, sekali('lidah', () => new THREE.CylinderGeometry(0.125, 0.125, 0.026, 28, 1, false, -Math.PI / 2, Math.PI)), tutup, 0, 1.935, 0.14, 1.1, 1, 1.1).rotation.x = 0.16
  }

  const paha: THREE.Group[] = [], betis: THREE.Group[] = [], lengan: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const p = new THREE.Group(), b = new THREE.Group(), l = new THREE.Group()
    p.position.set(s * 0.11, 0.9, 0)
    b.position.y = -0.43
    pasang(p, lekuk('paha', [[0, -0.48], [0.07, -0.45], [0.078, -0.38], [0.095, -0.2], [0.108, -0.05], [0.09, 0.03], [0, 0.05]], 16), jins)
    pasang(b, lekuk('betis', [[0, -0.41], [0.052, -0.39], [0.058, -0.3], [0.078, -0.14], [0.072, -0.03], [0.064, 0.03], [0, 0.06]], 16), jins)
    // Sepatu: tumit membulat, ujung sedikit meruncing.
    const kaki = pasang(b, lekuk('sepatu', [[0, -0.14], [0.065, -0.12], [0.085, -0.03], [0.08, 0.08], [0.055, 0.14], [0, 0.16]], 16), sepatu, 0, -0.425, 0.055)
    kaki.rotation.x = Math.PI / 2
    kaki.scale.z = 0.62
    p.add(b)
    l.position.set(s * 0.29, 1.46, 0)
    l.rotation.order = 'ZXY'
    pasang(l, lekuk('atas', [[0, -0.34], [0.05, -0.31], [0.058, -0.2], [0.075, -0.06], [0.07, 0.02], [0.04, 0.06], [0, 0.065]], 14), kain)
    pasang(l, lekuk('bawah', [[0, -0.57], [0.032, -0.555], [0.038, -0.49], [0.055, -0.36], [0.047, -0.27], [0, -0.25]], 14), kulit)
    // Telapak pipih dengan ibu jari.
    kecil(l, pil(0.036, 0.045), kulit, 0, -0.6, 0.004, 0.65, 1, 1.1)
    kecil(l, pil(0.014, 0.035), kulit, -s * 0.012, -0.58, 0.042).rotation.x = -0.5
    badan.add(l)
    g.add(p)
    paha.push(p); betis.push(b); lengan.push(l)
  }
  return { g, badan, paha, betis, lengan }
}

export function gayaJalan(m: Manusia, fase: number, jalan: boolean) {
  const a = jalan ? Math.sin(fase) * 0.65 : 0
  m.badan.position.y = jalan ? Math.abs(Math.cos(fase)) * 0.05 : 0
  m.badan.position.z = 0
  m.badan.rotation.set(0, 0, 0) // bersihkan sisa gerak memancing
  for (const l of m.lengan) l.rotation.z = 0
  m.paha.forEach((p, i) => {
    const s = i ? -1 : 1
    p.position.y = 0.9
    p.rotation.x = a * s
    m.betis[i].rotation.x = jalan ? Math.max(0, -Math.cos(fase) * s) * 0.9 : 0
    m.lengan[i].rotation.x = -a * s * 0.8
  })
}

export function gayaDuduk(m: Manusia, angkat: number) {
  m.badan.position.y = -0.35
  m.paha.forEach((p, i) => {
    p.position.y = 0.55
    p.rotation.x = -1.45
    m.betis[i].rotation.x = 1.45
    m.lengan[i].rotation.x = -0.85 - angkat * 1.2
  })
}
