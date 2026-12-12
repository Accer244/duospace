import { Outlet, useMatch } from 'react-router-dom'
import { BrandMark } from '@/components/system/BrandMark'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

export function AuthLayout() {
  const isLogin = useMatch('/login') !== null
  return (
    <div className="flex min-h-dvh flex-col px-4 py-6 sm:px-6">
      <div className="flex justify-end">
        <ThemeToggle />
      </div>
      <main className={`mx-auto flex w-full max-w-md flex-1 ${isLogin ? 'lg:max-w-4xl' : ''} flex-col justify-center py-8`}>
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
