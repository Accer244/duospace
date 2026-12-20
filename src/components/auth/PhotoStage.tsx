import { lazy, Suspense, useState } from 'react'
import { cn } from '@/utils/cn'

// Three.js hanya diunduh di halaman masuk, dan tidak diunduh sama sekali bila gerak dikurangi atau hemat data.
const PhotoCard3D = lazy(() => import('./PhotoCard3D'))

function allow3D(): boolean {
  if (typeof window === 'undefined') return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return !conn?.saveData
}

/**
 * Foto pasangan untuk halaman masuk. Dasarnya foto penuh seperti biasa; bila 3D siap, foto di belakang
 * diburamkan dan kartu foto 3D muncul di `region`. WebGL tidak ada, foto gagal dimuat, atau gerak dikurangi
 * = tetap foto penuh. Taruh di dalam wadah `relative overflow-hidden`.
 */
export function PhotoStage({ photo, region, shade }: { photo: string; region: string; shade: string }) {
  const [enabled] = useState(allow3D)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const on = enabled && !failed
  return (
    <>
      <img
        src={photo}
        alt=""
        className={cn('absolute inset-0 size-full object-cover object-[50%_35%] transition duration-700', on && ready && 'scale-110 blur-xl brightness-75')}
      />
      <div aria-hidden="true" className={cn('absolute inset-0', shade)} />
      {on && (
        <div className={cn('absolute', region)}>
          <Suspense fallback={null}>
            <PhotoCard3D
              photo={photo}
              onReady={() => setReady(true)}
              onFail={() => {
                setFailed(true)
                setReady(false)
              }}
            />
          </Suspense>
        </div>
      )}
    </>
  )
}
