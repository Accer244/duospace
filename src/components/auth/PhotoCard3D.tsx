import { useEffect, useRef } from 'react'
import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
  type Texture,
} from 'three'

interface Props {
  /** Alamat foto; harus satu asal dengan situs, data URL, atau mengirim header CORS. */
  photo: string
  /** Dipanggil sekali, setelah bingkai pertama tergambar. */
  onReady: () => void
  /** Dipanggil bila WebGL atau foto tidak bisa dipakai; pemanggil kembali ke foto statis. */
  onFail: () => void
}

// Ukuran dunia: tinggi foto 1. Rasio foto dibatasi agar kartu tidak terlalu pipih atau tinggi.
const ASPECT_MIN = 0.78
const ASPECT_MAX = 1.4
const MARGIN = 0.08
const MARGIN_BOTTOM = 0.26
const THICKNESS = 0.035
const FOV = 30
const FIT = 1.32 // ruang kosong di sekeliling kartu, memberi tempat untuk kemiringan
const PAPER = 0xf6f2ea

/** Bayangan lembut di belakang kartu (gradasi radial), tanpa shadow map. */
function shadowTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  if (g) {
    const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64)
    grad.addColorStop(0, 'rgba(0,0,0,0.5)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
  }
  return new CanvasTexture(c)
}

/**
 * Foto sebagai kartu cetak tipis yang miring halus mengikuti kursor (mouse) atau bergoyang pelan sendiri.
 * Hanya hiasan: canvas disembunyikan dari pembaca layar dan tidak menangkap sentuhan.
 * Three.js dimuat terpisah (React.lazy) hanya di halaman masuk.
 */
export default function PhotoCard3D({ photo, onReady, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null)
  // Pemanggil boleh membuat fungsi baru tiap render; efek di bawah hanya bergantung pada foto.
  const callbacks = useRef({ onReady, onFail })
  useEffect(() => {
    callbacks.current = { onReady, onFail }
  })

  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    } catch {
      callbacks.current.onFail()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x000000, 0)
    const canvas = renderer.domElement
    canvas.style.cssText = 'display:block;width:100%;height:100%;opacity:0;transition:opacity 600ms ease'
    el.appendChild(canvas)

    const scene = new Scene()
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 50)
    scene.add(new AmbientLight(0xffffff, 1.6))
    const key = new DirectionalLight(0xffffff, 1.4)
    key.position.set(-2, 3, 4)
    scene.add(key)

    const disposables: { dispose: () => void }[] = []
    const track = <T extends { dispose: () => void }>(d: T): T => (disposables.push(d), d)

    const card = new Group()
    scene.add(card)
    const shadow = new Mesh(
      track(new PlaneGeometry(1, 1)),
      track(new MeshBasicMaterial({ map: track(shadowTexture()), transparent: true, depthWrite: false })),
    )
    shadow.position.z = -0.3
    scene.add(shadow)

    let cardW = 1
    let cardH = 1
    const fit = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (w === 0 || h === 0) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      const half = 2 * Math.tan((FOV * Math.PI) / 360)
      camera.position.z = Math.max((cardH * FIT) / half, (cardW * FIT) / (half * camera.aspect))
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
    const frame = (ms: number) => {
      raf = requestAnimationFrame(frame)
      const t = ms / 1000
      now.x += (target.x - now.x) * 0.06
      now.y += (target.y - now.y) * 0.06
      const ry = now.x * 0.36 + Math.sin(t * 0.5) * 0.07
      const rx = now.y * 0.22 + Math.sin(t * 0.4 + 1) * 0.04
      card.rotation.set(rx, ry, 0)
      card.position.y = Math.sin(t * 0.7) * 0.02
      shadow.position.set(-ry * 0.3, card.position.y - 0.1 - rx * 0.2, -0.3)
      renderer.render(scene, camera)
      if (first) {
        first = false
        canvas.style.opacity = '1'
        callbacks.current.onReady()
      }
    }
    const sync = () => {
      const run = alive && visible && !document.hidden
      if (run && raf === 0) raf = requestAnimationFrame(frame)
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

    let tex: Texture | null = null
    const loader = new TextureLoader()
    loader.setCrossOrigin('anonymous')
    loader.load(
      photo,
      (loaded) => {
        if (!alive) {
          loaded.dispose()
          return
        }
        tex = track(loaded)
        tex.colorSpace = SRGBColorSpace
        tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())

        const img = tex.image as { width: number; height: number }
        const real = img.width / img.height
        const aspect = Math.min(ASPECT_MAX, Math.max(ASPECT_MIN, real))
        // Potong bagian foto yang berlebih (cover), fokus vertikal di 35% dari atas seperti foto statis.
        if (real > aspect) {
          tex.repeat.x = aspect / real
          tex.offset.x = (1 - tex.repeat.x) / 2
        } else {
          tex.repeat.y = real / aspect
          tex.offset.y = (1 - tex.repeat.y) * 0.65
        }

        const pw = aspect
        cardW = pw + MARGIN * 2
        cardH = 1 + MARGIN + MARGIN_BOTTOM
        const paper = new Mesh(
          track(new BoxGeometry(cardW, cardH, THICKNESS)),
          track(new MeshStandardMaterial({ color: PAPER, emissive: PAPER, emissiveIntensity: 0.5, roughness: 0.9 })),
        )
        const photoMesh = new Mesh(track(new PlaneGeometry(pw, 1)), track(new MeshBasicMaterial({ map: tex })))
        photoMesh.position.set(0, cardH / 2 - MARGIN - 0.5, THICKNESS / 2 + 0.001)
        card.add(paper, photoMesh)
        shadow.scale.set(cardW * 1.5, cardH * 1.5, 1)
        fit()
        sync()
      },
      undefined,
      () => {
        if (alive) callbacks.current.onFail()
      },
    )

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
  }, [photo])

  return <div ref={host} aria-hidden="true" className="pointer-events-none size-full" />
}
