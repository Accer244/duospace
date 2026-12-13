import { Outlet, ScrollRestoration, useLocation, useNavigation } from 'react-router-dom'
import { ReminderWatcher } from '@/components/calendar/ReminderWatcher'
import { BottomNav } from '@/components/layout/BottomNav'
import { Header } from '@/components/layout/Header'
import { Sidebar } from '@/components/layout/Sidebar'
import { useUnreadChat } from '@/hooks/useUnreadChat'
import { cn } from '@/utils/cn'

export function AppLayout() {
  // Obrolan memakai tinggi layar penuh (seperti aplikasi chat); halaman lain mengalir biasa.
  const unread = useUnreadChat()
  const { pathname } = useLocation()
  // Selama modul halaman tujuan diunduh, halaman lama tetap tampil; beri tanda bahwa perpindahan sedang berjalan.
  const pending = useNavigation().state === 'loading'
  const chat = pathname === '/chat'
  return (
    <div className={cn('group/app', chat ? 'flex h-dvh overflow-hidden' : 'min-h-dvh lg:flex')}>
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-surface focus:px-4 focus:py-2"
      >
        Lewati ke konten
      </a>
      {pending && <div aria-hidden="true" className="nav-progress fixed inset-x-0 top-0 z-[70] h-0.5 bg-sky-deep" />}
      <Sidebar unread={unread} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Header />
        <main
          id="konten"
          aria-busy={pending || undefined}
          className={cn(
            'mx-auto w-full flex-1 transition-opacity',
            pending ? 'opacity-60 delay-150 duration-200' : 'duration-150',
            chat
              ? // Bottom nav HP (3,5rem) disembunyikan saat mengetik, jadi ruangnya dikembalikan.
                'flex min-h-0 max-w-6xl flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] group-has-[#pesan:focus]/app:pb-0 sm:px-6 sm:pt-4 lg:px-10 lg:pt-6 lg:pb-6'
              : 'max-w-5xl px-4 pt-8 pb-28 sm:px-6 lg:px-10 lg:pb-12',
          )}
        >
          {/* key = rute, sehingga animasi masuk diputar ulang tiap pindah halaman. */}
          <div key={pathname} className={cn('page-enter', chat && 'flex min-h-0 flex-1 flex-col')}>
            <Outlet />
          </div>
        </main>
      </div>
      <BottomNav unread={unread} />
      <ReminderWatcher />
      <ScrollRestoration />
    </div>
  )
}
