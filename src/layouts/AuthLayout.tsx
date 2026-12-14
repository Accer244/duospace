import { ArrowLeft } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { BrandMark } from '@/components/system/BrandMark'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between">
        <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sky-deep hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Cerita kami
        </Link>
        <div className="flex items-center gap-1">
          <Link to="/favorit" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-sky-deep hover:underline">
            Favorit Ray ❤️
          </Link>
          <ThemeToggle />
        </div>
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
        <div className="mb-8 flex items-center gap-3">
          <BrandMark size={40} />
          <div>
            <p className="text-lg font-bold tracking-tight">DUOSPACE</p>
            <p className="text-sm text-ink-soft">Your Private Shared Space.</p>
          </div>
        </div>
        <Outlet />
      </main>
    </div>
  )
}
