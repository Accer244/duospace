import { useEffect, useRef, useState } from 'react'

/** True setelah elemen masuk layar (sekali saja). Tanpa IntersectionObserver / reduced-motion: langsung true. */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [shown, setShown] = useState(
    () => typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const el = ref.current
    if (shown || !el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.1 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [shown])
  return [ref, shown] as const
}
