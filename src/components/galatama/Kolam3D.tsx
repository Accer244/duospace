import { useEffect, useRef } from 'react'
import * as THREE from 'three'

/** Pemandangan kolam 3D. Hiasan saja: aturan permainan tetap di halaman. */
export function Kolam3D({ jumlah, ikan, tangkapan }: { jumlah: number; ikan: number; tangkapan: number }) {
  const box = useRef<HTMLDivElement>(null)
  const live = useRef({ jumlah, ikan, tangkapan })
  live.current = { jumlah, ikan, tangkapan }

  useEffect(() => {
    const el = box.current!
    let gl: THREE.WebGLRenderer
    try { gl = new THREE.WebGLRenderer({ antialias: true }) } catch { el.textContent = 'Tampilan 3D tidak didukung perangkat ini.'; return }
    gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    gl.shadowMap.enabled = true
    el.appendChild(gl.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#9fd8ff')
    scene.fog = new THREE.Fog('#9fd8ff', 18, 40)
    const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
    scene.add(new THREE.HemisphereLight('#ffffff', '#4b6b3a', 1.6))
    const sun = new THREE.DirectionalLight('#fff1d0', 1.8)
    sun.position.set(5, 9, 4)
    sun.castShadow = true
    scene.add(sun)

    const mat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true })
    function mesh(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, parent: THREE.Object3D = scene) {
      const m = new THREE.Mesh(geo, mat(color))
      m.position.set(x, y, z)
      m.castShadow = m.receiveShadow = true
      parent.add(m)
      return m
    }
    const kotak = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
    const bola = (r: number) => new THREE.SphereGeometry(r, 12, 10)
    const tabung = (a: number, b: number, h: number) => new THREE.CylinderGeometry(a, b, h, 10)

    // Tanah berlubang kolam, air, dan dermaga.
    const tanah = new THREE.Shape().absarc(0, 0, 30, 0, Math.PI * 2, false)
    tanah.holes.push(new THREE.Path().absellipse(0, 0, 6, 4.5, 0, Math.PI * 2, true, 0))
    mesh(new THREE.ShapeGeometry(tanah, 48), '#6fbf5a', 0, 0, 0).rotation.x = -Math.PI / 2
    const air = mesh(new THREE.PlaneGeometry(13, 10, 36, 28), '#2f8fd0', 0, -0.2, 0)
    air.rotation.x = -Math.PI / 2
    const titik = air.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < 6; i++) mesh(kotak(2.2, 0.15, 0.36), '#a9713f', 0, 0.12, 3.1 + i * 0.4)

    // Pohon di sekeliling kolam.
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * (0.75 + (i / 15) * 1.5), r = 8 + (i % 3)
      const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8
      mesh(tabung(0.15, 0.22, 1), '#8a5a32', x, 0.5, z)
      mesh(new THREE.ConeGeometry(0.9, 2 + (i % 2), 7), i % 2 ? '#2f7d4a' : '#3d9a52', x, 2, z)
    }

    // Pemancing NPC di sekeliling kolam, masing-masing dengan joran, senar, dan pelampung.
    const baju = ['#ff7eb6', '#ffab5e', '#8ef0a8', '#5b4aa0', '#ffe066', '#4db6e8']
    const putih = new THREE.LineBasicMaterial({ color: '#ffffff' })
    const tamu = Array.from({ length: 12 }, (_, i) => {
      // Urutan kursi diloncat supaya tamu tersebar.
      const a = (((i * 5) % 12) / 12) * Math.PI * 2 + 0.26
      const g = new THREE.Group()
      g.position.set(Math.cos(a) * 6.5, 0.2, Math.sin(a) * 5)
      g.lookAt(0, 0.2, 0)
      mesh(tabung(0.24, 0.32, 0.75), baju[i % baju.length], 0, 0.55, 0, g)
      mesh(bola(0.25), '#e8b58a', 0, 1.18, 0, g)
      mesh(new THREE.ConeGeometry(0.45, 0.26, 12), '#e6c35c', 0, 1.42, 0, g)
      for (const x of [-0.14, 0.14]) mesh(kotak(0.17, 0.17, 0.55), '#34406b', x, 0.15, 0.22, g)
      const joran = new THREE.Group()
      joran.position.set(0.25, 0.85, 0.2)
      joran.rotation.x = 0.9
      mesh(tabung(0.02, 0.05, 2.2), '#3b2a1a', 0, 1.1, 0, joran)
      g.add(joran)
      const pelampung = mesh(bola(0.14), '#ff4d4d', Math.cos(a) * 3.8, 0, Math.sin(a) * 2.8)
      scene.add(g)
      g.updateMatrixWorld(true)
      const ujung = joran.localToWorld(new THREE.Vector3(0, 2.2, 0))
      const senar = new THREE.Line(new THREE.BufferGeometry().setFromPoints([ujung, pelampung.position]), putih)
      scene.add(senar)
      return { g, pelampung, senar }
    })

    // Bayangan ikan yang berenang sesuai isi kolam.
    const bayang = Array.from({ length: 30 }, () => {
      const m = mesh(bola(0.16), '#173f66', 0, -0.1, 0)
      m.scale.set(1, 0.3, 2.2)
      return m
    })
    const lele = new THREE.Group()
    mesh(bola(0.4), '#4a4f63', 0, 0, 0, lele).scale.set(1, 0.75, 2)
    mesh(new THREE.ConeGeometry(0.34, 0.55, 4), '#4a4f63', 0, 0, -0.95, lele).rotation.x = Math.PI / 2
    for (const s of [-1, 1]) {
      mesh(bola(0.06), '#ffffff', s * 0.24, 0.14, 0.6, lele)
      mesh(tabung(0.012, 0.012, 0.6), '#22252f', s * 0.3, -0.05, 0.85, lele).rotation.z = s * 1.2
    }
    scene.add(lele)

    function ukur() {
      const w = el.clientWidth, h = el.clientHeight
      if (!w || !h) return
      gl.setSize(w, h)
      cam.aspect = w / h
      // Di layar sempit kamera dimundurkan supaya kolam tetap terlihat.
      const jauh = Math.max(1, 1.5 / cam.aspect)
      cam.position.set(3.5 * jauh, 5.5 * jauh, 10.5 * jauh)
      cam.lookAt(0, 0, 0.5)
      cam.updateProjectionMatrix()
    }
    const pantau = new ResizeObserver(ukur)
    pantau.observe(el)
    ukur()

    let hitung = live.current.tangkapan, lompat = -9
    gl.setAnimationLoop((ms) => {
      const t = ms / 1000
      const { jumlah: j, ikan: k, tangkapan: n } = live.current
      if (n > hitung) lompat = t
      hitung = n
      for (let i = 0; i < titik.count; i++) titik.setZ(i, Math.sin(titik.getX(i) * 1.6 + t * 1.8) * 0.05 + Math.cos(titik.getY(i) * 2 + t * 1.3) * 0.05)
      titik.needsUpdate = true
      tamu.forEach((o, i) => {
        o.g.visible = o.pelampung.visible = o.senar.visible = i < j
        o.pelampung.position.y = Math.sin(t * 2 + i) * 0.05
      })
      bayang.forEach((m, i) => {
        m.visible = i < k
        const a = t * (0.2 + (i % 5) * 0.05) + i * 2.4, r = 1 + (i % 7) * 0.55
        m.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r * 0.7)
        m.rotation.y = -a
      })
      const p = (t - lompat) / 1.2
      lele.visible = p >= 0 && p <= 1
      lele.position.set(0, Math.sin(p * Math.PI) * 2.5, p * 2)
      lele.rotation.x = -1.2 + p * 2.4
      gl.render(scene, cam)
    })

    return () => {
      gl.setAnimationLoop(null)
      pantau.disconnect()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        ;(m.material as THREE.Material | undefined)?.dispose()
      })
      gl.dispose()
      gl.domElement.remove()
    }
  }, [])

  return <div ref={box} className="gl-kolam" role="img" aria-label="Kolam pemancingan 3D" />
}
