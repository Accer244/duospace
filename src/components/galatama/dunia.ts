/** Dunia 3D Galatama yang bisa dijelajahi. Hanya tampilan: aturan permainan ada di engine.ts. */
import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { Water } from 'three/examples/jsm/objects/Water.js'
import { ons, total, type Tamu, type Usaha } from './engine'
import { bahan, gayaDuduk, gayaJalan, manusia, pasang } from './manusia'

export type Tempat = 'toko' | 'loket' | 'timbang' | 'kantor'
export type Kendali = { x: number; y: number }

export const NAMA_LEVEL = ['Empang Kampung', 'Kolam Dermaga', 'Pemancingan Taman', 'Galatama Ramai', 'Galatama Sultan']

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

type Lingkar = { x: number; z: number; r: number }

export function buatDunia(el: HTMLElement, baca: () => Usaha, kendali: Kendali, dekat: (t: Tempat | null) => void) {
  const gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  gl.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  gl.shadowMap.enabled = true
  gl.shadowMap.type = THREE.PCFSoftShadowMap
  gl.toneMapping = THREE.ACESFilmicToneMapping
  gl.toneMappingExposure = 0.55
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
  const arahSurya = new THREE.Vector3()

  const normal = normalAir()
  let dunia = new THREE.Group()
  let air: Water | undefined
  let halang: Lingkar[] = []
  let pos: Record<Tempat, THREE.Vector3>
  let rx = 7, rz = 5, level = 0
  let gerbang: THREE.Group
  let palang: THREE.Object3D
  let status: ReturnType<typeof teksHidup>, angka: ReturnType<typeof teksHidup>
  let keranjang: THREE.Group

  function bangun(lv: number) {
    if (level) { scene.remove(dunia); buang(dunia); air?.material.dispose() }
    level = lv
    dunia = new THREE.Group()
    scene.add(dunia)
    halang = []
    rx = 6 + lv * 0.9
    rz = 4.2 + lv * 0.6
    const r = acakTetap(99)

    // Tanah berlubang untuk kolam, dasar lumpur, dan air yang memantulkan.
    const tanah = new THREE.Shape().absarc(0, 0, 90, 0, Math.PI * 2, false)
    tanah.holes.push(new THREE.Path().absellipse(0, 0, rx, rz, 0, Math.PI * 2, true, 0))
    const rumput = tekstur('#55702f', ['#6f8f3a', '#40571f', '#8a9a4a', '#4d6b28'], 0.18)
    pasang(dunia, new THREE.ShapeGeometry(tanah, 72), new THREE.MeshStandardMaterial({ map: rumput, roughness: 1 })).rotation.x = -Math.PI / 2
    pasang(dunia, new THREE.CircleGeometry(1, 64).scale(rx, rz, 1), '#1f3326', 0, -1, 0).rotation.x = -Math.PI / 2
    air = new Water(new THREE.CircleGeometry(1, 64).scale(rx, rz, 1), {
      textureWidth: 512, textureHeight: 512, waterNormals: normal, sunDirection: arahSurya.clone(),
      sunColor: 0xfff0d0, waterColor: lv < 3 ? 0x3a5436 : 0x15564e, distortionScale: 1.2, fog: true, alpha: 0.72,
    })
    air.material.uniforms.size.value = 3
    air.rotation.x = -Math.PI / 2
    air.position.y = -0.18
    air.material.transparent = true
    dunia.add(air)

    // Tepi kolam: batu (Lv 1-2), lalu beton.
    const n = 90
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = Math.cos(a) * rx, z = Math.sin(a) * rz
      if (lv < 3) pasang(dunia, new THREE.DodecahedronGeometry(0.22 + r() * 0.14), bahan(r() > 0.5 ? '#7a7468' : '#5f5a50', 1), x, -0.02, z).rotation.set(r() * 3, r() * 3, r() * 3)
      else {
        const b = pasang(dunia, kotak(0.3, 0.36, (Math.PI * (rx + rz)) / n + 0.08), '#b9b4a8', x, -0.05, z)
        b.rotation.y = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz)
      }
    }

    // Jalan setapak dari gerbang.
    const jalan = lv < 3 ? tekstur('#8a6b45', ['#a3835a', '#6b5033'], 2) : tekstur('#9b968c', ['#b8b3a8', '#7c776e'], 2)
    pasang(dunia, new THREE.PlaneGeometry(3, 18), new THREE.MeshStandardMaterial({ map: jalan, roughness: 0.95 }), 0, 0.012, rz + 9.5).rotation.x = -Math.PI / 2

    const kayu = new THREE.MeshStandardMaterial({ map: tekstur('#8b5a30', ['#a9713f', '#5e3a1c'], 1, true), roughness: 0.75 })
    function pondok(x: number, z: number, atap: string, nama: string) {
      const g = new THREE.Group()
      g.position.set(x, 0, z)
      g.lookAt(0, 0, z * 0.5)
      pasang(g, kotak(3.4, 0.2, 2.6), kayu, 0, 0.1, 0)
      pasang(g, kotak(3, 2.2, 0.15), kayu, 0, 1.3, -1)
      for (const sx of [-1.5, 1.5]) for (const sz of [-1, 1]) pasang(g, tabung(0.09, 0.09, 2.6), kayu, sx, 1.4, sz)
      for (const s of [-1, 1]) pasang(g, kotak(3.9, 0.12, 1.75), atap, 0, 2.95, s * 0.75).rotation.x = s * 0.42
      pasang(g, kotak(2.6, 0.9, 0.5), kayu, 0, 0.65, 0.9)
      const p = papanNama(nama, 3)
      p.position.set(0, 3.9, 0)
      g.add(p)
      dunia.add(g)
      halang.push({ x, z, r: 1.9 })
      return g
    }
    const atap = lv === 1 ? '#8c7a45' : lv < 4 ? '#8e3b2a' : '#1f5c63'
    pos = {
      toko: new THREE.Vector3(-(rx + 4.6), 0, 1),
      loket: new THREE.Vector3(5, 0, rz + 4.2),
      timbang: new THREE.Vector3(-5, 0, rz + 4.2),
      kantor: new THREE.Vector3(rx + 4.6, 0, 1),
    }
    const toko = pondok(pos.toko.x, pos.toko.z, atap, 'TOKO IKAN')
    for (let i = 0; i < 3; i++) {
      pasang(toko, tabung(0.38, 0.32, 0.55, 16), '#2767a8', -0.9 + i * 0.9, 0.45, 1.7)
      pasang(toko, new THREE.CircleGeometry(0.33, 16), bahan('#1c3a44', 0.1, 0.3), -0.9 + i * 0.9, 0.73, 1.7).rotation.x = -Math.PI / 2
    }
    pondok(pos.loket.x, pos.loket.z, atap, 'LOKET TIKET')
    pondok(pos.kantor.x, pos.kantor.z, atap, 'PAPAN PERLUASAN')

    // Meja timbangan gantung: keranjang, jarum, dan angka.
    const tim = pondok(pos.timbang.x, pos.timbang.z, atap, 'TIMBANGAN')
    pasang(tim, kotak(1.1, 0.16, 0.9), bahan('#c7ccd1', 0.25, 0.8), 0, 1.18, 1.25)
    keranjang = new THREE.Group()
    keranjang.position.set(0, 1.45, 1.25)
    tim.add(keranjang)
    pasang(keranjang, tabung(0.42, 0.3, 0.36, 14), '#2f6f46')
    for (let i = 0; i < 6; i++) pasang(keranjang, new THREE.SphereGeometry(0.12, 10, 8), bahan('#3a3f38', 0.35), Math.cos(i) * 0.18, 0.16 + (i % 2) * 0.06, Math.sin(i) * 0.18).scale.z = 2
    angka = teksHidup(1.7)
    angka.s.position.set(0, 2.35, 1.25)
    tim.add(angka.s)

    // Gerbang berisi nama sesuai level.
    gerbang = new THREE.Group()
    dunia.add(gerbang)
    for (const s of [-1.9, 1.9]) {
      pasang(gerbang, tabung(0.16, 0.2, 3.4), lv < 3 ? kayu : bahan('#c9c2b2'), s, 1.7, rz + 15)
      halang.push({ x: s, z: rz + 15, r: 0.3 })
    }
    pasang(gerbang, kotak(4.4, 0.35, 0.3), kayu, 0, 3.4, rz + 15)
    const judul = papanNama(NAMA_LEVEL[lv - 1].toUpperCase(), 4.6, lv < 5 ? '#3b2414' : '#5a1220')
    judul.position.set(0, 4.2, rz + 15)
    gerbang.add(judul)
    // Palang gerbang turun saat tutup.
    palang = new THREE.Group()
    palang.position.set(-1.9, 1.1, rz + 15)
    for (let i = 0; i < 8; i++) pasang(palang, kotak(0.48, 0.16, 0.12), i % 2 ? '#f4f1ea' : '#c0392b', 0.24 + i * 0.48, 0, 0)
    gerbang.add(palang)
    status = teksHidup(2.6)
    status.s.position.set(0, 2.7, rz + 15)
    gerbang.add(status.s)

    // Pohon, di luar area main.
    const batang = bahan('#6b4a2c', 1), daun = ['#3f6b2a', '#55823a', '#2f5a2c'].map((c) => bahan(c, 1))
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2, d = 19 + r() * 16, x = Math.cos(a) * d, z = Math.sin(a) * d
      if (Math.abs(x) < 4 && z > 0) continue
      const t = 2.2 + r() * 2
      pasang(dunia, tabung(0.14, 0.28, t, 7), batang, x, t / 2, z)
      for (let j = 0; j < 4; j++) pasang(dunia, new THREE.IcosahedronGeometry(0.9 + r() * 0.7, 1), daun[i % 3], x + r() * 1.4 - 0.7, t + r() * 1.2, z + r() * 1.4 - 0.7)
    }
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2, k = 1.5 + r() * 1.4
      const x = Math.cos(a) * rx * k, z = Math.sin(a) * rz * k
      if (Math.abs(x) < 2 && z > 0) continue
      pasang(dunia, new THREE.ConeGeometry(0.09, 0.18 + r() * 0.2, 4), daun[i % 3], x, 0.1, z).castShadow = false
    }

    // Lv 2+: dermaga, bangku, dan pagar.
    if (lv >= 2) {
      pasang(dunia, kotak(2.4, 0.14, 2.6), kayu, 0, 0.08, -rz + 0.9)
      for (const x of [-1, 1]) pasang(dunia, tabung(0.1, 0.1, 1.2), kayu, x, -0.35, -rz + 2)
      for (let x = -18; x <= 18; x += 1.5) {
        pasang(dunia, kotak(0.14, 1, 0.14), kayu, x, 0.5, -17)
        pasang(dunia, kotak(1.5, 0.1, 0.07), kayu, x + 0.75, 0.8, -17)
      }
      for (const s of [-1, 1]) {
        const x = s * (rx * 0.55), z = -rz - 3
        pasang(dunia, kotak(2, 0.12, 0.6), kayu, x, 0.5, z)
        pasang(dunia, kotak(2, 0.5, 0.1), kayu, x, 0.9, z - 0.28)
        halang.push({ x, z, r: 1.1 })
      }
    }
    // Lv 3+: lampu taman dan gazebo.
    if (lv >= 3) {
      const nyala = new THREE.MeshStandardMaterial({ color: '#fff2c4', emissive: '#ffcf6b', emissiveIntensity: 1.6 })
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2, x = Math.cos(a) * (rx + 2.6), z = Math.sin(a) * (rz + 2.6)
        pasang(dunia, tabung(0.05, 0.08, 2.4), bahan('#2d2f33', 0.4, 0.7), x, 1.2, z)
        pasang(dunia, new THREE.SphereGeometry(0.17, 12, 10), nyala, x, 2.5, z)
        halang.push({ x, z, r: 0.2 })
      }
      const gx = -(rx + 3), gz = -(rz + 3)
      pasang(dunia, tabung(2, 2.1, 0.25, 6), kayu, gx, 0.12, gz)
      for (let i = 0; i < 6; i++) pasang(dunia, tabung(0.08, 0.08, 2.4), kayu, gx + Math.cos(i * 1.047) * 1.7, 1.4, gz + Math.sin(i * 1.047) * 1.7)
      pasang(dunia, new THREE.ConeGeometry(2.6, 1.3, 6), atap, gx, 3.2, gz)
      halang.push({ x: gx, z: gz, r: 2.1 })
    }
    // Lv 4+: warung makan berpayung dan umbul-umbul.
    if (lv >= 4) {
      const wx = rx + 3.5, wz = -(rz + 3)
      for (let i = 0; i < 3; i++) {
        const x = wx + (i - 1) * 2.3, z = wz - (i % 2) * 1.2
        pasang(dunia, tabung(0.55, 0.55, 0.08), kayu, x, 0.8, z)
        pasang(dunia, tabung(0.04, 0.04, 2.3), '#dddddd', x, 1.15, z)
        pasang(dunia, new THREE.ConeGeometry(1.1, 0.5, 8), ['#b5342c', '#e0b23c', '#2c7a8c'][i], x, 2.4, z)
        halang.push({ x, z, r: 0.7 })
      }
      for (let i = 0; i < 10; i++) {
        const x = (i % 2 ? 1 : -1) * 2.2, z = rz + 2.5 + Math.floor(i / 2) * 1.8
        pasang(dunia, tabung(0.03, 0.03, 2.8), '#e8e0d0', x, 1.4, z)
        pasang(dunia, kotak(0.04, 1.2, 0.45), ['#c0392b', '#f1c40f', '#1e8449'][i % 3], x, 2.1, z + 0.24)
      }
    }
    // Lv 5: air mancur di tengah dan lampu gantung.
    if (lv >= 5) {
      const emas = bahan('#d8b24a', 0.3, 0.8)
      pasang(dunia, tabung(0.9, 1.1, 0.6, 20), '#cfc8b8', 0, 0, 0)
      pasang(dunia, tabung(0.12, 0.25, 1.4), emas, 0, 0.9, 0)
      pasang(dunia, new THREE.SphereGeometry(0.28, 20, 16), emas, 0, 1.75, 0)
      for (let i = 0; i < 60; i++) {
        const t = i / 59, x = -rx - 2.6 + t * (rx * 2 + 5.2)
        const warna = ['#ff5d5d', '#ffd65d', '#6dd3ff', '#8cff8a'][i % 4]
        pasang(dunia, new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ color: warna, emissive: warna, emissiveIntensity: 1.4 }), x, 4 - Math.sin(t * Math.PI) * 1, -rz - 1.5)
      }
      for (const s of [-1, 1]) pasang(dunia, tabung(0.1, 0.1, 4.2), emas, s * (rx + 2.6), 2.1, -rz - 1.5)
    }
  }

  const pemain = manusia('#d9542b', '#27364f', 'kupluk')
  scene.add(pemain.g)

  // NPC: berjalan dari gerbang ke kursi, memancing, lalu pulang.
  const BAJU = ['#3d6fb0', '#8a4f9e', '#2f8a5a', '#c9a227', '#b0413e', '#40808f']
  const tali = new THREE.LineBasicMaterial({ color: '#e8eef2', transparent: true, opacity: 0.7 })
  const tamu = Array.from({ length: 12 }, (_, i) => {
    const m = manusia(BAJU[i % 6], i % 2 ? '#33302b' : '#2c3b55', i % 3 ? 'caping' : 'rambut')
    const joran = new THREE.Group()
    joran.position.set(0.2, 0.85, 0.35)
    pasang(joran, tabung(0.012, 0.035, 2.4, 6), bahan('#1c1c1c', 0.3, 0.5), 0, 1.2, 0)
    m.g.add(joran)
    const pelampung = pasang(scene, new THREE.SphereGeometry(0.1, 10, 8), '#e8402c')
    const senar = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), tali)
    senar.frustumCulled = false
    const kursi = pasang(scene, tabung(0.26, 0.22, 0.5), '#2b6cb0')
    scene.add(m.g, senar)
    // Kursi tersebar, urutannya diloncat; sisi gerbang dikosongkan.
    const sudut = Math.PI / 2 + 0.45 + (((i * 5) % 12) / 11) * (Math.PI * 2 - 0.9)
    const balon = teksHidup(2.3)
    scene.add(balon.s)
    const wadah = new THREE.Group()
    wadah.position.set(0, 0.95, 0.38)
    pasang(wadah, tabung(0.2, 0.15, 0.22), '#2f6f46')
    m.g.add(wadah)
    return { m, joran, pelampung, senar, kursi, sudut, balon, wadah, id: 0, ekor: 0, angkat: -9, ucap: '', ucapT: -9 }
  })

  /** Melangkah ke tujuan tanpa memotong kolam. Mengembalikan true bila masih berjalan. */
  function jalanKe(o: THREE.Object3D, x: number, z: number, dt: number) {
    const p = o.position
    if (Math.hypot(x - p.x, z - p.z) < 0.08) return false
    const ax = rx + 1.7, az = rz + 1.7
    let tx = x, tz = z
    // Bila garis lurus melewati air, susuri tepi kolam dulu.
    let potong = false
    for (let k = 1; k < 10 && !potong; k++) potong = Math.hypot((p.x + ((x - p.x) * k) / 10) / (rx + 0.7), (p.z + ((z - p.z) * k) / 10) / (rz + 0.7)) < 1
    if (potong) {
      const a = Math.atan2(p.z / az, p.x / ax), b = Math.atan2(z / az, x / ax)
      const beda = Math.atan2(Math.sin(b - a), Math.cos(b - a))
      const c = a + Math.sign(beda) * Math.min(Math.abs(beda), 0.3)
      tx = Math.cos(c) * ax; tz = Math.sin(c) * az
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), s = Math.min(d, dt * 3.6)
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
  pemain.g.position.set(0, 0, rz + 7)
  pemain.g.rotation.y = Math.PI

  // Kamera orang ketiga: geser layar untuk memutar.
  let yaw = 0, tinggi = 0.52, seret: { id: number; x: number; y: number } | undefined
  const kanvas = gl.domElement
  kanvas.style.touchAction = 'none'
  kanvas.onpointerdown = (e) => { seret = { id: e.pointerId, x: e.clientX, y: e.clientY }; kanvas.setPointerCapture(e.pointerId) }
  kanvas.onpointermove = (e) => {
    if (seret?.id !== e.pointerId) return
    yaw -= (e.clientX - seret.x) * 0.006
    tinggi = THREE.MathUtils.clamp(tinggi + (e.clientY - seret.y) * 0.004, 0.15, 1.1)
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

    // Selama buka, hari berjalan dari pagi ke sore lalu kembali (5 menit sekali putar).
    const hari = u.buka ? Math.round((1 - Math.abs(((u.detik % 300) / 150) - 1)) * 100) / 100 : 0
    if (Math.abs(hari - matahari) > 0.001) {
      matahari = hari
      arahSurya.setFromSphericalCoords(1, THREE.MathUtils.degToRad(48 + hari * 36), THREE.MathUtils.degToRad(35 - hari * 90))
      lu.sunPosition.value.copy(arahSurya)
      air!.material.uniforms.sunDirection.value.copy(arahSurya)
      sun.position.copy(arahSurya).multiplyScalar(40)
      sun.color.set('#fff0d4').lerp(new THREE.Color('#ff9d52'), hari)
    }
    air!.material.uniforms.time.value = t * 0.35

    // Gerak pemain relatif terhadap arah kamera.
    let ix = kendali.x + Number(tekan.has('KeyD') || tekan.has('ArrowRight')) - Number(tekan.has('KeyA') || tekan.has('ArrowLeft'))
    let iy = kendali.y + Number(tekan.has('KeyS') || tekan.has('ArrowDown')) - Number(tekan.has('KeyW') || tekan.has('ArrowUp'))
    const laju = Math.min(1, Math.hypot(ix, iy))
    const p = pemain.g.position
    if (laju > 0.08) {
      const arah = Math.atan2(ix, iy) + yaw
      ix = Math.sin(arah); iy = Math.cos(arah)
      p.x = THREE.MathUtils.clamp(p.x + ix * laju * 5 * dt, -19, 19)
      p.z = THREE.MathUtils.clamp(p.z + iy * laju * 5 * dt, -16, rz + 12)
      let beda = arah - pemain.g.rotation.y
      beda = Math.atan2(Math.sin(beda), Math.cos(beda))
      pemain.g.rotation.y += beda * Math.min(1, dt * 12)
      fase += dt * 9 * laju
    }
    // Tidak bisa masuk kolam atau menembus bangunan.
    const e = Math.hypot(p.x / (rx + 0.55), p.z / (rz + 0.55))
    if (e < 1 && e > 0) { p.x /= e; p.z /= e }
    for (const h of halang) {
      const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz), min = h.r + 0.3
      if (d < min && d > 0) { p.x = h.x + (dx / d) * min; p.z = h.z + (dz / d) * min }
    }
    gayaJalan(pemain, fase, laju > 0.08)

    let ada: Tempat | null = null
    for (const k of Object.keys(pos) as Tempat[]) if (p.distanceTo(pos[k]) < 3.6) ada = k
    if (ada !== terakhir) { terakhir = ada; dekat(ada) }

    status.isi(u.buka ? 'BUKA' : 'TUTUP', u.buka ? '#1f7a3f' : '#a32b22', '#ffffff')
    palang.rotation.z = THREE.MathUtils.lerp(palang.rotation.z, u.buka ? Math.PI / 2 : 0, Math.min(1, dt * 4))

    const antre = (ke: Tamu['ke'][]) => u.tamu.filter((q) => ke.includes(q.ke))
    const diLoket = antre(['antre']), diTimbang = [...antre(['timbang']), ...antre(['antre_timbang'])]
    const ditimbang = diTimbang[0]?.ke === 'timbang' ? diTimbang[0] : undefined
    keranjang.visible = !!ditimbang
    angka.isi(ditimbang ? `${ons(ditimbang.ikan.slice(0, ditimbang.ditimbang).reduce((a, b) => a + b, 0)).toFixed(1)} kg` : '0.0 kg', '#10261a', '#7dff9b')
    keranjang.position.y = 1.45 - Math.min(0.14, (ditimbang?.ditimbang ?? 0) * 0.012)

    tamu.forEach((o, i) => {
      const q = u.tamu.find((x) => x.slot === i)
      const sx = Math.cos(o.sudut) * (rx + 1), sz = Math.sin(o.sudut) * (rz + 1)
      o.kursi.position.set(sx, 0.25, sz)
      o.kursi.visible = i < u.level * 2 + 2
      o.m.g.visible = !!q
      o.joran.visible = o.pelampung.visible = o.senar.visible = o.wadah.visible = false
      if (!q) { o.id = 0; o.balon.isi(''); return }
      const g = o.m.g
      let tx = sx, tz = sz
      if (q.ke === 'datang' || q.ke === 'antre') {
        const n = Math.max(0, q.ke === 'antre' ? diLoket.indexOf(q) : diLoket.length)
        tx = 3; tz = rz + 5.4 + n * 0.85
      } else if (q.ke === 'ke_timbang' || q.ke === 'antre_timbang' || q.ke === 'timbang') {
        const n = q.ke === 'ke_timbang' ? diTimbang.length : diTimbang.indexOf(q)
        tx = -3; tz = rz + 5.4 + n * 0.85
      } else if (q.ke === 'pulang') { tx = 0.6; tz = rz + 18 }
      if (o.id !== q.id) {
        // Tamu baru muncul di gerbang; tamu dari simpanan langsung di tempatnya.
        o.id = q.id; o.ekor = q.ikan.length; o.ucap = ''
        if (!dimuat || q.ke !== 'datang') g.position.set(tx, 0, tz)
        else g.position.set(-0.6, 0, rz + 18)
      }
      const jalan = jalanKe(g, tx, tz, Math.min(delta, 0.25))
      if (q.ucap && q.ucap !== o.ucap) o.ucapT = t
      o.ucap = q.ucap
      if (t - o.ucapT > 2.5) o.balon.isi('')
      else if (q.ucap) o.balon.isi(q.ucap)
      o.balon.s.position.set(g.position.x, 2.6, g.position.z)
      o.wadah.visible = q.ikan.length > 0 && q.ke !== 'mancing' && q.ke !== 'timbang' && q.ke !== 'pulang'
      if (jalan) { gayaJalan(o.m, t * 8 + i, true); return }
      if (q.ke !== 'mancing') {
        gayaJalan(o.m, 0, false)
        g.rotation.y = q.ke === 'pulang' ? 0 : Math.atan2((tx < 0 ? -5 : 5) - tx, rz + 4.2 - tz)
        return
      }
      o.joran.visible = o.pelampung.visible = o.senar.visible = true
      g.position.set(sx, 0, sz)
      g.rotation.y = Math.atan2(-sx, -sz)
      o.pelampung.position.set(Math.cos(o.sudut) * rx * 0.6, -0.14 + Math.sin(t * 2.4 + i) * 0.035, Math.sin(o.sudut) * rz * 0.6)
      if (q.ikan.length > o.ekor) {
        o.angkat = t
        lompatan = { t, dari: o.pelampung.position.clone(), ke: new THREE.Vector3(sx, 1.2, sz) }
      }
      o.ekor = q.ikan.length
      const angkat = Math.max(0, 1 - (t - o.angkat) / 1)
      gayaDuduk(o.m, angkat)
      o.joran.rotation.x = 1.05 - angkat * 0.8
      g.updateMatrixWorld(true)
      const garis = o.senar.geometry.getAttribute('position') as THREE.BufferAttribute
      const ujung = o.joran.localToWorld(new THREE.Vector3(0, 2.4, 0))
      garis.setXYZ(0, ujung.x, ujung.y, ujung.z)
      garis.setXYZ(1, o.pelampung.position.x, o.pelampung.position.y, o.pelampung.position.z)
      garis.needsUpdate = true
    })
    dimuat = true

    const isi = total(u.stok)
    ikan.forEach((f, i) => {
      f.visible = i < isi
      const a = t * (0.18 + (i % 5) * 0.05) * (i % 2 ? 1 : -1) + i * 2.4, k = 0.2 + (i % 7) * 0.1
      f.position.set(Math.cos(a) * rx * k, -0.3, Math.sin(a) * rz * k)
      f.rotation.y = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz) + (i % 2 ? 0 : Math.PI)
      f.scale.setScalar(0.8 + (i % 3) * 0.25)
    })
    const q = lompatan ? (t - lompatan.t) / 0.9 : 2
    lompat.visible = q <= 1
    if (lompatan && q <= 1) {
      lompat.position.lerpVectors(lompatan.dari, lompatan.ke, q).y += Math.sin(q * Math.PI) * 2
      lompat.rotation.set(-1.2 + q * 2.4, Math.atan2(lompatan.ke.x - lompatan.dari.x, lompatan.ke.z - lompatan.dari.z), 0)
      lompat.scale.setScalar(1.5)
    }

    const jarak = cam.aspect < 0.8 ? 9 : 7.5
    lihat.set(p.x, 1.5, p.z)
    tuju.set(p.x + Math.sin(yaw) * Math.cos(tinggi) * jarak, 1.5 + Math.sin(tinggi) * jarak, p.z + Math.cos(yaw) * Math.cos(tinggi) * jarak)
    cam.position.lerp(tuju, Math.min(1, dt * 8))
    cam.lookAt(lihat)
    // Gerbang disembunyikan bila menghalangi kamera.
    gerbang.visible = cam.position.z < rz + 14
    gl.render(scene, cam)
  })

  return () => {
    gl.setAnimationLoop(null)
    pantau.disconnect()
    removeEventListener('keydown', turun); removeEventListener('keyup', naik); removeEventListener('blur', lepas)
    buang(scene)
    normal.dispose()
    gl.dispose()
    gl.forceContextLoss()
    gl.domElement.remove()
  }
}
