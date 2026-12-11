import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/hooks/useAuth'

/*
 * Guard ini hanya mengatur navigasi. Perlindungan data yang sebenarnya ada di RLS database.
 */
function FullScreen({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-dvh place-items-center px-4">{children}</div>
}

function Loading() {
  return (
    <FullScreen>
      <Spinner className="size-8 text-sky-deep" />
    </FullScreen>
  )
}

function LoadError({ message }: { message: string }) {
  const { refresh, signOut } = useAuth()
  return (
    <FullScreen>
      <Card className="w-full max-w-md" role="alert">
        <h1 className="text-xl">Ruang tidak bisa dimuat</h1>
        <p className="mt-2 text-ink-soft">{message}</p>
        <div className="mt-5 flex gap-2">
          <Button onClick={() => void refresh()}>Coba lagi</Button>
          <Button variant="secondary" onClick={() => void signOut()}>
            Keluar
          </Button>
        </div>
      </Card>
    </FullScreen>
  )
}

export function RequireMember() {
  const { loading, session, membership, error } = useAuth()
  const location = useLocation()
  if (loading) return <Loading />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  // Data yang sudah termuat tetap dipakai walau muat ulang di latar gagal.
  if (error && !membership) return <LoadError message={error} />
  if (!membership) return <Navigate to="/onboarding" replace />
  return <Outlet />
}

export function RequireNoWorkspace() {
  const { loading, session, membership, error } = useAuth()
  if (loading) return <Loading />
  if (!session) return <Navigate to="/login" replace />
  if (error) return <LoadError message={error} />
  if (membership) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

export function GuestOnly() {
  const { loading, session } = useAuth()
  const location = useLocation()
  if (loading) return <Loading />
  const from = (location.state as { from?: string } | null)?.from
  if (session) return <Navigate to={from ?? '/dashboard'} replace />
  return <Outlet />
}
