/** Mobil promosi: pikap berpapan foto besar, satu di tiap lajur, melintas dari dua arah di depan galatama. */
import * as THREE from 'three'
import { bahan, pasang } from './manusia'

const LEBAR = 4.8, TINGGI = 4.2 // ukuran terbesar foto; bentuk papan mengikuti foto
const MIN_PAPAN = 3.8 // foto tegak tetap punya papan cukup lebar untuk teks
const JUDUL = 'Wanita Tercantik'
const AKSEN = '#e8649a', PUTIH = '#f7f5f2', GELAP = '#26272d', PERAK = '#c9cdd3'
const DASAR = 1.55, PITA = 0.8 // tinggi alas papan dan pita teks
const JARI = 0.48 // jari-jari ban

/** Pelat teks berwarna aksen dengan tulisan putih. */
function teks(isi: string) {
  const c = document.createElement('canvas')
  c.width = 1024; c.height = 192
  const k = c.getContext('2d')!
  k.fillStyle = AKSEN; k.fillRect(0, 0, 1024, 192)
  k.fillStyle = '#ffffff'; k.fillRect(0, 10, 1024, 8)
  k.font = '800 104px system-ui, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'
  k.fillText(isi, 512, 108, 980)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false })
}

/** Bentuk tampak samping (x, y) yang ditebalkan ke arah z. */
function profil(titik: [number, number][], tebal: number) {
  const s = new THREE.Shape(titik.map(([x, y]) => new THREE.Vector2(x, y)))
  const geo = new THREE.ExtrudeGeometry(s, { depth: tebal - 0.1, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 })
  geo.translate(0, 0, -(tebal - 0.1) / 2)
  return geo
}

function pikap(bahanTeks: THREE.Material, bahanFoto: THREE.Material) {
  const g = new THREE.Group()
  const cat = bahan(PUTIH, 0.3, 0.1), aksen = bahan(AKSEN, 0.3, 0.1), gelap = bahan(GELAP, 0.4, 0.2)
  const perak = bahan(PERAK, 0.3, 0.6), kaca = bahan('#33424f', 0.1, 0.5), ban = bahan('#15161a', 0.9)
  const kotak = (m: THREE.Material | string, x: number, y: number, z: number, lx: number, ly: number, lz: number) => pasang(g, new THREE.BoxGeometry(lx, ly, lz), m, x, y, z)

  // Kabin dan kap mesin.
  pasang(g, profil([[0.95, 0.55], [3.5, 0.55], [3.55, 1.15], [3.35, 1.32], [2.65, 1.45], [2.1, 2.2], [1.05, 2.2], [0.95, 1.5]], 1.7), cat)
  pasang(g, profil([[0.95, 0.55], [1.45, 0.55], [1.95, 2.2], [1.05, 2.2], [0.95, 1.5]], 1.72), aksen)
  // Bak belakang.
  kotak(gelap, -1.05, 0.95, 0, 3.9, 0.75, 1.7)
  kotak(perak, -1.05, 1.35, 0, 3.95, 0.07, 1.74)
  kotak(gelap, 0.2, 0.5, 0, 6.3, 0.18, 1.2) // sasis
  kotak(perak, 3.55, 0.65, 0, 0.14, 0.24, 1.75) // bemper depan
  kotak(perak, -3.05, 0.62, 0, 0.16, 0.18, 1.75) // bemper belakang
  kotak('#8a9097', 3.57, 0.98, 0, 0.04, 0.24, 0.85) // gril
  for (const z of [-0.62, 0.62]) {
    kotak('#fff2c4', 3.56, 1.02, z, 0.05, 0.17, 0.3)
    kotak('#d03a2f', -3.02, 1.08, z * 1.15, 0.05, 0.36, 0.18)
  }
  const depan = kotak(kaca, 2.4, 1.85, 0, 0.04, 0.78, 1.5) // kaca depan miring
  depan.rotation.z = Math.atan2(0.55, 0.75)

  const roda2: THREE.Group[] = [] // diputar saat mobil berjalan
  for (const s of [-1, 1]) {
    pasang(g, profil([[1.2, 1.5], [2.5, 1.5], [2.07, 2.08], [1.2, 2.08]], 0.12), kaca, 0, 0, s * 0.82)
    kotak(cat, 1.82, 1.8, s * 0.9, 0.07, 0.62, 0.03) // tiang pintu
    kotak(gelap, 2.45, 1.55, s * 1.0, 0.14, 0.2, 0.22) // spion
    kotak(perak, 1.55, 1.34, s * 0.88, 0.2, 0.05, 0.03) // gagang pintu
    kotak(perak, 1.2, 0.48, s * 0.9, 1.7, 0.07, 0.22) // pijakan
    const logo = pasang(g, new THREE.PlaneGeometry(1.15, 0.22), bahanTeks, 1.55, 1.18, s * 0.87)
    logo.rotation.y = s > 0 ? 0 : Math.PI
    logo.castShadow = false
    for (const x of [-2.0, 2.55]) {
      pasang(g, new THREE.TorusGeometry(0.55, 0.09, 8, 20, Math.PI), gelap, x, 0.5, s * 0.87) // spatbor
      const putar = new THREE.Group()
      putar.position.set(x, JARI, 0)
      g.add(putar)
      roda2.push(putar)
      const roda = (r: number, t: number, m: THREE.Material, z: number) => { pasang(putar, new THREE.CylinderGeometry(r, r, t, 24), m, 0, 0, s * z).rotation.x = Math.PI / 2 }
      roda(JARI, 0.3, ban, 0.82)
      roda(0.29, 0.04, perak, 0.98)
      roda(0.09, 0.04, gelap, 1.01)
      for (let i = 0; i < 3; i++) pasang(putar, new THREE.BoxGeometry(0.5, 0.05, 0.01), gelap, 0, 0, s * 1.002).rotation.z = (i * Math.PI) / 3
    }
  }

  // Papan iklan di atas bak: kotak berbingkai perak, foto di atas, pita teks di bawah, dua sisi.
  for (const x of [-2.1, -0.2]) kotak(gelap, x, 1.45, 0, 0.16, 0.22, 0.3)
  const bingkai = kotak(perak, -1.15, DASAR, 0, 1, 1, 0.3)
  const isi = [-1, 1].map((s) => {
    const sisi = new THREE.Group()
    sisi.position.set(-1.15, 0, s * 0.155)
    sisi.rotation.y = s > 0 ? 0 : Math.PI
    g.add(sisi)
    const latar = pasang(sisi, new THREE.PlaneGeometry(1, 1), bahan(PUTIH), 0, 0, 0)
    const foto = pasang(sisi, new THREE.PlaneGeometry(1, 1), bahanFoto, 0, 0, 0.005)
    const pita = pasang(sisi, new THREE.PlaneGeometry(1, 1), bahanTeks, 0, DASAR + 0.08 + PITA / 2, 0.01)
    for (const m of [latar, foto, pita]) m.castShadow = false
    return { latar, foto, pita }
  })

  /** Papan mengikuti perbandingan foto, jadi tidak ada bagian foto yang terpotong. */
  function bentuk(rasio: number) {
    const l = Math.min(LEBAR, TINGGI * rasio), t = l / rasio
    const lp = Math.max(l, MIN_PAPAN), tp = t + PITA
    bingkai.scale.set(lp + 0.16, tp + 0.16, 1)
    bingkai.position.y = DASAR + (tp + 0.16) / 2
    for (const p of isi) {
      p.latar.scale.set(lp, tp, 1); p.latar.position.y = DASAR + 0.08 + tp / 2
      p.foto.scale.set(l, t, 1); p.foto.position.y = DASAR + 0.08 + PITA + t / 2
      p.pita.scale.set(lp, PITA, 1)
    }
  }
  bentuk(1)
  return { g, bentuk, roda: roda2 }
}

export function mobilPromosi() {
  const g = new THREE.Group()
  const bahanTeks = teks(JUDUL)
  const muat = new THREE.TextureLoader()
  const simpan = new Map<string, THREE.Texture | null>() // null = sedang dimuat atau gagal
  // arah 1 = ke kanan (+x), arah -1 = ke kiri. Yang kedua mulai di tengah agar tidak selalu berpapasan di titik sama.
  const armada = [1, -1].map((arah, i) => {
    const bahanFoto = new THREE.MeshBasicMaterial({ toneMapped: false })
    const m = pikap(bahanTeks, bahanFoto)
    m.g.rotation.y = arah > 0 ? 0 : Math.PI
    m.g.visible = false
    g.add(m.g)
    return { ...m, arah, bahanFoto, jarak: null as number | null, urutan: i }
  })

  return {
    g,
    /** `foto` = alamat foto pilihan; tanpa foto yang berhasil dimuat, mobil tidak muncul. */
    jalan(dt: number, foto: string[], zDekat: number, zJauh: number, ujung: number) {
      armada.forEach((a, i) => {
        a.jarak = (a.jarak ?? (i ? ujung : 0)) + dt * 2.6 // jarak tempuh sejak muncul di ujung
        if (a.jarak > ujung * 2) { a.jarak = 0; a.urutan += armada.length }
        for (const r of a.roda) r.rotation.z -= (dt * 2.6) / JARI // menggelinding sesuai jarak tempuh
        a.g.position.set(a.arah * (a.jarak - ujung), 0, a.arah > 0 ? zDekat : zJauh)
        const url = foto[a.urutan % foto.length]
        if (url && !simpan.has(url)) {
          simpan.set(url, null)
          muat.load(url, (t) => {
            t.colorSpace = THREE.SRGBColorSpace
            simpan.set(url, t)
          })
        }
        const tekstur = url ? simpan.get(url) : null
        a.g.visible = !!tekstur
        if (tekstur && a.bahanFoto.map !== tekstur) {
          const img = tekstur.image as HTMLImageElement
          a.bentuk(img.width / img.height)
          a.bahanFoto.map = tekstur
          a.bahanFoto.needsUpdate = true
        }
      })
    },
    buang() {
      simpan.forEach((t) => t?.dispose())
      bahanTeks.map?.dispose()
    },
  }
}
