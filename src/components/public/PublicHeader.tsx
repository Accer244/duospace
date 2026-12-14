import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { BrandMark } from '@/components/system/BrandMark'

interface Props {
  /** Anggota yang sedang melihat pratinjau; tamu = false. */
  member: boolean
  /** Tujuan tombol "Kembali" untuk anggota. */
  backTo: string
}

/** Kepala halaman depan: merek, tema, dan tombol Masuk (anggota: Kembali). */
export function PublicHeader({ member, backTo }: Props) {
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
      {member && (
        <p className="bg-lilac/20 px-4 py-1.5 text-center text-sm text-lilac-deep">
          Pratinjau: beginilah tampilan halaman ini untuk tamu yang belum masuk.
        </p>
      )}
    </header>
  )
}
