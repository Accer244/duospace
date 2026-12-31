/** Alat pancing NPC yang lentur: joran melengkung, senar menjuntai, pelampung mengapung, dan gerak duduk. */
import * as THREE from 'three'
import { pasang, gayaDuduk, type Manusia } from './manusia'

const RUAS = 7, PANJANG = 0.36 // joran = ruas-ruas pendek yang masing-masing bisa menekuk
const TITIK = 20 // titik senar
const AIR = -0.29 // tinggi permukaan air
const LEMPAR = 0.9 // lama ayunan lempar (detik)

export function alatPancing(induk: THREE.Object3D, scene: THREE.Scene) {
  const joran = new THREE.Group()
  joran.position.set(0.03, 0.66, 0.36) // pangkal di genggaman tangan
  induk.add(joran)
  const ruas: THREE.Group[] = []
  let ujung: THREE.Object3D = joran
  const batang = new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.3, metalness: 0.5 })
  for (let n = 0; n < RUAS; n++) {
    const r = new THREE.Group()
    r.position.y = n ? PANJANG : 0
    pasang(r, new THREE.CylinderGeometry(0.03 - (n + 1) * 0.0033, 0.03 - n * 0.0033, PANJANG, 6), batang, 0, PANJANG / 2, 0)
    ujung.add(r)
    ruas.push(r)
    ujung = r
  }
  pasang(joran, new THREE.CylinderGeometry(0.042, 0.042, 0.34, 8), '#8a5a2b', 0, 0.12, 0) // gagang
  const puncak = new THREE.Object3D()
  puncak.position.y = PANJANG
  ujung.add(puncak)

  const pelampung = new THREE.Group()
  const apung = new THREE.Group()
  pelampung.add(apung)
  pasang(apung, new THREE.SphereGeometry(0.085, 12, 10), '#f4f1ea', 0, 0, 0).scale.y = 1.5
  pasang(apung, new THREE.SphereGeometry(0.088, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#e8402c').scale.y = 1.5
  pasang(apung, new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6), '#ff7a1a', 0, 0.22, 0)
  const riak = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }))
    m.rotation.x = -Math.PI / 2
    pelampung.add(m)
    return m
  })

  const senar = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(Array.from({ length: TITIK }, () => new THREE.Vector3())),
    new THREE.LineBasicMaterial({ color: '#f4f8fa', transparent: true, opacity: 0.75 }),
  )
  senar.frustumCulled = false
  scene.add(pelampung, senar)

  const atas = new THREE.Vector3()
  let mulai: number | null = null // waktu mulai melempar

  return {
    joran, pelampung, senar,
    tampil(ada: boolean) {
      joran.visible = pelampung.visible = senar.visible = ada
      if (!ada) mulai = null
    },
    /** `tarik` 1 -> 0 sesudah strike. `benih` membuat tiap pemancing bergerak tidak serempak. */
    gerak(m: Manusia, t: number, benih: number, tujuanX: number, tujuanZ: number, tarik: number) {
      mulai ??= t
      const lempar = Math.min(1, (t - mulai) / LEMPAR) // 0 -> 1 selama ayunan lempar
      const ayun = Math.sin(lempar * Math.PI)
      const napas = Math.sin(t * 1.7 + benih)
      // Sesekali ikan mencolek umpan: pelampung tersentak dua-tiga kali.
      const putaran = (t * 0.21 + benih * 0.37) % 1
      const colek = lempar < 1 || putaran > 0.16 ? 0 : Math.abs(Math.sin((putaran / 0.16) * Math.PI * 3))
      const hentak = tarik > 0 ? Math.sin(t * 26 + benih) * tarik : 0 // ikan meronta

      gayaDuduk(m, tarik)
      const condong = -0.3 * tarik - 0.22 * ayun + napas * 0.025 // rebah saat menarik, berayun saat melempar
      m.badan.rotation.x = condong
      m.badan.rotation.y = Math.sin(t * 0.43 + benih * 2) * 0.09
      m.badan.position.z = -0.55 * Math.sin(condong) // pinggul tetap di kursi
      m.lengan.forEach((l, i) => {
        l.rotation.x = -0.3 - tarik * 0.5 - ayun * 1.2 + napas * 0.03
        m.siku[i].rotation.x = -0.85 - tarik * 0.45 + ayun * 0.5
        l.rotation.z = i ? -0.36 : 0.36 // kedua tangan bertemu di gagang joran
      })
      m.betis[1].rotation.x = 1.45 + Math.max(0, Math.sin(t * 0.7 + benih)) * 0.12

      joran.position.y = 0.66 + tarik * 0.28 + ayun * 0.35
      joran.position.z = 0.36 - tarik * 0.14 - ayun * 0.2
      joran.rotation.x = 1.02 - tarik * 0.62 - ayun * 1.5 + napas * 0.02 + colek * 0.03
      joran.rotation.z = hentak * 0.08
      // Lengkung joran: ringan karena berat sendiri, dalam saat ditarik ikan.
      const lentur = 0.018 + tarik * (0.13 + hentak * 0.025) + colek * 0.022 - ayun * 0.07
      ruas.forEach((r, n) => { r.rotation.x = lentur * (n / RUAS) * 1.8 })

      // Pelampung: melayang dari ujung joran ke air, lalu mengapung, terseret pelan, dan miring.
      induk.updateMatrixWorld(true)
      puncak.getWorldPosition(atas)
      const x = tujuanX + Math.sin(t * 0.31 + benih) * 0.12 + hentak * 0.18
      const z = tujuanZ + Math.cos(t * 0.27 + benih * 1.7) * 0.12 + hentak * 0.12
      const y = AIR + Math.sin(t * 2.4 + benih) * 0.022 - colek * 0.11 - tarik * 0.13
      pelampung.position.set(THREE.MathUtils.lerp(atas.x, x, lempar), THREE.MathUtils.lerp(atas.y, y, lempar) + ayun * 0.8, THREE.MathUtils.lerp(atas.z, z, lempar))
      apung.rotation.set(Math.sin(t * 1.9 + benih) * 0.16 + hentak * 0.7, 0, Math.cos(t * 1.5 + benih) * 0.16)
      riak.forEach((r, i) => {
        const f = (t * (colek || tarik ? 1.6 : 0.55) + i * 0.5 + benih * 0.13) % 1
        r.visible = lempar === 1
        r.scale.setScalar(0.1 + f * (0.42 + tarik * 0.5))
        r.material.opacity = (1 - f) * 0.55
      })

      // Senar menjuntai dan bergoyang; tegang saat strike.
      const p = pelampung.position, garis = senar.geometry.getAttribute('position') as THREE.BufferAttribute
      const kendur = (0.55 + Math.sin(t * 1.3 + benih) * 0.08) * (1 - tarik) * lempar
      for (let n = 0; n < TITIK; n++) {
        const f = n / (TITIK - 1), perut = 4 * f * (1 - f)
        garis.setXYZ(n,
          THREE.MathUtils.lerp(atas.x, p.x, f) + Math.sin(t * 1.1 + benih) * 0.07 * perut * (1 - tarik),
          Math.max(n === TITIK - 1 ? p.y : AIR, THREE.MathUtils.lerp(atas.y, p.y + 0.12, f) - kendur * perut),
          THREE.MathUtils.lerp(atas.z, p.z, f) + Math.cos(t * 0.9 + benih) * 0.07 * perut * (1 - tarik))
      }
      garis.needsUpdate = true
    },
  }
}
