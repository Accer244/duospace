import { useEffect, useState } from 'react'
import { cn } from '@/utils/cn'

export function PhotoSlider({ photos }: { photos: string[] }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (photos.length < 2 || paused || reduce) return
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') setIndex((i) => (i + 1) % photos.length)
    }, 5000)
    return () => window.clearInterval(t)
  }, [photos.length, paused])

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Foto kami"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative aspect-[16/10] overflow-hidden rounded-3xl border border-line bg-mist lg:aspect-auto lg:min-h-[26rem]"
    >
      {photos.map((src, i) => (
        <img
          key={src}
          src={src}
          alt={`Foto kami ${i + 1} dari ${photos.length}`}
          aria-hidden={i !== index}
          draggable={false}
          className={cn(
            'absolute inset-0 size-full object-cover transition-opacity duration-700 motion-reduce:transition-none',
            i === index ? 'opacity-100' : 'opacity-0',
          )}
        />
      ))}
      {photos.length > 1 && (
        <div className="absolute inset-x-0 bottom-1 flex justify-center">
          {photos.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Tampilkan foto ${i + 1} dari ${photos.length}`}
              aria-current={i === index}
              className="grid size-11 place-items-center"
            >
              <span className={cn('h-2 rounded-full bg-white/90 shadow transition-all', i === index ? 'w-6' : 'w-2 opacity-60')} />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
