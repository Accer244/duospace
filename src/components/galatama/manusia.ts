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

/** Orang dengan sendi pinggul, lutut, dan bahu supaya bisa berjalan dan duduk. Menghadap +z. */
export function manusia(baju: string, celana: string, topi: 'caping' | 'kupluk' | 'rambut' | 'sanggul' | 'peci' | 'hijab', warnaKulit = '#c98e66'): Manusia {
  const g = new THREE.Group()
  const badan = new THREE.Group()
  g.add(badan)
  const kulit = bahan(warnaKulit, 0.65), kain = bahan(baju), jins = bahan(celana), sepatu = bahan('#2a2320', 0.5)
  pasang(badan, new THREE.CapsuleGeometry(0.25, 0.42, 6, 14), kain, 0, 1.22, 0).scale.z = 0.72
  pasang(badan, new THREE.CylinderGeometry(0.08, 0.09, 0.14, 10), kulit, 0, 1.6, 0)
  pasang(badan, new THREE.SphereGeometry(0.19, 20, 16), kulit, 0, 1.81, 0).scale.y = 1.12
  for (const s of [-1, 1]) pasang(badan, new THREE.SphereGeometry(0.022, 8, 8), '#1d1712', s * 0.07, 1.83, 0.175)
  if (topi === 'caping') pasang(badan, new THREE.ConeGeometry(0.42, 0.22, 24), '#c9a451', 0, 2.05, 0)
  else if (topi === 'hijab') {
    const jilbab = bahan('#e0558f', 0.85)
    jilbab.side = THREE.DoubleSide
    const celah = 0.9 // bukaan wajah, menghadap +z
    pasang(badan, new THREE.SphereGeometry(0.23, 24, 16, Math.PI / 2 + celah, Math.PI * 2 - celah * 2), jilbab, 0, 1.82, -0.005).scale.y = 1.12
    pasang(badan, new THREE.SphereGeometry(0.232, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.27), jilbab, 0, 1.82, -0.005).scale.y = 1.12
    // Juntaian menutup leher, dada atas, dan bahu.
    pasang(badan, new THREE.CylinderGeometry(0.16, 0.42, 0.44, 24, 1, true), jilbab, 0, 1.45, 0).scale.z = 0.74
  }
  else if (topi === 'peci') pasang(badan, new THREE.CylinderGeometry(0.17, 0.18, 0.16, 18), '#15151a', 0, 2.0, 0)
  else {
    if (topi === 'sanggul') pasang(badan, new THREE.SphereGeometry(0.12, 12, 8), '#241a14', 0, 1.98, -0.17)
    pasang(badan, new THREE.SphereGeometry(0.205, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), topi === 'kupluk' ? '#a3302a' : '#241a14', 0, 1.85, -0.01)
    if (topi === 'kupluk') pasang(badan, new THREE.BoxGeometry(0.22, 0.03, 0.18), '#a3302a', 0, 1.93, 0.2)
  }
  const paha: THREE.Group[] = [], betis: THREE.Group[] = [], lengan: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const p = new THREE.Group(), b = new THREE.Group(), l = new THREE.Group()
    p.position.set(s * 0.13, 0.9, 0)
    b.position.y = -0.43
    pasang(p, new THREE.CapsuleGeometry(0.105, 0.28, 4, 10), jins, 0, -0.21, 0)
    pasang(b, new THREE.CapsuleGeometry(0.085, 0.27, 4, 10), jins, 0, -0.2, 0)
    pasang(b, new THREE.BoxGeometry(0.17, 0.1, 0.3), sepatu, 0, -0.42, 0.06)
    p.add(b)
    l.position.set(s * 0.33, 1.46, 0)
    pasang(l, new THREE.CapsuleGeometry(0.075, 0.22, 4, 8), kain, 0, -0.14, 0)
    pasang(l, new THREE.CapsuleGeometry(0.058, 0.26, 4, 8), kulit, 0, -0.45, 0)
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
