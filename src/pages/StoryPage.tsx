import { ArrowRight, Heart } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { PublicHeader } from '@/components/public/PublicHeader'
import { LoginLink } from '@/components/public/LoginGate'
import { PublicChat } from '@/components/public/PublicChat'
import { PhotoViewer } from '@/components/public/PhotoViewer'
import { Reveal } from '@/components/public/Reveal'
import { Spinner } from '@/components/ui/Spinner'
import { STORY } from '@/data/story'
import { useAuth } from '@/hooks/useAuth'
import { useNow } from '@/hooks/useNow'
import { env } from '@/lib/env'
import { fetchPublicFavoriteImage, fetchPublicFavorites } from '@/services/favoriteService'
import { fetchStory } from '@/services/storyService'
import { DEFAULT_FAVORITE_TITLE, type FavoritesData } from '@/types/favorites'
import { cn } from '@/utils/cn'
import { dateKey, formatDateKey } from '@/utils/jakarta'

/** Bentuk cerita yang siap ditampilkan (tanggal ISO, gambar sudah berupa alamat). */
interface View {
  title: string
  intro: string
  since: string
  closing: string
  chapters: { key: string; date: string; title: string; text: string; src: string | null }[]
}

const DAY = 86_400_000
const keyTime = (key: string) => Date.parse(`${key}T00:00:00Z`)
const validKey = (key: string) => /^\d{4}-\d{2}-\d{2}$/.test(key) && !Number.isNaN(keyTime(key))

/** Terima "tanggal-bulan-tahun" (14-03-2025, juga 14/03/2025) dan ubah ke "YYYY-MM-DD"; format ISO tetap diterima. */
function toKey(input: string): string {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(input.trim())
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : input.trim()
}

/** Isi bawaan dari src/data/story.ts, dipakai selama cerita di database masih kosong. */
function fromFile(): View {
  return {
    title: STORY.title,
    intro: STORY.intro,
    since: toKey(STORY.since),
    closing: STORY.closing,
    chapters: STORY.chapters.map((c, i) => ({
      key: `f${i}`,
      date: toKey(c.date),
      title: c.title,
      text: c.text,
      src: c.image ? `${import.meta.env.BASE_URL}story/${c.image.replace(/^\/?(story\/)?/, '')}` : null,
    })),
  }
}

/** Memuat cerita dari database; bila kosong atau gagal (mis. migrasi belum dijalankan), pakai isi file. */
function useStoryView() {
  const [view, setView] = useState<View | null>(null)
  useEffect(() => {
    let alive = true
    const done = (v: View) => alive && setView(v)
    if (!env.isSupabaseConfigured) {
      done(fromFile())
      return
    }
    fetchStory().then(
      (data) => {
        if (!data.settings && data.chapters.length === 0) return done(fromFile())
        done({
          title: data.settings?.title ?? 'Cerita Kami',
          intro: data.settings?.intro ?? '',
          since: data.settings?.since ?? '',
          closing: data.settings?.closing ?? '',
          chapters: data.chapters.map((c) => ({ key: c.id, date: c.date, title: c.title, text: c.text, src: c.image })),
        })
      },
      () => done(fromFile()),
    )
    return () => {
      alive = false
    }
  }, [])
  return view
}

/** Favorit dimuat terpisah dan diam-diam: gagal (mis. migrasi 015 belum jalan) atau kosong = bagian disembunyikan. */
function useFavorites(enabled: boolean) {
  const [data, setData] = useState<FavoritesData | null>(null)
  useEffect(() => {
    if (!enabled || !env.isSupabaseConfigured) return
    let alive = true
    fetchPublicFavorites().then(
      (d) => alive && setData(d),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [enabled])
  return data
}

/** Selisih tahun/bulan/hari kalender antara dua tanggal (from <= to). */
function span(from: string, to: string) {
  const a = new Date(keyTime(from))
  const b = new Date(keyTime(to))
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth()
  if (b.getUTCDate() < a.getUTCDate()) months -= 1
  const anchor = new Date(a)
  anchor.setUTCMonth(a.getUTCMonth() + months, 1)
  anchor.setUTCDate(Math.min(a.getUTCDate(), new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)).getUTCDate()))
  const days = Math.round((keyTime(to) - anchor.getTime()) / DAY)
  return { years: Math.floor(months / 12), months: months % 12, days, total: Math.round((keyTime(to) - keyTime(from)) / DAY) }
}

function Together({ since, className }: { since: string; className?: string }) {
  const today = dateKey(useNow())
  if (!validKey(since) || today < since) return null
  const s = span(since, today)
  const parts = [
    s.years > 0 && { n: s.years, label: 'tahun' },
    (s.years > 0 || s.months > 0) && { n: s.months, label: 'bulan' },
    { n: s.days, label: 'hari' },
  ].filter(Boolean) as { n: number; label: string }[]
  return (
    <div className={cn('inline-flex flex-col rounded-3xl border border-line bg-surface/80 px-6 py-4 backdrop-blur', className)}>
      <p className="text-sm text-ink-soft">Sudah bersama selama</p>
      <p className="mt-1 flex items-baseline gap-3">
        {parts.map((p) => (
          <span key={p.label} className="flex items-baseline gap-1">
            <span className="text-3xl font-bold tabular-nums text-sky-deep">{p.n}</span>
            <span className="text-sm text-ink-soft">{p.label}</span>
          </span>
        ))}
      </p>
      <p className="mt-1 text-xs text-ink-soft">{s.total.toLocaleString('id-ID')} hari sejak {formatDateKey(since, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    </div>
  )
}

function Chapter({ item, index }: { item: View['chapters'][number]; index: number }) {
  const left = index % 2 === 0
  return (
    <li className="relative pl-10 lg:grid lg:grid-cols-2 lg:gap-16 lg:pl-0">
      <span
        aria-hidden="true"
        className="absolute top-6 left-[7px] size-3.5 rounded-full border-2 border-sky-deep bg-mist lg:left-1/2 lg:-translate-x-1/2"
      />
      <Reveal className={cn(left ? 'lg:col-start-1 lg:text-right' : 'lg:col-start-2')}>
        <article className="overflow-hidden rounded-3xl border border-line bg-surface">
          {item.src && <img src={item.src} alt="" loading="lazy" className="aspect-3/2 w-full object-cover" />}
          <div className="p-5 sm:p-6">
            {validKey(item.date) && (
              <time dateTime={item.date} className="text-sm font-semibold text-lilac-deep">
                {formatDateKey(item.date, { day: 'numeric', month: 'long', year: 'numeric' })}
              </time>
            )}
            <h2 className="mt-1 text-xl">{item.title}</h2>
            {item.text && <p className="mt-2 whitespace-pre-line text-ink-soft">{item.text}</p>}
          </div>
        </article>
      </Reveal>
    </li>
  )
}

export function StoryPage() {
  const { loading, session } = useAuth()
  const preview = useSearchParams()[0].has('pratinjau')
  const view = useStoryView()
  const favorites = useFavorites(!loading)
  const [open, setOpen] = useState<number | null>(null)
  if (loading || !view)
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner className="size-8 text-sky-deep" />
      </div>
    )
  // Anggota yang sudah masuk langsung ke Beranda, kecuali melihat pratinjau dari halaman Cerita.
  if (session && !preview) return <Navigate to="/dashboard" replace />

  const { title, intro, since, chapters, closing } = view
  const photos = favorites?.photos ?? []
  const latest = chapters.length > 0 ? chapters.reduce((a, b) => (b.date > a.date ? b : a)) : null
  return (
    <div className="min-h-dvh overflow-x-clip">
      <PublicHeader member={!!session} backTo="/cerita" />

      <main>
        <section aria-label="Ringkasan" className="mx-auto grid max-w-5xl gap-4 px-4 pt-8 pb-12 sm:px-6 sm:pt-12 lg:grid-cols-3">
          <div className="relative overflow-hidden rounded-[2rem] bg-linear-to-br from-sky/25 to-lilac/25 p-6 sm:p-10 lg:col-span-2 lg:row-span-2">
            <div aria-hidden="true" className="story-merge relative -ml-5 h-20 w-36">
              <span className="story-merge-a absolute top-1/2 left-1/2 size-16 -translate-y-1/2 rounded-full bg-sky" />
              <span className="story-merge-b absolute top-1/2 left-1/2 size-16 -translate-y-1/2 rounded-full bg-lilac/85" />
            </div>
            <h1 className="story-rise relative mt-6 text-[2.2rem] sm:text-5xl" style={{ animationDelay: '300ms' }}>
              {title}
            </h1>
            {intro && (
              <p className="story-rise relative mt-4 max-w-xl whitespace-pre-line text-lg text-ink-soft" style={{ animationDelay: '450ms' }}>
                {intro}
              </p>
            )}
            <div className="story-rise relative" style={{ animationDelay: '600ms' }}>
              <Together since={since} className="mt-8" />
            </div>
          </div>

          {latest && (
            <a
              href="#perjalanan"
              className="group overflow-hidden rounded-[2rem] border border-line bg-surface transition-colors hover:bg-surface-2"
            >
              {latest.src && <img src={latest.src} alt="" loading="lazy" className="aspect-3/2 w-full object-cover" />}
              <div className="p-5">
                <p className="text-xs font-bold tracking-wider text-lilac-deep uppercase">Bab terbaru</p>
                <h2 className="mt-1 text-lg">{latest.title}</h2>
                {validKey(latest.date) && (
                  <time dateTime={latest.date} className="mt-1 block text-sm text-ink-soft">
                    {formatDateKey(latest.date, { day: 'numeric', month: 'long', year: 'numeric' })}
                  </time>
                )}
              </div>
            </a>
          )}

          {photos.length > 0 && (
            <a
              href="#favorit-judul"
              className="group relative min-h-48 overflow-hidden rounded-[2rem] border border-line bg-surface-2"
            >
              <img src={photos[0].thumb} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/65 to-transparent p-5 pt-12 font-bold text-white">
                {favorites?.settings?.title ?? DEFAULT_FAVORITE_TITLE}
                <span className="block text-sm font-medium opacity-90">{photos.length} foto</span>
              </span>
            </a>
          )}
        </section>

        <section id="perjalanan" aria-label="Perjalanan kami" className="mx-auto max-w-5xl scroll-mt-20 px-4 pb-16 sm:px-6">
          {chapters.length === 0 ? (
            <p className="mx-auto max-w-md rounded-3xl border border-dashed border-line p-6 text-center text-ink-soft">
              Cerita belum ditulis.
            </p>
          ) : (
            <ol className="relative space-y-8 before:absolute before:top-2 before:bottom-2 before:left-[13px] before:w-px before:bg-line lg:space-y-12 lg:before:left-1/2">
              {chapters.map((c, i) => (
                <Chapter key={c.key} item={c} index={i} />
              ))}
            </ol>
          )}
        </section>

        {photos.length > 0 && (
          <section aria-labelledby="favorit-judul" className="border-t border-line/60 bg-surface-2/40 px-4 py-16 sm:px-6">
            <div className="mx-auto max-w-5xl">
              <Reveal className="mx-auto mb-10 flex max-w-2xl flex-col items-center text-center">
                <span aria-hidden="true" className="fav-beat grid size-16 place-items-center rounded-full bg-lilac/25 text-lilac-deep">
                  <Heart className="size-7 fill-current" />
                </span>
                <h2 id="favorit-judul" className="mt-5 scroll-mt-24 text-3xl sm:text-4xl">
                  {favorites?.settings?.title ?? DEFAULT_FAVORITE_TITLE}
                </h2>
                {favorites?.settings?.intro && <p className="mt-3 whitespace-pre-line text-lg text-ink-soft">{favorites.settings.intro}</p>}
              </Reveal>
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
            </div>
          </section>
        )}

        <section className="mx-auto max-w-2xl px-4 pt-16 pb-24 text-center sm:px-6">
          <Reveal>
            <Heart className="mx-auto size-7 text-lilac-deep" aria-hidden="true" />
            {closing && <p className="mt-4 whitespace-pre-line text-lg">{closing}</p>}
            {!session && (
              <div className="mt-6">
                <LoginLink className="inline-flex min-h-12 items-center gap-2 rounded-full bg-sky-deep px-7 font-semibold text-on-accent transition-colors hover:bg-ink">
                  Masuk ke ruang kami
                  <ArrowRight className="size-4" aria-hidden="true" />
                </LoginLink>
              </div>
            )}
          </Reveal>
        </section>
      </main>
      <PublicChat canModerate={!!session} />
      <PhotoViewer items={photos} index={open} load={fetchPublicFavoriteImage} onIndex={setOpen} onClose={() => setOpen(null)} />
    </div>
  )
}
