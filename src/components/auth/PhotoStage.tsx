import { lazy, Suspense, useState } from 'react'
import { cn } from '@/utils/cn'

// Three.js hanya diunduh di halaman masuk, dan tidak diunduh sama sekali bila gerak dikurangi atau hemat data.
const GalaxyScene = lazy(() => import('./GalaxyScene'))

function allow3D(): boolean {
  if (typeof window === 'undefined') return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return !conn?.saveData
}

/**
 * Latar halaman masuk. Dasarnya foto terbaru penuh seperti biasa; bila 3D siap, latar menjadi ruang angkasa gelap
 * berisi galaksi yang berputar dan foto-foto mengorbit. WebGL tidak ada, foto gagal dimuat, atau gerak dikurangi
 * = tetap foto penuh. Taruh di dalam wadah `relative overflow-hidden`.
 */
export function PhotoStage({ photos, shade, compact = false }: { photos: string[]; shade: string; compact?: boolean }) {
  const [enabled] = useState(allow3D)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const on = enabled && !failed
  return (
    <>
      <img
        src={photos[0]}
        alt=""
        className={cn('absolute inset-0 size-full object-cover object-[50%_35%] transition-opacity duration-700', on && ready && 'opacity-0')}
      />
      <div aria-hidden="true" className={cn('absolute inset-0 bg-[#060816] transition-opacity duration-700', on && ready ? 'opacity-100' : 'opacity-0')} />
      {on && (
        <div className="absolute inset-0">
          <Suspense fallback={null}>
            <GalaxyScene
              photos={photos}
              compact={compact}
              onReady={() => setReady(true)}
              onFail={() => {
                setFailed(true)
                setReady(false)
              }}
            />
          </Suspense>
        </div>
      )}
      <div aria-hidden="true" className={cn('absolute inset-0', shade)} />
    </>
  )
}
