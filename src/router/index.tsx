import type { ComponentType } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { Spinner } from '@/components/ui/Spinner'
import { GuestOnly, RequireMember, RequireNoWorkspace } from '@/components/auth/Guards'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RouteErrorPage } from '@/pages/RouteErrorPage'

// basename mengikuti base Vite ("/" saat dev, "/duospace/" saat build).
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

// Halaman dimuat saat dibuka agar unduhan awal lebih kecil.
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return async () => ({ Component: (await load())[name] })
}

const loading = (
  <div className="grid min-h-dvh place-items-center">
    <Spinner />
  </div>
)

export const router = createBrowserRouter(
  [
    // Halaman depan: cerita kami untuk tamu; anggota yang sudah masuk dialihkan ke /dashboard.
    {
      path: '/',
      lazy: page(() => import('@/pages/StoryPage'), 'StoryPage'),
      errorElement: <RouteErrorPage />,
      hydrateFallbackElement: loading,
    },
    {
      path: '/favorit',
      lazy: page(() => import('@/pages/FavoritePage'), 'FavoritePage'),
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
            { path: 'login', element: <LoginPage /> },
            { path: 'forgot-password', lazy: page(() => import('@/pages/ForgotPasswordPage'), 'ForgotPasswordPage') },
          ],
        },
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
        { path: 'gallery', lazy: page(() => import('@/pages/GalleryPage'), 'GalleryPage') },
        { path: 'cerita', lazy: page(() => import('@/pages/StoryEditorPage'), 'StoryEditorPage') },
        { path: 'favorit-kelola', lazy: page(() => import('@/pages/FavoriteEditorPage'), 'FavoriteEditorPage') },
        { path: 'chat', lazy: page(() => import('@/pages/ChatPage'), 'ChatPage') },
        { path: 'settings', lazy: page(() => import('@/pages/SettingsPage'), 'SettingsPage') },
        { path: '*', element: <NotFoundPage /> },
      ] }],
    },
  ],
  { basename },
)
