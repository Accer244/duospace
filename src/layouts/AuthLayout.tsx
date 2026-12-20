import { ArrowLeft } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { PhotoStage } from '@/components/auth/PhotoStage'
import { BrandMark } from '@/components/system/BrandMark'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { useStoryView, validKey } from '@/hooks/useStoryView'

/** Foto bab-bab yang punya gambar, terbaru dulu (maks. 8); kosong bila belum ada. Yang pertama dipakai sebagai foto statis. */
function usePhotos(): string[] {
  const view = useStoryView()
  if (!view) return []
  return view.chapters
    .filter((c) => c.src)
    .sort((a, b) => (validKey(b.date) ? b.date : '').localeCompare(validKey(a.date) ? a.date : ''))
    .slice(0, 8)
    .map((c) => c.src as string)
}

const WIDE = '(min-width: 1024px)'
/** True di layar lebar (panel foto di kiri); hanya satu foto, jadi hanya satu adegan 3D, yang dipasang. */
function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(WIDE)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  )
}

const TAGLINE = 'Dua orang,\nsatu ruang'

export function AuthLayout() {
  const photos = usePhotos()
  const photo = photos[0] ?? null
  const wide = useWide()
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface-2 lg:block">
        {photo && wide && <PhotoStage photos={photos} shade="bg-linear-to-t from-black/75 via-black/10 to-black/30" />}
        <div className={`absolute inset-x-0 top-0 flex items-center gap-3 p-14 ${photo ? 'text-white' : ''}`}>
          <BrandMark size={36} />
          <p className="text-lg font-medium">Duospace</p>
        </div>
        <div className={`absolute inset-x-0 bottom-0 max-w-md p-14 ${photo ? 'text-white' : ''}`}>
          <p className="text-4xl leading-tight font-medium tracking-tight whitespace-pre-line">{TAGLINE}</p>
          <p className={`mt-4 ${photo ? 'text-white/85' : 'text-ink-soft'}`}>
            Tempat pribadi untuk cerita, rencana, dan catatan kecil yang kalian simpan berdua.
          </p>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col px-4 py-6 sm:px-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-sky-deep hover:underline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Dashboard
          </Link>
          <ThemeToggle />
        </div>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-6">
          <div className="lg:hidden">
            {photo && !wide && (
              <div className="relative mb-6 h-40 overflow-hidden rounded-3xl">
                <PhotoStage photos={photos} compact shade="bg-linear-to-t from-black/70 to-transparent" />
                <p className="absolute bottom-4 left-5 max-w-[48%] text-2xl leading-tight font-medium whitespace-pre-line text-white">{TAGLINE}</p>
              </div>
            )}
            <div className="mb-6 flex items-center gap-3">
              <BrandMark size={32} />
              <div>
                <p className="text-lg leading-tight font-medium">Duospace</p>
                <p className="text-sm text-ink-soft">Ruang pribadi berdua</p>
              </div>
            </div>
          </div>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
