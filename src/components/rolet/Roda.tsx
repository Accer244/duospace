// Panggung roda rolet. Hasil datang dari server; di sini hanya animasi (14 detik).
import { useEffect, useRef, useState } from 'react'
import { RODA, warna } from './meja'

const L = 360 / RODA.length
export const LAMA = 14000
const titik = (r: number, d: number) => {
  const a = ((d - 90) * Math.PI) / 180
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`
}

export function Roda({ hit, putar, selesai }: { hit: number; putar?: boolean; selesai?: () => void }) {
  const roda = useRef<SVGGElement>(null)
  const bola = useRef<SVGGElement>(null)
  const [fase, setFase] = useState(0)
  const akhir = useRef(selesai)
  akhir.current = selesai

  useEffect(() => {
    const sasaran = RODA.indexOf(hit) * L
    const gambar = (p: number) => {
      const e = 1 - (1 - p) ** 3
      const w = 2160 * e
      // bola berlawanan arah roda, lalu turun ke kantong dengan pantulan
      const turun = Math.min(1, Math.max(0, (p - 0.6) / 0.3))
      const r = 85 - 20 * turun + Math.abs(Math.sin(turun * Math.PI * 4)) * 10 * (1 - turun)
      roda.current?.setAttribute('transform', `rotate(${w} 100 100)`)
      bola.current?.setAttribute('transform', `rotate(${w + sasaran + 5040 * (1 - p) ** 2.6} 100 100) translate(0 ${-r})`)
    }
    if (!putar) return gambar(1)
    const lama = matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : LAMA
    const mulai = performance.now()
    let id = 0
    const langkah = (kini: number) => {
      const p = Math.min(1, Math.max(0, (kini - mulai) / lama))
      gambar(p)
      setFase(p < 0.45 ? 0 : p < 0.72 ? 1 : p < 0.93 ? 2 : 3)
      if (p < 1) id = requestAnimationFrame(langkah)
    }
    id = requestAnimationFrame(langkah)
    // timer tetap jalan walau tab disembunyikan
    const t = window.setTimeout(() => akhir.current?.(), lama + 200)
    return () => { cancelAnimationFrame(id); clearTimeout(t) }
  }, [hit, putar])

  const svg = (
    <svg viewBox="0 0 200 200" className="rolet-roda" role="img" aria-label="Roda rolet">
      <circle cx="100" cy="100" r="99" fill="#3d210f" />
      <circle cx="100" cy="100" r="95" fill="#d9b15f" />
      {Array.from({ length: 24 }, (_, i) => <circle key={i} className="rolet-lampu" style={{ animationDelay: `${(i % 3) * 0.2}s` }} cx="100" cy="3" r="1.4" fill="#fff4c2" transform={`rotate(${i * 15} 100 100)`} />)}
      <circle cx="100" cy="100" r="92" fill="#2a170a" />
      <g ref={roda}>
        {RODA.map((n, i) => (
          <g key={n}>
            <path d={`M${titik(80, (i - 0.5) * L)} A80 80 0 0 1 ${titik(80, (i + 0.5) * L)} L${titik(57, (i + 0.5) * L)} A57 57 0 0 0 ${titik(57, (i - 0.5) * L)}Z`} fill={warna(n)} stroke="#e8cf8e" strokeWidth=".6" />
            <text x="100" y="29" fill="#fff" fontSize="7.5" fontWeight="700" textAnchor="middle" transform={`rotate(${i * L} 100 100)`}>{n}</text>
          </g>
        ))}
        <circle cx="100" cy="100" r="56" fill="#7a541f" stroke="#e8cf8e" />
        <circle cx="100" cy="100" r="38" fill="#b8893f" />
        <path d="M100 56V144M56 100H144" stroke="#f7e6b0" strokeWidth="5" strokeLinecap="round" />
        <circle cx="100" cy="100" r="12" fill="#f7e6b0" stroke="#7a541f" strokeWidth="2" />
      </g>
      <g ref={bola}><circle cx="100" cy="100" r="4.5" fill="#fff" stroke="#999" /></g>
    </svg>
  )
  if (!putar) return svg
  return (
    <div className="rolet-panggung" role="dialog" aria-modal="true" aria-label="Roda berputar">
      <div className={fase > 1 ? 'rolet-dekat' : ''}>{svg}</div>
      <p role="status">{['Bola meluncur…', 'Mulai melambat…', 'Bola turun ke kantong…', 'Hampir berhenti…'][fase]}</p>
    </div>
  )
}
