import { useEffect, useRef } from 'react'
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
  WebGLRenderer,
} from 'three'

interface Props {
  /** Alamat foto (terbaru dulu). Harus satu asal dengan situs, data URL, atau mengirim header CORS. */
  photos: string[]
  /** Spanduk kecil di HP: galaksi bergeser ke kanan dan kartu foto lebih besar relatif terhadap galaksi. */
  compact: boolean
  /** Dipanggil sekali, setelah bingkai pertama tergambar. */
  onReady: () => void
  /** Dipanggil bila WebGL atau semua foto tidak bisa dipakai; pemanggil kembali ke foto statis. */
  onFail: () => void
}

const FOV = 38
const RADIUS = 3 // jari-jari galaksi (satuan dunia)
const ARMS = 3
const TILT = 0.95 // sudut pandang miring (rad); 0 = dari samping, π/2 = dari atas
const SPIN = 0.07 // rad per detik
const INNER = '#f1e9ff'
const OUTER = '#5b7cfa'
const MAX_PHOTOS = 8
const TEX = 384 // sisi tekstur foto (px); foto asli diperkecil agar hemat memori

/** Titik lembut (gradasi radial) agar partikel bulat dan berpendar, bukan kotak. */
function softDot(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.25, 'rgba(255,255,255,0.55)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)
  }
  return new CanvasTexture(c)
}

/** Galaksi spiral: lengan memutar, padat di tengah, warna dari lavender terang ke biru. */
function galaxyPoints(count: number, dot: CanvasTexture) {
  const pos = new Float32Array(count * 3)
  const col = new Float32Array(count * 3)
  const inner = new Color(INNER)
  const outer = new Color(OUTER)
  const c = new Color()
  for (let i = 0; i < count; i++) {
    const r = Math.pow(Math.random(), 1.45) * RADIUS
    const angle = ((i % ARMS) / ARMS) * Math.PI * 2 + r * 1.15
    const spread = (axis: number) => Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? 1 : -1) * 0.32 * r * axis
    pos[i * 3] = Math.cos(angle) * r + spread(1)
    pos[i * 3 + 1] = spread(0.35)
    pos[i * 3 + 2] = Math.sin(angle) * r + spread(1)
    c.copy(inner).lerp(outer, Math.min(1, r / RADIUS))
    col.set([c.r, c.g, c.b], i * 3)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new Float32BufferAttribute(col, 3))
  const mat = new PointsMaterial({
    size: 0.085,
    sizeAttenuation: true,
    vertexColors: true,
    map: dot,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  })
  return { points: new Points(geo, mat), geo, mat }
}

/** Bintang jauh di latar belakang. */
function starPoints(count: number, dot: CanvasTexture) {
  const pos = new Float32Array(count * 3)
  const v = new Vector3()
  for (let i = 0; i < count; i++) {
    v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(18 + Math.random() * 22)
    pos.set([v.x, v.y, v.z], i * 3)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  const mat = new PointsMaterial({ size: 0.12, color: 0xdfe6ff, map: dot, transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending })
  return { points: new Points(geo, mat), geo, mat }
}

/** Muat foto, potong persegi (fokus 35% dari atas seperti foto statis), perkecil ke TEX px. */
function loadSquare(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const w = img.naturalWidth
      const h = img.naturalHeight
      const s = Math.min(w, h)
      const c = document.createElement('canvas')
      c.width = c.height = TEX
      const g = c.getContext('2d')
      if (!g || s === 0) return reject(new Error('canvas'))
      g.drawImage(img, (w - s) / 2, (h - s) * 0.35, s, s, 0, 0, TEX, TEX)
      resolve(c)
    }
    img.onerror = () => reject(new Error('foto'))
    img.src = url
  })
}

/**
 * Galaksi spiral yang berputar pelan, dengan foto-foto sebagai kartu cetak yang mengorbit di dalamnya.
 * Miring mengikuti kursor (mouse). Hanya hiasan: canvas disembunyikan dari pembaca layar dan tidak menangkap sentuhan.
 * Three.js dimuat terpisah (React.lazy) hanya di halaman masuk.
 */
export default function GalaxyScene({ photos, compact, onReady, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null)
  // Pemanggil boleh membuat fungsi baru tiap render; efek di bawah hanya bergantung pada daftar foto dan mode.
  const callbacks = useRef({ onReady, onFail })
  useEffect(() => {
    callbacks.current = { onReady, onFail }
  })
  const photoKey = photos.join('\n')

  useEffect(() => {
    const el = host.current
    if (!el) return
    const urls = [...new Set(photoKey.split('\n').filter(Boolean))].slice(0, MAX_PHOTOS)
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    } catch {
      callbacks.current.onFail()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    renderer.setClearColor(0x000000, 0)
    const canvas = renderer.domElement
    canvas.style.cssText = 'display:block;width:100%;height:100%;opacity:0;transition:opacity 700ms ease'
    el.appendChild(canvas)

    const disposables: { dispose: () => void }[] = []
    const track = <T extends { dispose: () => void }>(d: T): T => (disposables.push(d), d)

    const scene = new Scene()
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 100)
    const dot = track(softDot())

    // root (posisi di layar) > tilt (sudut pandang, ikut kursor) > spin (berputar) > galaksi dan kartu
    const root = new Group()
    const tilt = new Group()
    const spin = new Group()
    root.add(tilt)
    tilt.add(spin)
    scene.add(root)

    const lowEnd = (navigator.hardwareConcurrency ?? 8) <= 4
    const count = Math.round((compact ? 7000 : 16000) * (lowEnd ? 0.6 : 1))
    const galaxy = galaxyPoints(count, dot)
    track(galaxy.geo)
    track(galaxy.mat)
    spin.add(galaxy.points)
    const stars = starPoints(compact ? 250 : 500, dot)
    track(stars.geo)
    track(stars.mat)
    scene.add(stars.points)

    const glow = new Sprite(track(new SpriteMaterial({ map: dot, color: 0xc9b8ff, opacity: 0.6, transparent: true, depthWrite: false, blending: AdditiveBlending })))
    glow.scale.setScalar(2.6)
    spin.add(glow)

    const cardSize = compact ? 0.62 : 0.52
    const fit = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (w === 0 || h === 0) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      const half = 2 * Math.tan((FOV * Math.PI) / 360)
      // Muat lebar galaksi; tinggi boleh terpotong sedikit di spanduk.
      const needW = (RADIUS * 2 * 0.95) / (half * camera.aspect)
      const needH = (RADIUS * 2 * Math.sin(TILT) * (compact ? 0.62 : 0.95) + cardSize) / half
      const d = Math.max(needW, needH)
      camera.position.z = d
      const visH = half * d
      root.position.set(compact ? visH * camera.aspect * 0.2 : 0, compact ? 0 : visH * 0.07, 0)
      // Titik di spanduk kecil diperbesar agar tetap terlihat.
      galaxy.mat.size = 0.085 * Math.min(2.6, Math.max(1, 700 / h))
    }

    // Kartu foto: bingkai putih di bawah foto persegi; selalu menghadap kamera meski galaksi berputar.
    const m = cardSize * 0.1
    const mb = cardSize * 0.32
    const paperGeo = track(new PlaneGeometry(cardSize + m * 2, cardSize + m + mb))
    const photoGeo = track(new PlaneGeometry(cardSize, cardSize))
    const paperMat = track(new MeshBasicMaterial({ color: 0xf6f2ea }))
    interface Card {
      mesh: Group
      roll: Quaternion
      born: number
    }
    const cards: Card[] = []
    const addCards = (maps: CanvasTexture[]) => {
      const k = compact ? 4 : 8
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2 + Math.random() * 0.5
        const r = 1.0 + (i % 3) * 0.75 + Math.random() * 0.25
        const g = new Group()
        const paper = new Mesh(paperGeo, paperMat)
        const photoMat = track(new MeshBasicMaterial({ map: maps[i % maps.length] }))
        const photo = new Mesh(photoGeo, photoMat)
        photo.position.set(0, (mb - m) / 2, 0.002)
        g.add(paper, photo)
        g.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 0.25, Math.sin(a) * r)
        g.scale.setScalar(0.001)
        spin.add(g)
        cards.push({ mesh: g, roll: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (Math.random() - 0.5) * 0.3), born: performance.now() + i * 140 })
      }
    }

    // Arah kemiringan: target mengikuti kursor, nilai sekarang mengejar target dengan peredaman.
    const target = { x: 0, y: 0 }
    const now = { x: 0, y: 0 }
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      target.x = (e.clientX / window.innerWidth) * 2 - 1
      target.y = (e.clientY / window.innerHeight) * 2 - 1
    }
    const onLeave = () => {
      target.x = target.y = 0
    }
    window.addEventListener('pointermove', onPointer, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)

    let raf = 0
    let visible = true
    let alive = true
    let first = true
    let last = 0
    const wq = new Quaternion()
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame)
      const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0
      last = ms
      now.x += (target.x - now.x) * 0.06
      now.y += (target.y - now.y) * 0.06
      tilt.rotation.x = TILT + now.y * 0.16
      tilt.rotation.z = -now.x * 0.2
      spin.rotation.y += dt * SPIN
      stars.points.rotation.y += dt * 0.004
      spin.getWorldQuaternion(wq).invert()
      for (const c of cards) {
        c.mesh.quaternion.copy(wq).multiply(c.roll)
        const p = Math.min(1, Math.max(0, (ms - c.born) / 700))
        c.mesh.scale.setScalar(Math.max(0.001, 1 - Math.pow(1 - p, 3)))
      }
      renderer.render(scene, camera)
      if (first) {
        first = false
        canvas.style.opacity = '1'
        callbacks.current.onReady()
      }
    }
    const sync = () => {
      const run = alive && visible && !document.hidden
      if (run && raf === 0) {
        last = 0
        raf = requestAnimationFrame(frame)
      }
      if (!run && raf !== 0) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting)
      sync()
    })
    io.observe(el)
    document.addEventListener('visibilitychange', sync)
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    fit()
    sync()

    // Foto dimuat sambil galaksi sudah berputar; kartu muncul membesar satu per satu setelah siap.
    void Promise.allSettled(urls.map(loadSquare)).then((res) => {
      if (!alive) return
      const maps: CanvasTexture[] = []
      for (const r of res) {
        if (r.status !== 'fulfilled') continue
        const t = track(new CanvasTexture(r.value))
        t.colorSpace = SRGBColorSpace
        t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
        maps.push(t)
      }
      if (maps.length === 0) callbacks.current.onFail()
      else addCards(maps)
    })

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      raf = 0
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pointermove', onPointer)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      disposables.forEach((d) => d.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }, [photoKey, compact])

  return <div ref={host} aria-hidden="true" className="pointer-events-none size-full" />
}
