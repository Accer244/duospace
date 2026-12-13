import { ArrowLeft, ArrowRight, Heart } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { BrandMark } from '@/components/system/BrandMark'
import { Spinner } from '@/components/ui/Spinner'
import { STORY } from '@/data/story'
import { useAuth } from '@/hooks/useAuth'
import { useNow } from '@/hooks/useNow'
import { useReveal } from '@/hooks/useReveal'
import { env } from '@/lib/env'
import { fetchStory } from '@/services/storyService'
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

function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const [ref, shown] = useReveal<HTMLDivElement>()
  return (
    <div
      ref={ref}
      style={{ transitionDelay: shown ? `${delay}ms` : undefined }}
      className={cn('transition-[opacity,transform] duration-700 ease-out', shown ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0', className)}
    >
      {children}
    </div>
  )
}

function Together({ since }: { since: string }) {
  const today = dateKey(useNow())
  if (!validKey(since) || today < since) return null
  const s = span(since, today)
  const parts = [
    s.years > 0 && { n: s.years, label: 'tahun' },
    (s.years > 0 || s.months > 0) && { n: s.months, label: 'bulan' },
    { n: s.days, label: 'hari' },
  ].filter(Boolean) as { n: number; label: string }[]
  return (
    <div className="mt-8 inline-flex flex-col items-center rounded-3xl border border-line bg-surface/80 px-6 py-4 backdrop-blur">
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
  if (loading || !view)
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner className="size-8 text-sky-deep" />
      </div>
    )
  // Anggota yang sudah masuk langsung ke Beranda, kecuali melihat pratinjau dari halaman Cerita.
  if (session && !preview) return <Navigate to="/dashboard" replace />

  const { title, intro, since, chapters, closing } = view
  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-line/60 bg-mist/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <span className="flex items-center gap-2.5 font-bold tracking-tight">
            <BrandMark size={28} />
            DUOSPACE
          </span>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            {session ? (
              <Link
                to="/cerita"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sky-deep px-5 text-sm font-semibold text-on-accent transition-colors hover:bg-ink"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Kembali
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sky-deep px-5 text-sm font-semibold text-on-accent transition-colors hover:bg-ink"
              >
                Masuk
              </Link>
            )}
          </div>
        </div>
        {session && (
          <p className="bg-lilac/20 px-4 py-1.5 text-center text-sm text-lilac-deep">
            Pratinjau: beginilah tampilan halaman ini untuk tamu yang belum masuk.
          </p>
        )}
      </header>

      <main>
        <section className="mx-auto flex max-w-3xl flex-col items-center px-4 pt-14 pb-16 text-center sm:px-6 sm:pt-20">
          <div aria-hidden="true" className="story-merge relative h-24 w-40">
            <span className="story-merge-a absolute top-1/2 left-1/2 size-20 -translate-y-1/2 rounded-full bg-sky" />
            <span className="story-merge-b absolute top-1/2 left-1/2 size-20 -translate-y-1/2 rounded-full bg-lilac/85" />
          </div>
          <h1 className="story-rise mt-8 text-[2.2rem] sm:text-5xl" style={{ animationDelay: '300ms' }}>
            {title}
          </h1>
          {intro && (
            <p className="story-rise mt-4 max-w-xl whitespace-pre-line text-lg text-ink-soft" style={{ animationDelay: '450ms' }}>
              {intro}
            </p>
          )}
          <div className="story-rise" style={{ animationDelay: '600ms' }}>
            <Together since={since} />
          </div>
        </section>

        <section aria-label="Perjalanan kami" className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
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

        <section className="mx-auto max-w-2xl px-4 pb-24 text-center sm:px-6">
          <Reveal>
            <Heart className="mx-auto size-7 text-lilac-deep" aria-hidden="true" />
            {closing && <p className="mt-4 whitespace-pre-line text-lg">{closing}</p>}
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
    </div>
  )
}
