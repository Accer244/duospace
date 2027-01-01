/** Dunia 3D Galatama yang bisa dijelajahi. Hanya tampilan: aturan permainan ada di engine.ts. */
import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { Water } from 'three/examples/jsm/objects/Water.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ons, total, type Tamu, type Usaha } from './engine'
import { bahan, gayaDuduk, gayaJalan, haluskan, manusia, pasang } from './manusia'
import { atraksi } from './atraksi'
import { lingkungan, ujungTrotoar } from './lingkungan'
import { alatPancing } from './pancing'
import { mobilPromosi } from './mobil'
import { KARAKTER, MITOS_AWAL, RARITY } from './karakter'
import type { Suara } from './suara'
import { lewatGerbang } from './rute'

export type Tempat = 'toko' | 'loket' | 'timbang' | 'kantor' | 'warung'
export type Kendali = { x: number; y: number; atas?: boolean; promo?: string[] }

export const NAMA_LEVEL = ['Pemula', 'Berkembang', 'Menengah', 'Profesional', 'Elite', 'Unggulan', 'Favorit', 'Ternama', 'Juragan', 'Sultan', 'Nasional', 'Megah', 'Internasional', 'Legenda', 'Raja Galatama']
/** Susunan kolam: [kolom, baris, setengah lebar, setengah panjang]. Maksimal 3 kolam supaya semuanya bisa dipancingi. */
const DENAH = [[1, 1, 8, 5.5], [2, 1, 10, 6], [3, 1, 12, 6.5], [3, 1, 12, 7], [3, 1, 13, 7.5]]
const JALUR = 1.4 // lebar jalan di antara kolam

const kotak = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const tabung = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n)

/** Acak tetap, supaya taman tidak berubah setiap kali dibangun ulang. */
function acakTetap(benih: number) {
  return () => (benih = (benih * 16807) % 2147483647) / 2147483647
}

function tekstur(dasar: string, bintik: string[], ulang: number, garis = false) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!, r = acakTetap(7)
  x.fillStyle = dasar
  x.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 5000; i++) {
    x.fillStyle = bintik[i % bintik.length]
    x.globalAlpha = 0.25 + r() * 0.5
    x.fillRect(r() * 256, r() * 256, garis ? 18 + r() * 30 : 1 + r() * 3, garis ? 1 : 2 + r() * 3)
  }
  x.globalAlpha = 1
  if (garis) { x.fillStyle = '#2b1a0c'; for (let y = 0; y < 256; y += 32) x.fillRect(0, y, 256, 2) }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(ulang, ulang)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Peta normal air yang tersambung tanpa jahitan. */
function normalAir() {
  const n = 128, data = new Uint8Array(n * n * 4)
  const gel = [[3, 1, 1], [-2, 4, 0.7], [5, -3, 0.45], [7, 6, 0.3], [-9, 2, 0.2]]
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let dx = 0, dy = 0
    for (const [a, b, k] of gel) {
      const d = Math.cos((2 * Math.PI * (a * x + b * y)) / n) * k
      dx += d * a * 0.09
      dy += d * b * 0.09
    }
    const v = new THREE.Vector3(-dx, -dy, 1).normalize()
    data.set([(v.x + 1) * 127.5, (v.y + 1) * 127.5, (v.z + 1) * 127.5, 255], (y * n + x) * 4)
  }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

function papanNama(teks: string, lebar: number, warna = '#3b2414', huruf = '#ffe9b0') {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 112
  const x = c.getContext('2d')!
  x.fillStyle = warna
  x.beginPath(); x.roundRect(4, 4, 504, 104, 24); x.fill()
  x.fillStyle = huruf
  x.font = '800 52px system-ui, sans-serif'
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillText(teks, 256, 58, 470)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }))
  s.scale.set(lebar, (lebar * 112) / 512, 1)
  return s
}

/** Sprite teks yang isinya bisa diganti: balon ucapan, angka timbangan, papan buka/tutup. */
function teksHidup(lebar: number) {
  let lama = ''
  const s = papanNama(' ', lebar)
  return {
    s,
    isi(teks: string, latar = '#fffaf0', huruf = '#2b1d10') {
      s.visible = !!teks
      if (!teks || teks + latar === lama) return
      lama = teks + latar
      const baru = papanNama(teks, lebar, latar, huruf)
      s.material.map?.dispose()
      s.material.map = baru.material.map
      baru.material.dispose()
    },
  }
}

function buang(o: THREE.Object3D) {
  o.traverse((a) => {
    const m = a as THREE.Mesh
    // Geometri Sprite dipakai bersama oleh three, jangan dibuang.
    if (!(a as THREE.Sprite).isSprite) m.geometry?.dispose()
    for (const b of [m.material ?? []].flat() as THREE.MeshStandardMaterial[]) { b.map?.dispose(); b.dispose() }
  })
}

type Kotak = { x: number; z: number; hx: number; hz: number }

/** Titik di tepi persegi (setengah lebar w, setengah dalam d) pada arah sudut a. */
function diTepi(a: number, w: number, d: number) {
  const c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c), Math.abs(s))
  return { x: c * k * w, z: s * k * d }
}

type Titik = { x: number; z: number }

/** Apakah garis a-b memotong persegi setengah lebar w, setengah dalam d yang berpusat di 0. */
function memotong(a: Titik, b: Titik, w: number, d: number) {
  let masuk = 0, keluar = 1
  for (const [asal, arah, batas] of [[a.x, b.x - a.x, w], [a.z, b.z - a.z, d]]) {
    if (Math.abs(arah) < 1e-9) { if (Math.abs(asal) >= batas) return false; continue }
    const t1 = (-batas - asal) / arah, t2 = (batas - asal) / arah
    masuk = Math.max(masuk, Math.min(t1, t2))
    keluar = Math.min(keluar, Math.max(t1, t2))
  }
  return masuk < keluar
}

/** Titik yang harus dituju dari `a` agar sampai ke `b` tanpa menyeberangi kolam. */
export function titikLewat(a: Titik, b: Titik, rx: number, rz: number): Titik {
  const jauh = (p: Titik, q: Titik) => Math.hypot(p.x - q.x, p.z - q.z)
  const terhalang = (p: Titik, q: Titik) => memotong(p, q, rx + 0.45, rz + 0.45)
  if (!terhalang(a, b)) return b
  const sudut = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: i * (rx + 1), z: j * (rz + 1) }))
  let pilihan = b
  function cari(p: Titik, sisa: Titik[]): number {
    if (!terhalang(p, b)) return jauh(p, b)
    let terbaik = Infinity
    for (const c of sisa) if (!terhalang(p, c)) terbaik = Math.min(terbaik, jauh(p, c) + cari(c, sisa.filter((x) => x !== c)))
    return terbaik
  }
  let terbaik = Infinity
  for (const c of sudut) {
    if (jauh(a, c) < 0.1 || terhalang(a, c)) continue
    const n = jauh(a, c) + cari(c, sudut.filter((x) => x !== c))
    if (n < terbaik) { terbaik = n; pilihan = c }
  }
  return pilihan
}

function bidangTeks(baris: [string, string, number][], lebar: number, tinggi: number, latar: string) {
  const c = document.createElement('canvas')
  c.width = 512; c.height = Math.round((512 * tinggi) / lebar)
  const x = c.getContext('2d')!
  x.fillStyle = latar
  x.fillRect(0, 0, c.width, c.height)
  x.textAlign = 'center'; x.textBaseline = 'middle'
  baris.forEach(([teks, warna, ukuran], i) => {
    x.fillStyle = warna
    x.font = `800 ${ukuran}px system-ui, sans-serif`
    x.fillText(teks, 256, (c.height * (i + 0.5)) / baris.length, 490)
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return new THREE.Mesh(new THREE.PlaneGeometry(lebar, tinggi), new THREE.MeshStandardMaterial({ map: t }))
}

/** Gabungkan benda diam yang bahannya sama supaya ringan digambar di HP. */
function padatkan(grup: THREE.Group) {
  grup.updateMatrixWorld(true)
  const kumpul = new Map<THREE.Material, THREE.BufferGeometry[]>()
  grup.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    const mat = m.material as THREE.Material
    kumpul.set(mat, [...(kumpul.get(mat) ?? []), g.applyMatrix4(m.matrixWorld)])
    m.geometry.dispose()
  })
  grup.clear()
  for (const [mat, daftar] of kumpul) {
    pasang(grup, mergeGeometries(daftar), mat)
    daftar.forEach((g) => g.dispose())
  }
}

export function buatDunia(el: HTMLElement, baca: () => Usaha, kendali: Kendali, dekat: (t: Tempat | null) => void, dekatBu: (d: boolean) => void, suara: Suara) {
  const gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  gl.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFSoftShadowMap
  gl.toneMapping = THREE.ACESFilmicToneMapping
  gl.toneMappingExposure = 0.72
  el.appendChild(gl.domElement)

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog('#bcd3df', 40, 110)
  const cam = new THREE.PerspectiveCamera(55, 1, 0.1, 2000)

  const langit = new Sky()
  langit.scale.setScalar(1000)
  const lu = langit.material.uniforms
  lu.turbidity.value = 4; lu.rayleigh.value = 1.6; lu.mieCoefficient.value = 0.004; lu.mieDirectionalG.value = 0.8
  scene.add(langit)
  const hemi = new THREE.HemisphereLight('#dcecff', '#6a5a3a', 1.5)
  const sun = new THREE.DirectionalLight('#fff0d4', 3)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0004
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 })
  scene.add(hemi, sun, sun.target)
  // Lampu yang benar-benar menerangi sekitar saat mulai gelap: 3 di trotoar depan, 3 di sekitar kolam.
  // Jumlahnya tetap dan hanya kekuatannya yang diubah, supaya shader tidak disusun ulang saat senja.
  const lampu = Array.from({ length: 6 }, () => new THREE.PointLight('#ffc877', 0, 22, 1.4))
  scene.add(...lampu)
  let bohlam: THREE.MeshStandardMaterial | undefined
  const arahSurya = new THREE.Vector3()

  const normal = normalAir()
  let dunia = new THREE.Group()
  let air: Water | undefined
  let halang: Kotak[] = []
  let pos: Record<Tempat, THREE.Vector3>
  let rx = 9, rz = 6, level = 0
  let kolam: Kotak[] = []
  let mejaMakan: { x: number; z: number; hadap: number }[] = [] // kursi di depan meja saung
  let pancuran: THREE.Mesh[] = []
  let hidup: (t: number) => void = () => {}
  let gerbang: THREE.Group
  let warga: (t: number, terang: number) => void = () => {}
  let terangKini = 1
  let atasGerbang: THREE.Object3D[] = []
  let palang: THREE.Object3D
  let status: ReturnType<typeof teksHidup>, angka: ReturnType<typeof teksHidup>
  let spanduk: ReturnType<typeof teksHidup>
  let keranjang: THREE.Group

  function bangun(lv: number) {
    if (level) { scene.remove(dunia); buang(dunia); air?.material.dispose() }
    level = lv
    const denah = DENAH[Math.min(lv, DENAH.length) - 1]
    // Bayangan mengikuti luas area.
    const luas = Math.max(26, denah[2] + 8)
    Object.assign(sun.shadow.camera, { left: -luas, right: luas, top: luas, bottom: -luas })
    sun.shadow.camera.updateProjectionMatrix()
    dunia = new THREE.Group()
    scene.add(dunia)
    halang = []
    const [kolom, baris] = denah
    rx = denah[2]
    rz = denah[3]
    const pw = (rx * 2 - (kolom - 1) * JALUR) / kolom, pd = (rz * 2 - (baris - 1) * JALUR) / baris
    kolam = []
    mejaMakan = []
    for (let j = 0; j < baris; j++) for (let i = 0; i < kolom; i++)
      kolam.push({ x: -rx + pw / 2 + i * (pw + JALUR), z: -rz + pd / 2 + j * (pd + JALUR), hx: pw / 2, hz: pd / 2 })
    const r = acakTetap(99)
    const statis = new THREE.Group()
    dunia.add(statis)
    const simpan = new Map<string, THREE.MeshStandardMaterial>()
    const w = (warna: string, kasar = 0.8, logam = 0) => {
      const k = warna + kasar + logam
      if (!simpan.has(k)) simpan.set(k, bahan(warna, kasar, logam))
      return simpan.get(k)!
    }
    const balok = (x: number, y: number, z: number, lx: number, ly: number, lz: number, mat: THREE.Material) => pasang(statis, kotak(lx, ly, lz), mat, x, y, z)
    const rintang = (x: number, z: number, hx: number, hz: number) => halang.push({ x, z, hx, hz })

    const peta = (dasar: string, bintik: string[], ulang: number, garis = false, kasar = 0.9) => new THREE.MeshStandardMaterial({ map: tekstur(dasar, bintik, ulang, garis), roughness: kasar })
    const paving = peta('#9a938a', ['#b3aca0', '#7d766d', '#a69e93'], 0.35)
    paving.map!.dispose()
    paving.map = (() => {
      const c = document.createElement('canvas')
      c.width = c.height = 256
      const x = c.getContext('2d')!, a = acakTetap(5)
      x.fillStyle = '#6f685f'; x.fillRect(0, 0, 256, 256)
      for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
        x.fillStyle = ['#a79f93', '#958d82', '#b4ac9f', '#8d8679'][Math.floor(a() * 4)]
        x.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28)
      }
      const t = new THREE.CanvasTexture(c)
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(0.4, 0.4)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 4
      return t
    })()
    const kayu = peta('#8b5128', ['#a96a35', '#6b3b1b'], 1, true, 0.7)
    const batu = w('#c4bfb4', 0.9), batu2 = w('#a9a397', 0.95), lumut = w('#4c6337', 1), biru = w('#1f55c4', 0.35), tiang = w('#4b4f55', 0.4, 0.7)
    const daun = [w('#3f7a2c', 1), w('#58963a', 1), w('#2f6428', 1)], bunga = w('#e0566a', 0.8)
    const nyala = new THREE.MeshStandardMaterial({ color: '#fff2c4', emissive: '#ffc65a', emissiveIntensity: 2 })
    bohlam = nyala

    const luarX = rx + 4.6, belakang = -(rz + 4.6), depan = rz + 8
    const titik = [[-15, depan + 4], [-3, depan + 4], [9, depan + 4], [-luarX + 1.4, depan - 2], [luarX - 1.4, depan - 2], [0, belakang + 1.5]]
    lampu.forEach((l, i) => l.position.set(titik[i][0], 3.4, titik[i][1]))
    // Tanah, lantai paving berlubang kolam, dinding dan dasar kolam.
    const lubang = () => new THREE.Path().setFromPoints([[-rx, -rz], [-rx, rz], [rx, rz], [rx, -rz], [-rx, -rz]].map(([x, z]) => new THREE.Vector2(x, z)))
    const rumput = new THREE.Shape().absarc(0, 0, 250, 0, Math.PI * 2, false)
    rumput.holes.push(lubang())
    pasang(dunia, new THREE.ShapeGeometry(rumput, 48), peta('#55702f', ['#6f8f3a', '#40571f', '#4d6b28'], 0.18, false, 1), 0, -0.04, 0).rotation.x = -Math.PI / 2
    balok(0, -0.025, depan + 0.6, 3.4, 0.05, 1.2, w('#8f887c', 0.95)) // jalan dari trotoar ke gerbang
    // Sumbu y bentuk menjadi -z dunia setelah direbahkan.
    const lantai = new THREE.Shape([[-luarX, -depan], [luarX, -depan], [luarX, -belakang], [-luarX, -belakang]].map(([x, y]) => new THREE.Vector2(x, y)))
    lantai.holes.push(lubang())
    pasang(dunia, new THREE.ShapeGeometry(lantai), paving).rotation.x = -Math.PI / 2
    for (const s of [-1, 1]) {
      balok(s * (rx + 0.1), -0.7, 0, 0.2, 1.3, rz * 2, lumut)
      balok(0, -0.7, s * (rz + 0.1), rx * 2, 1.3, 0.2, lumut)
    }
    balok(0, -1.4, 0, rx * 2, 0.1, rz * 2, w('#15505a', 1))
    // Bibir beton per blok dengan pasak pancing.
    const tepi = (dari: number, sampai: number, buat: (p: number, l: number) => void) => {
      const n = Math.round((sampai - dari) / 1.4), l = (sampai - dari) / n
      for (let i = 0; i < n; i++) buat(dari + (i + 0.5) * l, l - 0.04)
    }
    for (const s of [-1, 1]) {
      tepi(-rz - 0.5, rz + 0.5, (z, l) => { balok(s * (rx + 0.25), 0.02, z, 0.5, 0.22, l, batu); balok(s * (rx + 0.25), 0.2, z, 0.12, 0.14, 0.12, tiang) })
      tepi(-rx, rx, (x, l) => { balok(x, 0.02, s * (rz + 0.25), l, 0.22, 0.5, batu); balok(x, 0.2, s * (rz + 0.25), 0.12, 0.14, 0.12, tiang) })
    }

    air = new Water(new THREE.PlaneGeometry(rx * 2, rz * 2), {
      textureWidth: 512, textureHeight: 512, waterNormals: normal, sunDirection: arahSurya.clone(),
      sunColor: 0xfff0d0, waterColor: 0x0b7f9c, distortionScale: 0.9, fog: true, alpha: 0.78,
    })
    air.material.uniforms.size.value = 4
    // Pantulan diredam supaya air tetap biru kehijauan.
    air.material.fragmentShader = air.material.fragmentShader.replace('vec3 outgoingLight = albedo;', 'vec3 outgoingLight = mix( albedo, waterColor * 1.5, 0.5 );')
    air.rotation.x = -Math.PI / 2
    air.position.y = -0.3
    air.material.transparent = true
    dunia.add(air)

    // Jalan pemisah antar kolam, bisa dilalui pemilik.
    for (let i = 1; i < kolom; i++) {
      const x = -rx + i * (pw + JALUR) - JALUR / 2
      balok(x, -0.65, 0, JALUR, 1.3, rz * 2, batu2)
      tepi(-rz, rz, (z, l) => balok(x, 0.04, z, JALUR, 0.08, l, batu))
    }
    for (let j = 1; j < baris; j++) {
      const z = -rz + j * (pd + JALUR) - JALUR / 2
      balok(0, -0.66, z, rx * 2, 1.3, JALUR, batu2)
      tepi(-rx, rx, (x, l) => balok(x, 0.035, z, l, 0.08, JALUR, batu))
    }
    const percik = new THREE.MeshStandardMaterial({ color: '#eefaff', transparent: true, opacity: 0.75, roughness: 0.2 })
    pancuran = kolam.map((k) => pasang(dunia, new THREE.ConeGeometry(0.22, 1.3, 8), percik, k.x, 0.3, k.z))

    const pot = (x: number, z: number) => {
      pasang(statis, tabung(0.34, 0.24, 0.55), w('#6b5544'), x, 0.28, z)
      for (let i = 0; i < 7; i++) pasang(statis, new THREE.ConeGeometry(0.14, 0.8, 5), daun[i % 3], x + Math.cos(i * 0.9) * 0.17, 0.82, z + Math.sin(i * 0.9) * 0.17).rotation.set(Math.sin(i * 0.9) * 0.5, 0, -Math.cos(i * 0.9) * 0.5)
      rintang(x, z, 0.3, 0.3)
    }
    const semak = (x: number, z: number) => {
      pasang(statis, new THREE.IcosahedronGeometry(0.3 + r() * 0.12, 0), daun[Math.floor(r() * 3)], x, 0.18, z)
      if (lv >= 2) pasang(statis, new THREE.IcosahedronGeometry(0.07, 0), bunga, x + r() * 0.3 - 0.15, 0.48, z + r() * 0.3 - 0.15)
    }
    const lampuGantung = (x: number, y: number, z: number) => {
      pasang(statis, tabung(0.012, 0.012, 0.35, 5), tiang, x, y + 0.25, z)
      pasang(statis, new THREE.SphereGeometry(0.11, 10, 8), nyala, x, y, z)
    }
    /** Atap seng/genteng bergelombang, miring ke arah +z lokal. */
    const atapGelombang = (g: THREE.Object3D, panjang: number, lebar: number, mat: THREE.Material, y: number, z: number, miring: number) => {
      const geo = new THREE.PlaneGeometry(panjang, lebar, Math.round(panjang * 9), 1).rotateX(-Math.PI / 2)
      const p = geo.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 17) * 0.045)
      geo.computeVertexNormals()
      pasang(g, geo, mat, 0, y, z).rotation.x = miring
    }
    const seng = w(lv >= 2 ? '#3d4a63' : '#66788f', 0.45, 0.55), genteng = w(lv >= 3 ? '#2f374a' : '#b4492a', 0.75)
    seng.side = genteng.side = THREE.DoubleSide

    // Saung pemancing di sisi kiri dan belakang: atap seng, tiang kayu, meja, kursi, ember biru.
    function saung(x: number, z: number, putar: number, panjang: number) {
      const g = new THREE.Group()
      g.position.set(x, 0, z)
      g.rotation.y = putar // +z lokal menghadap kolam
      statis.add(g)
      const n = Math.max(2, Math.round(panjang / 3))
      for (let i = 0; i <= n; i++) {
        const px = -panjang / 2 + (i * panjang) / n
        for (const [pz, t] of [[-1.1, 3], [1.1, 2.55]]) pasang(g, kotak(0.16, t, 0.16), kayu, px, t / 2, pz)
        pasang(g, kotak(0.12, 0.14, 2.5), kayu, px, 2.72, 0).rotation.x = 0.2
      }
      pasang(g, kotak(panjang, 0.14, 0.14), kayu, 0, 2.52, 1.1)
      atapGelombang(g, panjang + 0.8, 3.1, seng, 2.92, 0, 0.2)
      for (let i = 0; i < n; i++) {
        const px = -panjang / 2 + ((i + 0.5) * panjang) / n
        pasang(g, kotak(1.5, 0.1, 0.6), kayu, px, 0.74, -0.75)
        const kursi = new THREE.Vector3(px + 0.3, 0, -0.05).applyAxisAngle(new THREE.Vector3(0, 1, 0), putar)
        mejaMakan.push({ x: x + kursi.x, z: z + kursi.z, hadap: putar + Math.PI })
        for (const s of [-0.65, 0.65]) pasang(g, kotak(0.08, 0.72, 0.5), kayu, px + s, 0.36, -0.75)
        pasang(g, tabung(0.24, 0.19, 0.5), biru, px + 1.05, 0.25, -0.5)
        pasang(g, tabung(0.19, 0.23, 0.42, 4), biru, px - 0.4, 0.21, -0.15)
        const q = new THREE.Vector3(px, 2.25, 0.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), putar)
        lampuGantung(x + q.x, q.y, z + q.z)
      }
      // Pagar belakang saung dan tanaman.
      for (let px = -panjang / 2; px <= panjang / 2; px += 1.2) pasang(g, kotak(0.12, 0.9, 0.12), kayu, px, 0.45, -1.55)
      for (const y of [0.5, 0.85]) pasang(g, kotak(panjang, 0.09, 0.07), kayu, 0, y, -1.55)
      const miring = Math.abs(Math.sin(putar)) > 0.5
      rintang(x - Math.sin(putar) * 1, z - Math.cos(putar) * 1, miring ? 0.65 : panjang / 2, miring ? panjang / 2 : 0.65)
    }
    saung(-(rx + 2.9), -0.4, Math.PI / 2, rz * 2 - 0.6)
    // Level 3+: aula utama bertingkat di tengah belakang, saung terbagi dua.
    const aula = lv >= 3 ? Math.min(20, [6, 8, 10][lv - 3] ?? 10 + (lv - 5)) : 0
    if (!aula) saung(-0.6, -(rz + 2.9), 0, rx * 2 - 0.6)
    else {
      const sisa = rx - aula / 2 - 0.8
      for (const s of [-1, 1]) saung(s * (aula / 2 + 0.5 + sisa / 2), -(rz + 2.9), 0, sisa)
      const az = -(rz + 3.1), krem2 = w('#d9c49a', 0.9), kaca = new THREE.MeshStandardMaterial({ color: '#ffe3a3', emissive: '#ffb94a', emissiveIntensity: 0.7 })
      balok(0, 2, az, aula, 4, 2.4, krem2)
      for (let x = -aula / 2 + 0.8; x <= aula / 2 - 0.7; x += 1.4) { balok(x, 1, az + 1.22, 0.9, 1.7, 0.05, kaca); balok(x, 3.35, az + 1.22, 0.7, 0.7, 0.05, kaca) }
      balok(0, 2.15, az + 1.4, aula + 0.6, 0.16, 0.8, genteng)
      const atap = new THREE.Group()
      atap.position.set(0, 0, az)
      statis.add(atap)
      atapGelombang(atap, aula + 1, 1.9, genteng, 4.45, 0.75, 0.45)
      atapGelombang(atap, aula + 1, 1.9, genteng, 4.45, -0.75, -0.45)
      const papanAula = bidangTeks([['GALATAMA', '#ffffff', 80]], 3.8, 0.8, '#2a1a10')
      papanAula.position.set(0, 2.72, az + 1.3)
      dunia.add(papanAula)
      rintang(0, az, aula / 2, 1.3)
    }

    // Rumah GALATAMA di sisi kanan: kantor, loket, atap genteng.
    const hx = rx + 3.3, z0 = -rz - 0.5, z1 = rz - 0.4, pj = z1 - z0, zt = (z0 + z1) / 2
    const krem = w('#e3c27a', 0.95)
    balok(hx, 1.35, zt, 2.2, 2.7, pj, krem)
    for (let z = z0 + 1.6; z < z1 - 1; z += 3) {
      balok(hx - 1.12, 1.05, z, 0.08, 2.05, 1, kayu)
      lampuGantung(hx - 1.35, 2.2, z + 0.85)
    }
    for (let z = z0; z <= z1; z += pj / 4) balok(hx - 1.55, 1.35, z, 0.14, 2.7, 0.14, kayu)
    const rumah = new THREE.Group()
    rumah.position.set(hx - 0.2, 0, zt)
    rumah.rotation.y = Math.PI / 2
    statis.add(rumah)
    atapGelombang(rumah, pj + 0.9, 2.1, genteng, 3.15, 0.85, 0.42)
    atapGelombang(rumah, pj + 0.9, 2.1, genteng, 3.15, -0.85, -0.42)
    balok(hx - 0.2, 3.62, zt, 0.22, 0.16, pj + 0.9, w('#8f3820'))
    const segitiga = new THREE.Shape([new THREE.Vector2(-1.75, 0), new THREE.Vector2(1.75, 0), new THREE.Vector2(0, 0.85)])
    pasang(statis, new THREE.ShapeGeometry(segitiga), krem, hx - 0.2, 2.7, z1 + 0.02)
    balok(hx - 0.1, 1.45, z1 + 0.03, 1.7, 1.15, 0.06, w('#241a14', 0.4))
    balok(hx - 0.1, 0.82, z1 + 0.2, 1.9, 0.1, 0.45, kayu)
    const nama = bidangTeks([['GALATAMA', '#ffffff', 74]], 2.2, 0.5, '#2a1a10')
    nama.position.set(hx - 0.1, 2.42, z1 + 0.09)
    dunia.add(nama)
    rintang(hx - 0.2, zt, 1.35, pj / 2)
    pot(hx + 1.35, z1 + 0.5)

    // Bilik loket: meja di sisi antrean, karyawan di belakangnya, pintu terbuka di sisi gerbang.
    const bz = rz + 1.05
    balok(rx + 2, 0.5, bz, 0.45, 1, 2.6, kayu)
    balok(rx + 1.95, 1.04, bz, 0.65, 0.08, 2.7, batu2)
    balok(rx + 3.75, 1.25, bz, 0.1, 2.5, 2.7, krem)
    for (const dz of [-1.3, 1.3]) for (const x of [rx + 1.75, rx + 3.7]) balok(x, 1.3, bz + dz, 0.1, 2.6, 0.1, kayu)
    balok(rx + 2.75, 2.65, bz, 2.4, 0.12, 3, genteng)
    rintang(rx + 2, bz, 0.25, 1.3)
    rintang(rx + 3.75, bz, 0.08, 1.3)

    // Stasiun di halaman depan: papan nama kecil dan meja.
    pos = {
      toko: new THREE.Vector3(-(rx + 2.6), 0, rz + 3),
      loket: new THREE.Vector3(rx + 2.8, 0, rz + 1.2),
      timbang: new THREE.Vector3(-4.6, 0, rz + 5),
      kantor: new THREE.Vector3(rx + 2.6, 0, rz + 5),
      warung: new THREE.Vector3(5.6, 0, rz + 6.2),
    }
    function lapak(k: Tempat, judul: string) {
      const g = new THREE.Group()
      g.position.set(pos[k].x, 0, pos[k].z)
      statis.add(g)
      pasang(g, kotak(1.9, 0.8, 0.8), kayu, 0, 0.4, 0)
      for (const s of [-1, 1]) pasang(g, kotak(0.1, 2.3, 0.1), kayu, s * 0.95, 1.15, -0.4)
      atapGelombang(g, 2.4, 1.5, seng, 2.35, -0.1, 0.18)
      const p = papanNama(judul, 2.4)
      p.position.set(pos[k].x, 3, pos[k].z)
      dunia.add(p)
      rintang(pos[k].x, pos[k].z, 1, 0.45)
      return g
    }
    const toko = lapak('toko', 'TOKO IKAN')
    for (let i = 0; i < 3; i++) pasang(toko, tabung(0.36, 0.3, 0.55, 16), biru, -0.8 + i * 0.8, 0.28, 0.85)
    lapak('kantor', 'PERLUASAN')
    const warung = lapak('warung', 'WARUNG')
    for (let i = 0; i < 4; i++) pasang(warung, tabung(0.1, 0.09, 0.18, 10), i % 2 ? '#e8e2d4' : '#a32b22', -0.6 + i * 0.4, 0.9, 0.1)
    const loket = papanNama('LOKET TIKET', 2.2)
    loket.position.set(rx + 2.4, 3.2, rz + 1.2)
    dunia.add(loket)

    // Meja timbangan digital: keranjang dan angka.
    const tim = lapak('timbang', 'TIMBANGAN')
    const meja = new THREE.Group()
    meja.position.copy(tim.position)
    dunia.add(meja)
    pasang(meja, kotak(0.9, 0.1, 0.7), bahan('#c7ccd1', 0.25, 0.8), 0, 0.86, 0)
    keranjang = new THREE.Group()
    keranjang.position.y = 1.07 // alas keranjang tepat di atas piring timbangan
    meja.add(keranjang)
    pasang(keranjang, tabung(0.36, 0.27, 0.32, 14), '#2f6f46')
    for (let i = 0; i < 6; i++) pasang(keranjang, new THREE.SphereGeometry(0.1, 10, 8), bahan('#3a3f38', 0.35), Math.cos(i) * 0.16, 0.14 + (i % 2) * 0.05, Math.sin(i) * 0.16).scale.z = 2
    angka = teksHidup(1.5)
    angka.s.position.set(0, 1.9, 0)
    meja.add(angka.s)

    // Pemilik juga tidak bisa menembus pagar depan.
    for (const sisi of [-1, 1]) rintang(sisi * (2 + luarX) / 2, depan, (luarX - 2) / 2 + 0.2, 0.15)
    // Pagar depan dengan pilar batu, semak berbunga, dan pintu masuk di tengah.
    for (let x = -luarX; x <= luarX + 0.1; x += luarX / 6) {
      if (Math.abs(x) < 2) continue
      balok(x, 0.55, depan, 0.42, 1.1, 0.42, batu)
      balok(x, 1.16, depan, 0.52, 0.12, 0.52, batu2)
    }
    for (const s of [-1, 1]) {
      const l = luarX - 2.2
      for (const y of [0.55, 0.9]) balok(s * (2.2 + l / 2), y, depan, l, 0.1, 0.09, kayu)
      for (let x = 2.6; x < luarX; x += 0.55) { semak(s * x, depan + 0.55); semak(s * x, belakang - 0.3) }
      balok(s * (2.2 + l / 2), 0.1, depan + 0.95, l, 0.24, 0.2, batu)
      for (let z = rz + 1; z < depan; z += 1.5) balok(s * luarX, 0.45, z, 0.16, 0.9, 0.16, kayu)
      balok(s * luarX, 0.75, (rz + 1 + depan) / 2, 0.09, 0.12, depan - rz - 1, kayu)
      pot(s * 2.7, depan - 0.6)
    }
    // Papan "Selamat Memancing".
    const sx = -(rx * 0.62)
    for (const s of [-1.75, 1.75]) balok(sx + s, 0.95, depan - 0.5, 0.16, 1.9, 0.16, kayu)
    const sambut = bidangTeks([['GALATAMA', '#ffffff', 78], ['Selamat Memancing', '#ffe14d', 50]], 3.4, 1.2, '#3a2414')
    sambut.position.set(sx, 1.2, depan - 0.4)
    dunia.add(sambut)
    rintang(sx, depan - 0.5, 1.8, 0.15)

    // Lampu jalan di pintu masuk dan (lv 3+) di sudut.
    const sudutLampu = [[-luarX + 0.8, depan - 1.2], [luarX - 0.8, depan - 1.2], ...(lv >= 3 ? [[-luarX + 0.6, belakang + 0.6], [luarX - 0.6, belakang + 0.6], [-rx - 0.9, rz + 1], [rx + 0.9, -rz - 1.4]] : [])]
    for (const [x, z] of sudutLampu) {
      pasang(statis, tabung(0.08, 0.13, 3.8), tiang, x, 1.9, z)
      balok(x - Math.sign(x) * 0.3, 3.8, z, 0.7, 0.07, 0.07, tiang)
      pasang(statis, new THREE.ConeGeometry(0.34, 0.28, 12), tiang, x - Math.sign(x) * 0.6, 3.72, z)
      pasang(statis, new THREE.SphereGeometry(0.15, 10, 8), nyala, x - Math.sign(x) * 0.6, 3.56, z)
      rintang(x, z, 0.15, 0.15)
    }
    // Menara pantau (lv 2 dan 5), umbul-umbul biru (lv 3+), mobil pengunjung (lv 5).
    for (const tx of lv >= 2 ? [rx + 3] : []) {
      const tz = -rz - 3
      for (const a of [-0.7, 0.7]) for (const c of [-0.7, 0.7]) balok(tx + a, 2, tz + c, 0.14, 4, 0.14, kayu)
      balok(tx, 3, tz, 1.9, 0.14, 1.9, kayu)
      balok(tx, 3.45, tz, 1.7, 0.1, 1.7, kayu)
      pasang(statis, new THREE.ConeGeometry(1.55, 0.9, 4), genteng, tx, 4.45, tz).rotation.y = Math.PI / 4
      rintang(tx, tz, 0.9, 0.9)
    }
    if (lv >= 3) for (const s of [-1, 1]) {
      const x = s * (luarX - 0.5), z = depan - 2.6
      pasang(statis, tabung(0.05, 0.06, 4.4, 8), tiang, x, 2.2, z)
      balok(x - s * 0.42, 3.3, z, 0.7, 1.9, 0.05, biru)
      rintang(x, z, 0.15, 0.15)
    }
    if (lv >= 5) for (let i = 0; i <= 40; i++) {
      const t = i / 40, x = -luarX + t * luarX * 2
      pasang(statis, new THREE.SphereGeometry(0.09, 8, 6), nyala, x, 4 - Math.sin(t * Math.PI) * 0.8, depan - 1.2)
    }

    const gerak = new THREE.Group()
    dunia.add(gerak)
    hidup = atraksi(lv, statis, gerak, w, luarX, belakang)

    warga = lingkungan(statis, gerak, w, nyala, orang, { lv, luarX, depan, belakang })

    // Pohon di luar area.
    const batang = w('#6b4a2c', 1)
    for (let i = 0; i < 90; i++) {
      const a = r() * Math.PI * 2, x = Math.cos(a) * (luarX + 3 + r() * 30), z = Math.sin(a) * (depan + 3 + r() * 30)
      // Jalan raya, trotoar, dan deretan rumah bebas pohon.
      if (z > depan - 1 && z < depan + 19) continue
      if (Math.abs(Math.abs(x) - luarX - (lv >= 4 ? 11.5 : 6.5)) < 3.5 && z > belakang - 2 && z < depan) continue
      if (Math.abs(z - belakang + (lv >= 7 ? 19 : 6)) < 3.5 && Math.abs(x) < 27) continue
      // Tajuk tidak boleh masuk halaman, supaya tidak menutupi kamera.
      if (Math.abs(x) < luarX + (lv >= 4 ? 11 : 5) && z > belakang - (lv >= 7 ? 15 : 3) && z < depan + 7) continue
      const t = 2 + r() * 2
      pasang(statis, tabung(0.14, 0.28, t, 7), batang, x, t / 2, z)
      for (let j = 0; j < 4; j++) pasang(statis, new THREE.IcosahedronGeometry(0.9 + r() * 0.7, 1), daun[i % 3], x + r() * 1.4 - 0.7, t + r() * 1.2, z + r() * 1.4 - 0.7)
    }
    padatkan(statis)

    // Gerbang masuk: palang turun saat tutup.
    gerbang = new THREE.Group()
    dunia.add(gerbang)
    for (const s of [-1.9, 1.9]) {
      pasang(gerbang, kotak(0.36, 1.5, 0.36), '#c4bfb4', s, 0.75, depan)
      rintang(s, depan, 0.2, 0.2)
    }
    for (const s of [-1.9, 1.9]) pasang(gerbang, kotak(0.3, 2.1, 0.3), '#6b3f22', s, 2.5, depan)
    const balokAtas = pasang(gerbang, kotak(4.5, 0.2, 0.42), '#6b3f22', 0, 4.25, depan)
    const lengkung = bidangTeks([['GALATAMA', '#ffffff', 82]], 3.5, 0.75, '#3a2414')
    lengkung.position.set(0, 3.75, depan + 0.17)
    const dalam = lengkung.clone()
    dalam.position.z = depan - 0.17
    dalam.rotation.y = Math.PI
    gerbang.add(lengkung, dalam)
    atasGerbang = [lengkung, dalam, balokAtas]
    palang = new THREE.Group()
    palang.position.set(-1.9, 1.1, depan)
    for (let i = 0; i < 8; i++) pasang(palang, kotak(0.48, 0.14, 0.12), i % 2 ? '#f4f1ea' : '#c0392b', 0.24 + i * 0.48, 0, 0)
    gerbang.add(palang)
    status = teksHidup(2.2)
    status.s.position.set(0, 2.4, depan)
    gerbang.add(status.s)
    spanduk = teksHidup(6)
    spanduk.s.position.set(0, 5.6, -(rz + 2.4))
    dunia.add(spanduk.s)
  }

  // Karyawan berdiri di belakang meja, menghadap pemancing. Muncul hanya bila sudah direkrut.
  const petugas = {
    loket: manusia('#1f6f8b', '#22303f', 'peci'),
    timbang: manusia('#1f6f8b', '#22303f', 'kupluk'),
    toko: manusia('#1f6f8b', '#22303f', 'caping'),
  }
  petugas.loket.g.rotation.y = -Math.PI / 2
  petugas.timbang.g.rotation.y = Math.PI
  scene.add(petugas.loket.g, petugas.timbang.g, petugas.toko.g)

  const mobil = mobilPromosi()
  scene.add(mobil.g)

  const pemain = manusia('#d9542b', '#27364f', 'kupluk')
  scene.add(pemain.g)

  // Bu RT Dindin: menunggu di luar palang, masuk bila diizinkan, lalu pulang.
  const bu = manusia('#7a2f8f', '#3a2a44', 'hijab')
  const namaBu = teksHidup(2.1), ucapBu = teksHidup(2.3)
  namaBu.isi('Bu RT Dindin', '#7a2f8f', '#ffffff')
  namaBu.s.position.y = 2.35
  ucapBu.s.position.y = 2.85
  bu.g.add(namaBu.s, ucapBu.s)
  bu.g.visible = false
  scene.add(bu.g)
  let menunggu = false, diDekatBu = false
  // Rute pemeriksaan: tujuan, ucapan saat tiba, dan lama berhenti. Kosong = sudah pulang.
  let rute: { x: number; z: number; kata: string; diam: number }[] = [], berhenti = 0, kataBu = ''

  // NPC: berjalan dari gerbang ke kursi, memancing, lalu pulang.
  const BAJU = ['#2563c9', '#c62828', '#2e8b3d', '#f2c230', '#f2f0e8', '#23232b', '#e8649a', '#19a7b5', '#8d5a2b', '#9aa3ad', '#a6d13a', '#1b2a6b']
  const CELANA = ['#33302b', '#2c3b55', '#4a4038', '#8a7a55', '#5b6168']
  const TOPI = ['caping', 'kupluk', 'rambut', 'sanggul', 'peci'] as const
  // Sosok NPC dibuat saat dibutuhkan dan dipakai ulang setelah tamunya pulang.
  /** Penampilan menurut nomor: 0-124 karakter koleksi, sesudahnya warga sekitar. */
  function orang(i: number) {
    if (i === MITOS_AWAL) return accer()
    if (i === MITOS_AWAL + 1) return razllna()
    // Nomor karakter (0-124) menentukan warna baju, penutup kepala, celana, kulit, dan motif.
    const m = manusia(BAJU[i % BAJU.length], CELANA[(i * 3 + Math.floor(i / 12)) % CELANA.length], TOPI[i % TOPI.length], ['#c98e66', '#e3b08a', '#96603f'][Math.floor(i / 5) % 3])
    m.g.scale.setScalar(0.92 + ((i * 7) % 10) / 60)
    const motif = Math.floor(i / 60) // 0 polos, 1 bergaris, 2 berompi
    const hias = BAJU[(i + 5) % BAJU.length]
    if (motif === 1) for (const y of [1.12, 1.32]) pasang(m.badan, tabung(0.26, 0.26, 0.07, 16), hias, 0, y, 0).scale.z = 0.74
    if (motif === 2) for (const s of [-1, 1]) pasang(m.badan, kotak(0.15, 0.55, 0.42), hias, s * 0.19, 1.22, 0)
    return m
  }
  /** Mitos: Accer berjas gagah, Razllna berhijab pink. */
  function accer() {
    const m = manusia('#14213d', '#15151a', 'rambut', '#e3b08a')
    pasang(m.badan, kotak(0.16, 0.42, 0.03), '#f7f5f2', 0, 1.3, 0.18) // kemeja
    pasang(m.badan, kotak(0.05, 0.34, 0.02), '#c62828', 0, 1.28, 0.2) // dasi
    for (const s of [-1, 1]) pasang(m.badan, kotak(0.2, 0.06, 0.24), '#e0b33c', s * 0.29, 1.52, 0) // tanda pangkat emas
    pasang(m.badan, kotak(0.46, 0.75, 0.03), '#8f1d2c', 0, 1.12, -0.24) // jubah
    m.g.scale.setScalar(1.1)
    return m
  }
  function razllna() {
    const m = manusia('#f48fb1', '#b8466f', 'hijab', '#e3b08a')
    pasang(m.badan, tabung(0.24, 0.4, 0.55, 20), '#f48fb1', 0, 0.82, 0).scale.z = 0.8 // rok panjang
    return m
  }
  function buatSosok(i: number, rarity: number) {
    const warna = RARITY[rarity].warna
    const m = orang(i)
    const pancing = alatPancing(m.g, scene)
    const kursi = pasang(m.g, tabung(0.26, 0.22, 0.5), '#2b6cb0', 0, 0.25, 0)
    const balon = teksHidup(2.3)
    // Langka ke atas: cincin warna rarity di kaki; Epik ke atas juga papan nama.
    if (rarity) pasang(m.g, new THREE.TorusGeometry(0.55, 0.05, 6, 28), new THREE.MeshBasicMaterial({ color: warna }), 0, 0.07, 0).rotation.x = Math.PI / 2
    const label = teksHidup(1.7)
    label.s.position.set(0, 2.15, 0)
    label.s.visible = false
    m.g.add(label.s)
    scene.add(m.g, balon.s)
    const wadah = new THREE.Group()
    // Ember dijinjing di tangan kanan: pegangannya menempel di telapak.
    wadah.position.set(0.04, -0.38, 0)
    pasang(wadah, new THREE.TorusGeometry(0.15, 0.012, 6, 16, Math.PI), '#c7ccd1', 0, -0.15, 0)
    pasang(wadah, tabung(0.16, 0.12, 0.24), '#2f6f46', 0, -0.27, 0)
    m.siku[1].add(wadah)
    // Hidangan warung: mangkuk mi atau gelas kopi, dibawa lalu diletakkan di meja.
    const hidangan = new THREE.Group(), mangkuk = new THREE.Group(), gelas = new THREE.Group()
    pasang(mangkuk, tabung(0.17, 0.1, 0.11, 16), '#f4f1ea')
    pasang(mangkuk, tabung(0.14, 0.14, 0.02, 16), '#e5a83b', 0, 0.065, 0)
    pasang(gelas, tabung(0.08, 0.07, 0.17, 14), '#f4f1ea', 0, 0.03, 0)
    pasang(gelas, tabung(0.065, 0.065, 0.015, 14), '#4a2a14', 0, 0.12, 0)
    hidangan.add(mangkuk, gelas)
    m.g.add(hidangan)
    return { m, pancing, kursi, balon, label, wadah, hidangan, mangkuk, gelas, meja: -1, kar: i, ekor: 0, angkat: -9, ucap: '', ucapT: -9, timbang: 0 }
  }
  type Sosok = ReturnType<typeof buatSosok>
  const aktif = new Map<number, Sosok>()
  // Tamu yang sudah dilepas mesin tetapi masih berjalan menuju ujung trotoar.
  const pergi: Sosok[] = []
  const hapus = (o: Sosok) => { for (const b of [o.m.g, o.pancing.pelampung, o.pancing.senar, o.balon.s]) { scene.remove(b); buang(b) } }
  const jalurPulang = (kar: number) => ({ x: ujungTrotoar(rx + 4.6), z: rz + 10.2 + (kar % 3) * 0.6 })

  const laju = new WeakMap<THREE.Object3D, number>()
  /** Melangkah ke tujuan tanpa memotong kolam. Mengembalikan true bila masih berjalan. */
  function jalanKe(o: THREE.Object3D, x: number, z: number, dt: number) {
    const p = o.position
    const sisa = Math.hypot(x - p.x, z - p.z)
    if (sisa < 0.08) { laju.delete(o); return false }
    // Keluar-masuk area hanya lewat gerbang di tengah pagar depan.
    const pagar = rz + 8
    const diLuar = p.z > pagar + 0.05
    ;({ x, z } = lewatGerbang(p, x, z, pagar)) // titik antara tetap tidak boleh memotong air
    let tx = x, tz = z
    // Bila garis lurus melewati air, memutar lewat sudut tepi kolam (rute terpendek).
    const pintu = rz + 0.8
    const diJalan = Math.abs(p.x) < rx && Math.abs(p.z) < rz + 0.5, keJalan = Math.abs(x) < rx && Math.abs(z) < rz
    const lurus = Math.abs(p.x - x) < 0.1
    if (diJalan && !(keJalan && lurus)) { tx = p.x; tz = pintu } // keluar dulu lewat ujung jalan
    else if (keJalan && !(lurus && p.z >= -rz && p.z <= pintu + 0.1)) ({ x: tx, z: tz } = titikLewat(p, { x, z: pintu }, rx, rz))
    else if (keJalan) { tx = x; tz = z }
    else ({ x: tx, z: tz } = titikLewat(p, { x, z }, rx, rz))
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz)
    // Mulai pelan, lalu melambat lagi menjelang tujuan. Di trotoar lebih cepat.
    const awal = laju.get(o) ?? 0
    const v = Math.min(awal + ((diLuar ? 5.5 : 3.6) - awal) * Math.min(1, dt * 5), sisa * 4 + 0.7)
    laju.set(o, v)
    const s = Math.min(d, dt * v)
    if (d > 1e-4) {
      p.x += (dx / d) * s; p.z += (dz / d) * s
      o.rotation.y = Math.atan2(dx, dz)
    }
    return true
  }

  const ikan = Array.from({ length: 40 }, () => {
    const g = new THREE.Group()
    const b = bahan('#2b2f2a', 0.35, 0.2)
    pasang(g, new THREE.SphereGeometry(0.16, 12, 8), b).scale.set(0.8, 0.6, 2.1)
    pasang(g, new THREE.ConeGeometry(0.14, 0.24, 4), b, 0, 0, -0.42).rotation.x = Math.PI / 2
    scene.add(g)
    return g
  })
  const lompat = ikan[0].clone()
  scene.add(lompat)
  let lompatan: { t: number; dari: THREE.Vector3; ke: THREE.Vector3 } | undefined

  bangun(baca().level)
  pemain.g.position.set(0, 0, rz + 4)
  pemain.g.rotation.y = Math.PI

  // Kamera orang ketiga: geser layar untuk memutar.
  let yaw = 0, tinggi = 0.52, seret: { id: number; x: number; y: number } | undefined
  const kanvas = gl.domElement
  kanvas.style.touchAction = 'none'
  kanvas.onpointerdown = (e) => { seret = { id: e.pointerId, x: e.clientX, y: e.clientY }; kanvas.setPointerCapture(e.pointerId) }
  kanvas.onpointermove = (e) => {
    if (seret?.id !== e.pointerId) return
    yaw -= (e.clientX - seret.x) * 0.006
    tinggi = THREE.MathUtils.clamp(tinggi + (e.clientY - seret.y) * 0.004, -0.9, 1.1)
    seret.x = e.clientX; seret.y = e.clientY
  }
  kanvas.onpointerup = kanvas.onpointercancel = () => { seret = undefined }

  const tekan = new Set<string>()
  const turun = (e: KeyboardEvent) => { if (e.code.startsWith('Arrow') && !(e.target instanceof HTMLInputElement)) e.preventDefault(); tekan.add(e.code) }
  const naik = (e: KeyboardEvent) => tekan.delete(e.code)
  const lepas = () => tekan.clear()
  addEventListener('keydown', turun); addEventListener('keyup', naik); addEventListener('blur', lepas)

  function ukur() {
    const w = el.clientWidth, h = el.clientHeight
    if (!w || !h) return
    gl.setSize(w, h)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
  }
  const pantau = new ResizeObserver(ukur)
  pantau.observe(el)
  ukur()

  const jam = new THREE.Clock()
  const tuju = new THREE.Vector3(), lihat = new THREE.Vector3()
  let fase = 0, terakhir: Tempat | null = null, matahari = -1, dimuat = false

  gl.setAnimationLoop(() => {
    const delta = jam.getDelta(), dt = Math.min(delta, 0.05), t = jam.elapsedTime
    const u = baca()
    if (u.level !== level) { bangun(u.level); matahari = -1 }

    // Cahaya mengikuti jam permainan: matahari terbit 05.30, tenggelam 18.30.
    if (u.menit !== matahari) {
      matahari = u.menit
      const lintas = (u.menit - 330) / 780
      const tinggiSurya = lintas > 0 && lintas < 1 ? Math.sin(lintas * Math.PI) * 58 : -8
      const terang = THREE.MathUtils.clamp((tinggiSurya + 2) / 20, 0, 1)
      terangKini = terang
      const jingga = THREE.MathUtils.clamp(1 - tinggiSurya / 35, 0, 1) * terang
      const azimut = THREE.MathUtils.degToRad(80 - THREE.MathUtils.clamp(lintas, 0, 1) * 160)
      arahSurya.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - tinggiSurya), azimut)
      lu.sunPosition.value.copy(arahSurya)
      // Malam: lampu arah menjadi cahaya bulan dari atas.
      if (terang === 0) arahSurya.setFromSphericalCoords(1, THREE.MathUtils.degToRad(35), 0.6)
      air!.material.uniforms.sunDirection.value.copy(arahSurya)
      air!.material.uniforms.sunColor.value.set('#3a4a70').lerp(new THREE.Color('#fff0d0'), terang)
      sun.position.copy(arahSurya).multiplyScalar(50)
      sun.color.set('#93aaff').lerp(new THREE.Color('#fff0d4'), terang).lerp(new THREE.Color('#ff9d52'), jingga)
      // Lampu mulai menyala sore hari (matahari rendah) dan penuh sebelum gelap total.
      const nyalaLampu = THREE.MathUtils.clamp((1 - terang) * 1.8, 0, 1)
      for (const l of lampu) l.intensity = nyalaLampu * 22
      if (bohlam) bohlam.emissiveIntensity = 0.15 + nyalaLampu * 2.4
      sun.intensity = 1.2 + terang * 1.8
      hemi.intensity = 1.1 + terang * 0.4
      ;(scene.fog as THREE.Fog).color.set('#2a3658').lerp(new THREE.Color('#bcd3df'), terang)
      gl.toneMappingExposure = 0.72
    }
    air!.material.uniforms.time.value = t * 0.35
    // Air yang tidak dirawat berubah keruh kehijauan.
    ;(air!.material.uniforms.waterColor.value as THREE.Color).set('#5f6524').lerp(new THREE.Color('#0b7f9c'), THREE.MathUtils.clamp((u.air - 20) / 60, 0, 1))

    // Gerak pemain relatif terhadap arah kamera.
    let ix = kendali.x + Number(tekan.has('KeyD') || tekan.has('ArrowRight')) - Number(tekan.has('KeyA') || tekan.has('ArrowLeft'))
    let iy = kendali.y + Number(tekan.has('KeyS') || tekan.has('ArrowDown')) - Number(tekan.has('KeyW') || tekan.has('ArrowUp'))
    const laju = Math.min(1, Math.hypot(ix, iy))
    const p = pemain.g.position
    if (laju > 0.08) {
      const arah = Math.atan2(ix, iy) + yaw
      ix = Math.sin(arah); iy = Math.cos(arah)
      p.x = THREE.MathUtils.clamp(p.x + ix * laju * 5 * dt, -rx - 4.3, rx + 4.3)
      p.z = THREE.MathUtils.clamp(p.z + iy * laju * 5 * dt, -rz - 4.3, rz + 11)
      let beda = arah - pemain.g.rotation.y
      beda = Math.atan2(Math.sin(beda), Math.cos(beda))
      pemain.g.rotation.y += beda * Math.min(1, dt * 12)
      const tapak = Math.floor(fase / Math.PI)
      fase += dt * 9 * laju
      if (Math.floor(fase / Math.PI) !== tapak) suara.main('langkah')
    }
    // Tidak bisa masuk kolam atau menembus bangunan.
    for (const h of [...kolam, ...halang]) {
      const dx = p.x - h.x, dz = p.z - h.z
      const masukX = h.hx + 0.28 - Math.abs(dx), masukZ = h.hz + 0.28 - Math.abs(dz)
      if (masukX <= 0 || masukZ <= 0) continue
      if (masukX < masukZ) p.x += (dx < 0 ? -1 : 1) * masukX
      else p.z += (dz < 0 ? -1 : 1) * masukZ
    }
    gayaJalan(pemain, fase, laju > 0.08)

    let ada: Tempat | null = null
    let terdekat = 2.6
    for (const k of Object.keys(pos) as Tempat[]) { const d = p.distanceTo(pos[k]); if (d < terdekat) { terdekat = d; ada = k } }
    if (ada !== terakhir) { terakhir = ada; dekat(ada) }

    spanduk.isi(u.lomba ? (u.lomba.nama ? `JUARA SEMENTARA ${u.lomba.kg.toFixed(1)} kg` : 'LOMBA IKAN TERBERAT') : '', '#b7791f', '#ffffff')
    status.isi(u.buka ? 'BUKA' : 'TUTUP', u.buka ? '#1f7a3f' : '#a32b22', '#ffffff')
    // Palang juga terangkat untuk orang yang sedang lewat keluar.
    const lewat = [...aktif.values()].some((o) => Math.abs(o.m.g.position.z - rz - 8) < 1.3 && Math.abs(o.m.g.position.x) < 2)
    if (u.rt > 0) {
      if (!menunggu) { bu.g.position.set(0, 0, rz + 9.2); bu.g.rotation.y = Math.PI }
      menunggu = true
      bu.g.visible = true
      ucapBu.isi('Permisi, iuran!')
      gayaJalan(bu, 0, false)
    } else {
      if (menunggu) {
        // Diizinkan atau tidak, ia masuk, mengelilingi kolam, lalu pulang.
        menunggu = false
        const x = rx + 1.15, z = rz + 1.15
        rute = [[0, rz + 3, 'Saya cek dulu, ya.'], [-x, z, 'Airnya bersih?'], [-x, -z, 'Saung aman.'], [x, -z, 'Hmm, ramai juga.'], [x, z, 'Oke, sudah dicek.'], [0, rz + 3, 'Permisi, saya pulang.'], [0, rz + 10.4, ''], [ujungTrotoar(rx + 4.6), rz + 10.4, '']]
          .map(([a, b, kata]) => ({ x: a as number, z: b as number, kata: kata as string, diam: 1.6 }))
        berhenti = 0
        kataBu = u.iuran === 20 ? 'Terima kasih, ya!' : 'Kelamaan! Jadi 50%.'
      }
      bu.g.visible = rute.length > 0
      if (rute.length) {
        ucapBu.isi(kataBu)
        const langkahDt = Math.min(delta, 0.25), tujuan = rute[0]
        let jalanBu = false
        if (berhenti > 0) {
          // Berhenti sejenak, menoleh ke arah kolam kiri dan kanan.
          berhenti -= langkahDt
          bu.g.rotation.y = Math.atan2(-bu.g.position.x, -bu.g.position.z) + Math.sin(berhenti * 4) * 0.5
          if (berhenti <= 0) rute.shift()
        } else {
          jalanBu = jalanKe(bu.g, tujuan.x, tujuan.z, langkahDt)
          if (!jalanBu) {
            if (tujuan.kata) { kataBu = tujuan.kata; berhenti = tujuan.diam }
            else rute.shift()
          }
        }
        gayaJalan(bu, t * 8, jalanBu)
      }
    }
    // Pemilik harus berdiri di dekat Bu RT untuk bisa mengizinkan.
    const kiniDekat = u.rt > 0 && p.distanceTo(bu.g.position) < 2.8
    if (kiniDekat !== diDekatBu) { diDekatBu = kiniDekat; dekatBu(kiniDekat) }
    const buLewat = bu.g.visible && !menunggu && Math.abs(bu.g.position.z - rz - 8) < 1.3
    palang.rotation.z = THREE.MathUtils.lerp(palang.rotation.z, u.buka || lewat || buLewat ? Math.PI / 2 : 0, Math.min(1, dt * 4))

    petugas.loket.g.visible = !!u.karyawan.loket
    petugas.loket.g.position.set(pos.loket.x, 0, pos.loket.z)
    petugas.timbang.g.visible = !!u.karyawan.timbang
    petugas.timbang.g.position.set(pos.timbang.x, 0, pos.timbang.z + 0.85)
    petugas.toko.g.visible = !!u.karyawan.toko
    petugas.toko.g.position.set(pos.toko.x, 0, pos.toko.z - 0.85)
    const antre = (ke: Tamu['ke'][]) => u.tamu.filter((q) => ke.includes(q.ke))
    const diLoket = antre(['antre']), diTimbang = [...antre(['timbang']), ...antre(['antre_timbang'])]
    const diWarung = antre(['antre_warung'])
    const ditimbang = diTimbang[0]?.ke === 'timbang' ? diTimbang[0] : undefined
    keranjang.visible = !!ditimbang
    angka.isi(ditimbang ? `${ons(ditimbang.ikan.slice(0, ditimbang.ditimbang).reduce((a, b) => a + b, 0)).toFixed(1)} kg` : '0.0 kg', '#10261a', '#7dff9b')

    const hadir = new Set(u.tamu.map((q) => q.id))
    for (const [id, o] of aktif) {
      if (hadir.has(id)) continue
      aktif.delete(id)
      o.pancing.tampil(false)
      o.kursi.visible = o.label.s.visible = o.hidangan.visible = false
      o.balon.isi('')
      pergi.push(o)
    }
    for (let n = pergi.length - 1; n >= 0; n--) {
      const o = pergi[n], tuj = jalurPulang(o.kar)
      // Hilang setelah sampai di ujung, atau bila orang yang sama datang lagi.
      const kembali = u.tamu.some((q) => q.kar === o.kar && !aktif.has(q.id))
      if (kembali || !o.m.g.visible || !jalanKe(o.m.g, tuj.x, tuj.z, Math.min(delta, 0.25))) { hapus(o); pergi.splice(n, 1) }
      else gayaJalan(o.m, t * 8 + n, true)
    }
    u.tamu.forEach((q) => {
      let o = aktif.get(q.id)
      const baru = !o
      const rarity = KARAKTER[q.kar ?? 0]?.rarity ?? 0
      if (!o) { o = buatSosok(q.kar ?? 0, rarity); aktif.set(q.id, o) }
      o.label.isi(rarity >= 2 ? q.nama : '', RARITY[rarity].warna, '#1b1206')
      const i = q.id
      // Sebagian tamu duduk di jalan antar kolam, menghadap kolam kiri atau kanan.
      const sekat = DENAH[Math.min(level, DENAH.length) - 1][0] - 1
      const diSekat = sekat > 0 && q.id % 3 === 0
      const lebar = (rx * 2 - sekat * JALUR) / (sekat + 1)
      const tepian = diTepi(q.sudut, rx + q.jarak, rz + q.jarak)
      const sx = diSekat ? -rx + (1 + ((q.id / 3) % sekat)) * (lebar + JALUR) - JALUR / 2 : tepian.x
      const sz = diSekat ? (((q.id * 0.618) % 1) * 2 - 1) * (rz - 1) : tepian.z
      const hadap = q.id % 2 ? 1 : -1
      o.m.g.visible = true
      o.wadah.visible = o.kursi.visible = o.hidangan.visible = false
      const keMeja = q.ke === 'ke_meja' || q.ke === 'makan'
      if (!keMeja) o.meja = -1
      else if (o.meja < 0 || o.meja >= mejaMakan.length) {
        // Pilih meja kosong; bila penuh, berbagi.
        const dipakai = new Set([...aktif.values()].map((x) => x.meja))
        const kosong = mejaMakan.findIndex((_, n) => !dipakai.has(n))
        o.meja = kosong < 0 ? q.id % mejaMakan.length : kosong
      }
      if (q.ke !== 'mancing') o.pancing.tampil(false)
      const g = o.m.g
      let tx = sx, tz = sz
      if (q.ke === 'datang' || q.ke === 'antre') {
        const n = Math.max(0, q.ke === 'antre' ? diLoket.indexOf(q) : diLoket.length)
        tx = rx + 1.15 - Math.floor(n / 6) * 0.8; tz = rz + 1.2 + (n % 6) * 0.8
      } else if (q.ke === 'ke_timbang' || q.ke === 'antre_timbang' || q.ke === 'timbang') {
        const n = q.ke === 'ke_timbang' ? diTimbang.length : diTimbang.indexOf(q)
        tx = pos.timbang.x + Math.floor(n / 5) * 0.8; tz = pos.timbang.z - 0.95 - (n % 5) * 0.8
      } else if (q.ke === 'ke_warung' || q.ke === 'antre_warung') {
        const n = q.ke === 'ke_warung' ? diWarung.length : diWarung.indexOf(q)
        tx = pos.warung.x + Math.floor(n / 4) * 0.8; tz = pos.warung.z - 0.95 - (n % 4) * 0.8
      } else if (keMeja) ({ x: tx, z: tz } = mejaMakan[o.meja])
      else if (q.ke === 'pulang') ({ x: tx, z: tz } = jalurPulang(q.kar ?? 0))
      if (baru) {
        // Tamu baru muncul di gerbang; tamu dari simpanan langsung di tempatnya.
        o.ekor = q.ikan.length; o.ucap = ''
        if (!dimuat || q.ke !== 'datang') g.position.set(tx, 0, tz)
        else g.position.set(-ujungTrotoar(rx + 4.6), 0, rz + 10.2 + (q.id % 3) * 0.6)
      }
      const jalan = jalanKe(g, tx, tz, Math.min(delta, 0.25))
      // Makin jauh dari pemilik, makin pelan.
      const keras = Math.min(1, 5 / (1 + g.position.distanceTo(p)))
      if (q.ucap !== o.ucap && q.ucap.includes('mocel')) suara.main('cebur', keras)
      if (q.ke === 'timbang' && q.ditimbang > o.timbang) suara.main('bip', Math.max(0.35, keras))
      o.timbang = q.ke === 'timbang' ? q.ditimbang : 0
      if (q.ucap && q.ucap !== o.ucap) o.ucapT = t
      o.ucap = q.ucap
      if (t - o.ucapT > 2.5) o.balon.isi('')
      else if (q.ucap) o.balon.isi(q.ucap)
      o.balon.s.position.set(g.position.x, 2.6, g.position.z)
      o.wadah.visible = q.ikan.length > 0 && (q.ke === 'ke_timbang' || q.ke === 'antre_timbang')
      if (keMeja && q.pesan !== undefined) {
        o.hidangan.visible = true
        o.mangkuk.visible = q.pesan === 1
        o.gelas.visible = q.pesan === 0
        // Dibawa di depan dada saat berjalan, diletakkan di meja saat sudah duduk.
        o.hidangan.position.set(0, jalan ? 1.05 : 0.86, jalan ? 0.38 : 0.66)
      }
      if (jalan) { gayaJalan(o.m, t * 8 + i, true); return }
      // Sudah sampai di ujung trotoar.
      if (q.ke === 'pulang') { o.m.g.visible = false; o.balon.isi(''); return }
      if (keMeja) {
        o.kursi.visible = true
        gayaDuduk(o.m, Math.max(0, Math.sin(t * 3 + i)) * 0.8) // tangan naik turun saat makan
        g.rotation.y = mejaMakan[o.meja].hadap
        return
      }
      if (q.ke !== 'mancing') {
        gayaJalan(o.m, 0, false)
        const meja = q.ke === 'antre_warung' || q.ke === 'ke_warung' ? pos.warung : tx < 0 ? pos.timbang : pos.loket
        g.rotation.y = Math.atan2(meja.x - tx, meja.z - tz)
        return
      }
      o.pancing.tampil(true)
      o.kursi.visible = true
      g.position.set(sx, 0, sz)
      g.rotation.y = diSekat ? (hadap * Math.PI) / 2 : Math.atan2(-sx, -sz)
      const air = diTepi(q.sudut, rx - 1.8, rz - 1.8)
      // Pelampung harus jatuh di air kolam terdekat, bukan di jalan pemisah.
      const k = kolam.reduce((a, b) => (Math.hypot(b.x - air.x, b.z - air.z) < Math.hypot(a.x - air.x, a.z - air.z) ? b : a))
      const bx = THREE.MathUtils.clamp(air.x, k.x - k.hx + 0.3, k.x + k.hx - 0.3), bz = THREE.MathUtils.clamp(air.z, k.z - k.hz + 0.3, k.z + k.hz - 0.3)
      const lx = diSekat ? sx + hadap * 2 : bx, lz = diSekat ? sz : bz
      if (q.ikan.length > o.ekor) {
        o.angkat = t
        suara.main(q.ikan[q.ikan.length - 1] >= 2.7 ? 'babon' : 'strike', Math.max(0.2, keras))
        lompatan = { t, dari: new THREE.Vector3(lx, -0.26, lz), ke: new THREE.Vector3(sx, 1.2, sz) }
      }
      o.ekor = q.ikan.length
      o.pancing.gerak(o.m, t, i, lx, lz, Math.max(0, 1 - (t - o.angkat) / 1.4))
    })
    dimuat = true

    pancuran.forEach((m, i) => m.scale.set(1, 0.85 + Math.sin(t * 6 + i) * 0.15, 1))
    hidup(t)
    warga(t, terangKini)
    mobil.jalan(Math.min(delta, 0.25), kendali.promo ?? [], rz + 8 + 5.8, rz + 8 + 8.8, ujungTrotoar(rx + 4.6) + 8)
    const isi = total(u.stok)
    ikan.forEach((f, i) => {
      f.visible = i < isi
      const a = t * (0.18 + (i % 5) * 0.05) * (i % 2 ? 1 : -1) + i * 2.4, k = 0.2 + (i % 7) * 0.1
      const c = kolam[i % kolam.length]
      f.position.set(c.x + Math.cos(a) * c.hx * k, -0.45, c.z + Math.sin(a) * c.hz * k)
      f.rotation.y = Math.atan2(-Math.sin(a) * c.hx, Math.cos(a) * c.hz) + (i % 2 ? 0 : Math.PI)
      f.scale.setScalar(0.8 + (i % 3) * 0.25)
    })
    const q = lompatan ? (t - lompatan.t) / 0.9 : 2
    lompat.visible = q <= 1
    if (lompatan && q <= 1) {
      lompat.position.lerpVectors(lompatan.dari, lompatan.ke, q).y += Math.sin(q * Math.PI) * 2
      lompat.rotation.set(-1.2 + q * 2.4, Math.atan2(lompatan.ke.x - lompatan.dari.x, lompatan.ke.z - lompatan.dari.z), 0)
      lompat.scale.setScalar(1.5)
    }

    if (kendali.atas) {
      // Pandangan dari atas seperti maket; layar sempit mundur lebih jauh.
      const jauh = (rx + (level >= 4 ? 15 : 12)) * Math.max(1.15, 1.6 / cam.aspect)
      const geser = level >= 7 ? 1 : 7 // digeser ke depan supaya trotoar dan jalan terlihat
      lihat.set(0, 0, geser)
      tuju.set(0, jauh * 0.85, jauh * 0.9 + geser)
    } else {
      const jarak = cam.aspect < 0.8 ? 9 : 7.5
      // Di bawah batas ini kamera tidak ikut turun (agar tidak tembus tanah), titik pandangnya yang naik: mendongak.
      const orbit = Math.max(tinggi, 0.08), dongak = Math.max(0, 0.08 - tinggi)
      lihat.set(p.x, 1.5 + Math.tan(dongak) * jarak, p.z)
      tuju.set(p.x + Math.sin(yaw) * Math.cos(orbit) * jarak, 1.5 + Math.sin(orbit) * jarak, p.z + Math.cos(yaw) * Math.cos(orbit) * jarak)
    }
    cam.position.lerp(tuju, Math.min(1, dt * 8))
    cam.lookAt(lihat)
    // Tulisan Bu RT disembunyikan bila terlalu dekat kamera agar tidak menutupi layar.
    namaBu.s.visible = cam.position.distanceTo(bu.g.position) > 7
    if (!namaBu.s.visible) ucapBu.s.visible = false
    // Kamera atau pemilik di luar pagar: bagian atas gerbang disembunyikan agar tidak menutupi pemilik.
    const terhalang = !kendali.atas && (cam.position.z > rz + 8 || p.z > rz + 8)
    for (const o of atasGerbang) o.visible = !terhalang
    status.s.visible = !terhalang && cam.position.distanceTo(status.s.position) > 7
    const kabut = scene.fog as THREE.Fog
    kabut.far = kendali.atas ? 420 : 110 + rx * 2
    kabut.near = kendali.atas ? 220 : 40 + rx
    for (const m of [pemain, bu, ...Object.values(petugas), ...[...aktif.values(), ...pergi].map((o) => o.m)]) haluskan(m, Math.min(delta, 0.1))
    gl.render(scene, cam)
  })

  return () => {
    gl.setAnimationLoop(null)
    pantau.disconnect()
    removeEventListener('keydown', turun); removeEventListener('keyup', naik); removeEventListener('blur', lepas)
    buang(scene)
    mobil.buang()
    normal.dispose()
    gl.dispose()
    gl.forceContextLoss()
    gl.domElement.remove()
  }
}
