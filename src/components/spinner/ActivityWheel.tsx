import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { SPEEDS, type ActivityOption, type SpinSpeed } from '@/types/spinner'
import { randomIndex, randomUnit, targetRotation } from '@/utils/spinner'

const R = 140

function point(angleDeg: number, r: number): [number, number] {
  const a = ((angleDeg - 90) * Math.PI) / 180
  return [r * Math.cos(a), r * Math.sin(a)]
}

function wedge(i: number, n: number): string {
  if (n === 1) return `M0 ${-R} A${R} ${R} 0 1 1 -0.01 ${-R} Z`
  const a0 = (360 / n) * i
  const a1 = (360 / n) * (i + 1)
  const [x0, y0] = point(a0, R)
  const [x1, y1] = point(a1, R)
  return `M0 0 L${x0} ${y0} A${R} ${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1} Z`
}

/** Isi irisan: dua warna merek yang bergantian, dengan satu netral bila jumlahnya ganjil agar tidak ada dua irisan sewarna yang bersebelahan. */
function fill(i: number, n: number): string {
  if (n % 2 === 1 && i === n - 1) return 'var(--surface-2)'
  return i % 2 === 0 ? 'color-mix(in srgb, var(--sky-deep) 20%, var(--surface))' : 'color-mix(in srgb, var(--lilac) 32%, var(--surface))'
}

/** Panjang yang muat dari tepi roda sampai tengah (sekitar 100 satuan) pada ukuran huruf tiap kepadatan. */
function clip(title: string, n: number): string {
  const max = n <= 8 ? 13 : n <= 14 ? 14 : 15
  return title.length > max ? `${title.slice(0, max - 1)}…` : title
}

interface WheelProps {
  options: ActivityOption[]
  /** Dipanggil setelah roda berhenti. */
  onResult: (option: ActivityOption) => void
  winnerId: string | null
  onSpinStart: () => void
  speed: SpinSpeed
}

/** Roda pemilih acak. Hasil ditentukan lebih dulu dengan crypto, lalu roda diputar sampai berhenti tepat di irisan itu. */
export function ActivityWheel({ options, onResult, winnerId, onSpinStart, speed }: WheelProps) {
  const n = options.length
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [duration, setDuration] = useState<number>(SPEEDS[speed].ms)
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef<ActivityOption | null>(null)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const finish = () => {
    window.clearTimeout(timer.current)
    const won = pending.current
    pending.current = null
    setSpinning(false)
    if (won) {
      onResult(won)
      navigator.vibrate?.(40)
    }
  }

  const spin = () => {
    if (spinning || n < 2) return
    const index = randomIndex(n)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const cfg = SPEEDS[speed]
    setDuration(cfg.ms)
    const next = targetRotation(rotation, index, n, reduce ? 0 : cfg.turns + randomIndex(cfg.extra), randomUnit())
    pending.current = options[index]!
    onSpinStart()
    setSpinning(true)
    setRotation(next)
    // Cadangan bila transisi tidak pernah selesai (tab tersembunyi, gerak dikurangi).
    timer.current = window.setTimeout(finish, reduce ? 50 : cfg.ms + 400)
  }

  const fontSize = n <= 8 ? 13 : n <= 14 ? 12 : 11
  const slice = 360 / Math.max(n, 1)

  return (
    <div className="mx-auto w-full max-w-[22rem]">
      <div className="relative aspect-square w-full">
        <svg viewBox="-150 -158 300 308" role="img" aria-label={`Roda berisi ${n} aktivitas`} className="size-full overflow-visible">
          <g
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? `transform ${duration}ms cubic-bezier(0.14, 0.62, 0.12, 1)` : 'none',
              transformOrigin: '0 0',
            }}
            onTransitionEnd={finish}
          >
            {n === 0 && <circle r={R} fill="var(--surface-2)" stroke="var(--line)" />}
            {options.map((o, i) => {
              const won = winnerId === o.id && !spinning
              const mid = slice * (i + 0.5)
              // Irisan di sisi kiri dibalik supaya tulisannya tetap terbaca tegak.
              const flip = mid > 180
              return (
                <g key={o.id}>
                  <path d={wedge(i, n)} fill={won ? 'var(--sky-deep)' : fill(i, n)} stroke="var(--surface)" strokeWidth={1.5} />
                  {n > 1 && (
                    <text
                      transform={`rotate(${flip ? mid + 90 : mid - 90})`}
                      x={flip ? -(R - 14) : R - 14}
                      y={0}
                      textAnchor={flip ? 'start' : 'end'}
                      dominantBaseline="central"
                      fontSize={fontSize}
                      fontWeight={500}
                      fill={won ? 'var(--on-accent)' : 'var(--ink)'}
                    >
                      {clip(o.title, n)}
                    </text>
                  )}
                </g>
              )
            })}
            <circle r={R} fill="none" stroke="var(--line)" strokeWidth={1} />
          </g>
          <circle r={22} fill="var(--surface)" stroke="var(--line)" />
          <circle r={7} fill="var(--sky-deep)" />
          {/* Penunjuk tetap di atas roda, menunjuk irisan yang menang. */}
          <path d="M-11 -154 L11 -154 L0 -128 Z" fill="var(--sky-deep)" stroke="var(--surface)" strokeWidth={2} strokeLinejoin="round" />
        </svg>
      </div>
      <Button className="mt-6 min-h-12 w-full" onClick={spin} disabled={n < 2 || spinning} loading={false}>
        {spinning ? 'Memutar' : 'Putar'}
      </Button>
      {n < 2 && <p className="mt-3 text-center text-sm text-ink-soft">Tambahkan minimal 2 aktivitas yang aktif untuk memutar</p>}
    </div>
  )
}
