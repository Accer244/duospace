import { ArrowLeft } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { BrandMark } from '@/components/system/BrandMark'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

/** Panel seni: dua lingkaran yang bertemu. Terang = gradasi lembut, gelap = bola cahaya berbintang. */
function Art({ compact = false }: { compact?: boolean }) {
  return (
    <div aria-hidden="true" className={`auth-art relative overflow-hidden ${compact ? 'h-44 rounded-3xl' : 'h-full'}`}>
      <span className="auth-stars" />
      <span className="auth-ring auth-ring-a" />
      <span className="auth-ring auth-ring-b" />
      <span className="auth-orb auth-orb-a" />
      <span className="auth-orb auth-orb-b" />
    </div>
  )
}

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden lg:block">
        <Art />
        <div className="absolute inset-x-0 top-0 flex items-center gap-3 p-14">
          <BrandMark size={40} />
          <p className="text-lg font-bold tracking-tight">DUOSPACE</p>
        </div>
        <div className="absolute inset-x-0 bottom-0 max-w-md p-14">
          <p className="text-4xl leading-tight font-bold tracking-tight">
            Dua orang,
            <br />
            satu ruang.
          </p>
          <p className="mt-3 text-ink-soft">Tempat pribadi untuk cerita, rencana, dan hal-hal kecil yang kalian simpan berdua.</p>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col px-4 py-6 sm:px-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sky-deep hover:underline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Dashboard
          </Link>
          <ThemeToggle />
        </div>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-6">
          <div className="lg:hidden">
            <Art compact />
          </div>
          <div className="mt-6 mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark size={40} />
            <div>
              <p className="text-lg font-bold tracking-tight">DUOSPACE</p>
              <p className="text-sm text-ink-soft">Your Private Shared Space.</p>
            </div>
          </div>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
