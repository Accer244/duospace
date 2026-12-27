import { useEffect, useRef, useState } from 'react'

// Angka uang berhitung naik atau turun menuju nilai baru, dengan warna dan selisihnya.
export function Money({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  const [delta, setDelta] = useState(0)
  const current = useRef(value) // angka yang sedang tampil: perubahan beruntun dilanjutkan dari sini

  useEffect(() => {
    const from = current.current
    const diff = value - from
    if (!diff) return
    const long = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.min(2000, 1000 + Math.abs(diff) * 2)
    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const done = long ? Math.min(1, Math.max(0, (now - start) / long)) : 1
      current.current = Math.round(from + diff * done)
      setShown(current.current)
      setDelta(diff)
      if (done < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    const hide = window.setTimeout(() => setDelta(0), long + 900)
    return () => { cancelAnimationFrame(frame); clearTimeout(hide) }
  }, [value])

  return (
    <span className="relative">
      <span className={delta > 0 ? 'text-[#15803d] dark:text-[#4ade80]' : delta < 0 ? 'text-bad' : undefined}>{shown}</span>
      {delta !== 0 && (
        <span aria-hidden="true" className={`pointer-events-none absolute -top-2 left-full ml-0.5 rounded-full px-1 text-[0.65rem] leading-4 font-bold text-white ${delta > 0 ? 'bg-[#15803d]' : 'bg-[#b91c1c]'}`}>{delta > 0 ? '+' : ''}{delta}</span>
      )}
    </span>
  )
}
