/** Mobil promosi: bak terbuka dengan papan foto di kedua sisi, melintas di jalan depan galatama. */
import * as THREE from 'three'
import { pasang } from './manusia'

const LEBAR = 3.8, TINGGI = 3.2 // ukuran terbesar papan; bentuknya mengikuti foto

export function mobilPromosi() {
  const g = new THREE.Group()
  const kotak = (warna: string, x: number, y: number, z: number, lx: number, ly: number, lz: number) => pasang(g, new THREE.BoxGeometry(lx, ly, lz), warna, x, y, z)
  kotak('#e8649a', -0.3, 0.72, 0, 4.4, 0.35, 1.5) // bak
  kotak('#e8649a', 2.55, 1.15, 0, 1.3, 1.25, 1.5) // kabin
  kotak('#bfe3f2', 3.22, 1.4, 0, 0.05, 0.55, 1.3) // kaca depan
  kotak('#fff2c4', 3.22, 0.82, 0, 0.05, 0.16, 1.1) // lampu
  for (const x of [-1.8, 2.4]) for (const z of [-0.75, 0.75]) pasang(g, new THREE.CylinderGeometry(0.4, 0.4, 0.22, 18), '#15161a', x, 0.4, z).rotation.x = Math.PI / 2
  const bingkai = kotak('#ffffff', -0.5, 0.94, 0, 1, 1, 0.14)
  const bahanFoto = new THREE.MeshBasicMaterial({ toneMapped: false })
  const papan = [-1, 1].map((s) => {
    const foto = pasang(g, new THREE.PlaneGeometry(1, 1), bahanFoto, -0.5, 1.04, s * 0.08)
    foto.rotation.y = s > 0 ? 0 : Math.PI
    foto.castShadow = false
    return foto
  })
  /** Papan mengikuti perbandingan foto, jadi tidak ada bagian foto yang terpotong. */
  function bentuk(rasio: number) {
    const l = Math.min(LEBAR, TINGGI * rasio), t = l / rasio
    bingkai.scale.set(l + 0.2, t + 0.2, 1)
    bingkai.position.y = 0.94 + (t + 0.2) / 2
    for (const p of papan) { p.scale.set(l, t, 1); p.position.y = 1.04 + t / 2 }
  }
  g.visible = false

  const muat = new THREE.TextureLoader()
  const simpan = new Map<string, THREE.Texture | null>() // null = sedang dimuat atau gagal
  let x = 0, urutan = 0

  return {
    g,
    /** `foto` = alamat foto pilihan; tanpa foto yang berhasil dimuat, mobil tidak muncul. */
    jalan(dt: number, foto: string[], z: number, ujung: number) {
      x += dt * 2.6
      if (x > ujung) { x = -ujung; urutan++ }
      g.position.set(x, 0, z)
      const url = foto[urutan % foto.length]
      if (url && !simpan.has(url)) {
        simpan.set(url, null)
        muat.load(url, (t) => {
          t.colorSpace = THREE.SRGBColorSpace
          simpan.set(url, t)
        })
      }
      const tekstur = url ? simpan.get(url) : null
      g.visible = !!tekstur
      if (tekstur && bahanFoto.map !== tekstur) {
        const img = tekstur.image as HTMLImageElement
        bentuk(img.width / img.height)
        bahanFoto.map = tekstur
        bahanFoto.needsUpdate = true
      }
    },
    buang() { simpan.forEach((t) => t?.dispose()) },
  }
}
