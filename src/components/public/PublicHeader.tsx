import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { LoginLink, PinDialog } from '@/components/public/LoginGate'
import { BrandMark } from '@/components/system/BrandMark'
import { useAccess, useSecretTaps } from '@/hooks/useAccess'
import { grantLoginPass } from '@/lib/loginPass'

interface Props {
  /** Anggota yang sedang melihat pratinjau; tamu = false. */
  member: boolean
  /** Tujuan tombol "Kembali" untuk anggota. */
  backTo: string
}

/** Kepala halaman depan: merek, tema, dan tombol Masuk (anggota: Kembali). */
export function PublicHeader({ member, backTo }: Props) {
  const access = useAccess()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  // Tombol Masuk disembunyikan: pintunya ketuk logo 5 kali (minta PIN bila ada).
  const tap = useSecretTaps(() => {
    if (access?.pin) setAsking(true)
    else {
      grantLoginPass()
      navigate('/login')
    }
  }, !member && access?.mode === 'hidden')
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-mist/85 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <span className="flex items-center gap-2.5 font-bold tracking-tight select-none" onClick={tap}>
          <BrandMark size={28} />
          DUOSPACE
        </span>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          {member ? (
            <Link
              to={backTo}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sky-deep px-5 text-sm font-semibold text-on-accent transition-colors hover:bg-ink"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Kembali
            </Link>
          ) : (
            <LoginLink className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sky-deep px-5 text-sm font-semibold text-on-accent transition-colors hover:bg-ink">
              Masuk
            </LoginLink>
          )}
        </div>
      </div>
      <PinDialog open={asking} onClose={() => setAsking(false)} onOk={() => navigate('/login')} />
      {member && (
        <p className="bg-lilac/20 px-4 py-1.5 text-center text-sm text-lilac-deep">
          Pratinjau: beginilah tampilan halaman ini untuk tamu yang belum masuk.
        </p>
      )}
    </header>
  )
}
