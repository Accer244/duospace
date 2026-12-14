import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { BrandMark } from '@/components/system/BrandMark'
import { cn } from '@/utils/cn'

export type PublicSection = 'cerita' | 'favorit'

interface Props {
  active: PublicSection
  /** Anggota yang sedang melihat pratinjau; tamu = false. */
  member: boolean
  /** Tujuan tombol "Kembali" untuk anggota. */
  backTo: string
}

/** Kepala halaman publik: dua bagian terpisah (Cerita kami, Favorit Ray) + tombol Masuk. */
export function PublicHeader({ active, member, backTo }: Props) {
  const q = member ? '?pratinjau' : ''
  const tabs: { id: PublicSection; to: string; label: string }[] = [
    { id: 'cerita', to: `/${q}`, label: 'Cerita kami' },
    { id: 'favorit', to: `/favorit${q}`, label: 'Favorit Ray ❤️' },
  ]
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-mist/85 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <span className="flex items-center gap-2.5 font-bold tracking-tight">
          <BrandMark size={28} />
          DUOSPACE
        </span>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link
            to={member ? backTo : '/login'}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sky-deep px-5 text-sm font-semibold text-on-accent transition-colors hover:bg-ink"
          >
            {member && <ArrowLeft className="size-4" aria-hidden="true" />}
            {member ? 'Kembali' : 'Masuk'}
          </Link>
        </div>
      </div>
      <nav aria-label="Bagian halaman" className="mx-auto flex max-w-5xl gap-1 px-4 pb-2 sm:px-6">
        {tabs.map((t) => (
          <Link
            key={t.id}
            to={t.to}
            aria-current={t.id === active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold transition-colors',
              t.id === active ? 'bg-sky-deep/15 text-sky-deep' : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {member && (
        <p className="bg-lilac/20 px-4 py-1.5 text-center text-sm text-lilac-deep">
          Pratinjau: beginilah tampilan halaman ini untuk tamu yang belum masuk.
        </p>
      )}
    </header>
  )
}
