// Roda rolet Eropa (0-36) digambar dengan SVG. Hasilnya datang dari server; di sini hanya animasi.
import { RODA, warna } from './meja'

const LANGKAH = 360 / RODA.length
const titik = (r: number, derajat: number) => {
  const a = ((derajat - 90) * Math.PI) / 180
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`
}

export function Roda({ putaran, bola }: { putaran: number; bola: number }) {
  const gerak = (derajat: number) => ({ transform: `rotate(${derajat}deg)`, transformOrigin: '100px 100px', transition: 'transform 4s cubic-bezier(.15,.7,.2,1)' })
  return (
    <svg viewBox="0 0 200 200" className="mx-auto w-full max-w-[280px] motion-reduce:[&_g]:!transition-none" role="img" aria-label="Roda rolet">
      <circle cx="100" cy="100" r="99" fill="#6b3f1f" />
      <circle cx="100" cy="100" r="94" fill="#caa35a" />
      <g style={gerak(putaran)}>
        {RODA.map((n, i) => (
          <g key={n}>
            <path d={`M${titik(90, (i - 0.5) * LANGKAH)} A90 90 0 0 1 ${titik(90, (i + 0.5) * LANGKAH)} L${titik(58, (i + 0.5) * LANGKAH)} A58 58 0 0 0 ${titik(58, (i - 0.5) * LANGKAH)}Z`} fill={warna(n)} stroke="#e8cf8e" strokeWidth="0.6" />
            <text x="100" y="20" fill="#fff" fontSize="7.5" textAnchor="middle" transform={`rotate(${i * LANGKAH} 100 100)`}>{n}</text>
          </g>
        ))}
        <circle cx="100" cy="100" r="57" fill="#8a6328" />
        <circle cx="100" cy="100" r="40" fill="#a67c37" />
        <path d="M100 52V148M52 100H148" stroke="#f3dfa6" strokeWidth="5" strokeLinecap="round" />
        <circle cx="100" cy="100" r="11" fill="#f3dfa6" />
      </g>
      <g style={gerak(bola)}>
        <circle cx="100" cy="33" r="4.5" fill="#fff" stroke="#8a8a8a" />
      </g>
    </svg>
  )
}
