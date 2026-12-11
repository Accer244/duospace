import { Outlet } from 'react-router-dom'
import { ReminderWatcher } from '@/components/calendar/ReminderWatcher'
import { BottomNav } from '@/components/layout/BottomNav'
import { Header } from '@/components/layout/Header'
import { Sidebar } from '@/components/layout/Sidebar'

export function AppLayout() {
  return (
    <div className="min-h-dvh lg:flex">
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-surface focus:px-4 focus:py-2"
      >
        Lewati ke konten
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main id="konten" className="mx-auto w-full max-w-5xl flex-1 px-4 pt-8 pb-28 sm:px-6 lg:px-10 lg:pb-12">
          <Outlet />
        </main>
      </div>
      <BottomNav />
      <ReminderWatcher />
    </div>
  )
}
