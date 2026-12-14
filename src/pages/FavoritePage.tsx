import { ArrowRight, Heart } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { PhotoViewer } from '@/components/public/PhotoViewer'
import { PublicHeader } from '@/components/public/PublicHeader'
import { Reveal } from '@/components/public/Reveal'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/hooks/useAuth'
import { env } from '@/lib/env'
import { fetchPublicFavoriteImage, fetchPublicFavorites } from '@/services/favoriteService'
import { DEFAULT_FAVORITE_TITLE, type FavoritesData } from '@/types/favorites'

/** Memuat favorit dari database; gagal (mis. migrasi 015 belum dijalankan) = daftar kosong. */
function useFavorites() {
  const [state, setState] = useState<{ data: FavoritesData; failed: boolean } | null>(null)
  useEffect(() => {
    let alive = true
    if (!env.isSupabaseConfigured) {
      setState({ data: { settings: null, photos: [] }, failed: false })
      return
    }
    fetchPublicFavorites().then(
      (data) => alive && setState({ data, failed: false }),
      () => alive && setState({ data: { settings: null, photos: [] }, failed: true }),
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}

export function FavoritePage() {
  const { loading, session } = useAuth()
  const preview = useSearchParams()[0].has('pratinjau')
  const state = useFavorites()
  const [open, setOpen] = useState<number | null>(null)
  if (loading || !state)
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner className="size-8 text-sky-deep" />
      </div>
    )
  // Anggota yang sudah masuk langsung ke Beranda, kecuali melihat pratinjau dari halaman Favorit.
  if (session && !preview) return <Navigate to="/dashboard" replace />

  const { data, failed } = state
  const title = data.settings?.title ?? DEFAULT_FAVORITE_TITLE
  const intro = data.settings?.intro ?? ''
  const photos = data.photos

  return (
    <div className="min-h-dvh overflow-x-clip">
      <PublicHeader active="favorit" member={!!session} backTo="/favorit-kelola" />
      <main>
        <section className="mx-auto flex max-w-3xl flex-col items-center px-4 pt-14 pb-12 text-center sm:px-6 sm:pt-20">
          <span aria-hidden="true" className="fav-beat grid size-20 place-items-center rounded-full bg-lilac/25 text-lilac-deep">
            <Heart className="size-9 fill-current" />
          </span>
          <h1 className="story-rise mt-8 text-[2.2rem] sm:text-5xl" style={{ animationDelay: '250ms' }}>
            {title}
          </h1>
          {intro && (
            <p className="story-rise mt-4 max-w-xl whitespace-pre-line text-lg text-ink-soft" style={{ animationDelay: '400ms' }}>
              {intro}
            </p>
          )}
        </section>

        <section aria-label="Foto favorit" className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
          {photos.length === 0 ? (
            <p className="mx-auto max-w-md rounded-3xl border border-dashed border-line p-6 text-center text-ink-soft">
              {failed ? 'Foto belum bisa dimuat. Coba lagi nanti.' : 'Foto belum ditambahkan.'}
            </p>
          ) : (
            <ul className="columns-2 gap-3 sm:columns-3 sm:gap-4">
              {photos.map((p, i) => (
                <li key={p.id} className="mb-3 break-inside-avoid sm:mb-4">
                  <Reveal delay={(i % 3) * 80}>
                    <button
                      type="button"
                      onClick={() => setOpen(i)}
                      aria-label={`Buka foto ${i + 1}${p.caption ? `: ${p.caption}` : ''}`}
                      className="group relative block w-full overflow-hidden rounded-2xl bg-surface-2"
                    >
                      <img src={p.thumb} alt="" loading="lazy" className="w-full transition-transform duration-500 group-hover:scale-105" />
                      {p.caption && (
                        <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/65 to-transparent px-3 pt-8 pb-2.5 text-left text-sm font-medium text-white">
                          {p.caption}
                        </span>
                      )}
                    </button>
                  </Reveal>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mx-auto max-w-2xl px-4 pb-24 text-center sm:px-6">
          <Reveal>
            <Heart className="mx-auto size-7 text-lilac-deep" aria-hidden="true" />
            {!session && (
              <Link
                to="/login"
                className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-sky-deep px-7 font-semibold text-on-accent transition-colors hover:bg-ink"
              >
                Masuk ke ruang kami
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </Reveal>
        </section>
      </main>
      <PhotoViewer items={photos} index={open} load={fetchPublicFavoriteImage} onIndex={setOpen} onClose={() => setOpen(null)} />
    </div>
  )
}
