import type { ComponentType } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { Spinner } from '@/components/ui/Spinner'
import { LoginAreaGuard } from '@/components/auth/LoginAreaGuard'
import { TermsGate } from '@/components/public/TermsGate'
import { GuestOnly, RequireMember, RequireNoWorkspace } from '@/components/auth/Guards'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RouteErrorPage } from '@/pages/RouteErrorPage'
import { reloadOnceForNewVersion, retry } from '@/lib/resilience'

// basename mengikuti base Vite ("/" saat dev, "/duospace/" saat build).
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

// Halaman dimuat saat dibuka agar unduhan awal lebih kecil.
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return async () => {
    try {
      // Jaringan HP sering putus sesaat: coba lagi dulu sebelum menyerah.
      return { Component: (await retry(load, 3, 400))[name] }
    } catch (e) {
      // Masih gagal: kemungkinan versi baru sudah terpasang dan berkas lama hilang; muat ulang sekali.
      if (reloadOnceForNewVersion()) return new Promise<never>(() => undefined)
      throw e
    }
  }
}

const loading = (
  <div className="grid min-h-dvh place-items-center">
    <Spinner />
  </div>
)

export const router = createBrowserRouter(
  [
    // Halaman depan: cerita kami untuk tamu; anggota yang sudah masuk dialihkan ke /dashboard.
    // Pintu persyaratan: tamu menyetujui dulu sebelum halaman depan atau halaman masuk dibuat.
    {
      element: <TermsGate />,
      errorElement: <RouteErrorPage />,
      hydrateFallbackElement: loading,
      children: [
        {
          path: '/turnamen',
          lazy: page(() => import('@/pages/TournamentPage'), 'TournamentPage'),
        },
        {
          path: '/ular-tangga',
          lazy: page(() => import('@/pages/LadderPage'), 'LadderPage'),
        },
        {
          path: '/love-blast',
          lazy: page(() => import('@/pages/LoveBlastPage'), 'LoveBlastPage'),
        },
        {
          path: '/galatama',
          lazy: page(() => import('@/pages/GalatamaPage'), 'GalatamaPage'),
        },
        {
          path: '/kontrakan',
          lazy: page(() => import('@/pages/KontrakanPage'), 'KontrakanPage'),
        },
        {
          path: '/rolet',
          lazy: page(() => import('@/pages/RoletPage'), 'RoletPage'),
        },
        {
          path: '/onit',
          lazy: page(() => import('@/pages/OnitPage'), 'OnitPage'),
        },
        {
          path: '/monopoli',
          lazy: page(() => import('@/pages/MonopolyPage'), 'MonopolyPage'),
        },
        {
          path: '/game',
          lazy: page(() => import('@/pages/GameMenuPage'), 'GameMenuPage'),
        },
        {
          path: '/catur',
          lazy: page(() => import('@/pages/GamePage'), 'GamePage'),
          errorElement: <RouteErrorPage />,
          hydrateFallbackElement: loading,
        },
        {
          path: '/',
          lazy: page(() => import('@/pages/StoryPage'), 'StoryPage'),
          errorElement: <RouteErrorPage />,
          hydrateFallbackElement: loading,
        },
        {
          element: <AuthLayout />,
          errorElement: <RouteErrorPage />,
          hydrateFallbackElement: loading,
          children: [
            {
              element: <GuestOnly />,
              children: [
                {
                  element: <LoginAreaGuard />,
                  children: [
                    { path: 'login', element: <LoginPage /> },
                    { path: 'forgot-password', lazy: page(() => import('@/pages/ForgotPasswordPage'), 'ForgotPasswordPage') },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    // Tautan pemulihan kata sandi dan penyiapan ruang hanya untuk akun yang sudah ada, jadi tanpa pintu persyaratan.
    {
      element: <AuthLayout />,
      errorElement: <RouteErrorPage />,
      hydrateFallbackElement: loading,
      children: [
        { path: 'reset-password', lazy: page(() => import('@/pages/ResetPasswordPage'), 'ResetPasswordPage') },
        { element: <RequireNoWorkspace />, children: [{ path: 'onboarding', lazy: page(() => import('@/pages/OnboardingPage'), 'OnboardingPage') }] },
      ],
    },
    {
      element: <RequireMember />,
      errorElement: <RouteErrorPage />,
      hydrateFallbackElement: loading,
      children: [{ element: <AppLayout />, children: [
        { path: 'dashboard', lazy: page(() => import('@/pages/DashboardPage'), 'DashboardPage') },
        { path: 'tasks', lazy: page(() => import('@/pages/TasksPage'), 'TasksPage') },
        { path: 'calendar', lazy: page(() => import('@/pages/CalendarPage'), 'CalendarPage') },
        { path: 'notebook', lazy: page(() => import('@/pages/NotebookPage'), 'NotebookPage') },
        { path: 'wishlist', lazy: page(() => import('@/pages/WishlistPage'), 'WishlistPage') },
        { path: 'money', lazy: page(() => import('@/pages/MoneyPage'), 'MoneyPage') },
        { path: 'goals', lazy: page(() => import('@/pages/GoalsPage'), 'GoalsPage') },
        { path: 'spinner', lazy: page(() => import('@/pages/SpinnerPage'), 'SpinnerPage') },
        { path: 'gallery', lazy: page(() => import('@/pages/GalleryPage'), 'GalleryPage') },
        { path: 'cerita', lazy: page(() => import('@/pages/StoryEditorPage'), 'StoryEditorPage') },
        { path: 'turnamen-admin', lazy: page(() => import('@/pages/TournamentPage'), 'TournamentAdminPage') },
        { path: 'rolet-admin', lazy: page(() => import('@/pages/RoletPage'), 'RoletAdminPage') },
        { path: 'chat', lazy: page(() => import('@/pages/ChatPage'), 'ChatPage') },
        { path: 'kesehatan', lazy: page(() => import('@/pages/HealthPage'), 'HealthPage') },
        { path: 'settings', lazy: page(() => import('@/pages/SettingsPage'), 'SettingsPage') },
        { path: '*', element: <NotFoundPage /> },
      ] }],
    },
  ],
  { basename },
)
