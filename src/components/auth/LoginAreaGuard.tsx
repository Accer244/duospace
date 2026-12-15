import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Navigate, Outlet, useNavigate } from 'react-router-dom'
import { PinDialog } from '@/components/public/LoginGate'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { useAccess } from '@/hooks/useAccess'
import { hasLoginPass } from '@/lib/loginPass'

/*
 * Menjaga /login dan /forgot-password mengikuti pengaturan akses (Cerita > Akses masuk).
 *  - open                  : bebas.
 *  - pin / hidden + PIN    : harus punya tiket (PIN benar) atau diminta PIN di sini.
 *  - hidden tanpa PIN      : kembali ke halaman depan; pintunya ketuk logo 5x.
 * /reset-password dan /onboarding sengaja TIDAK dijaga (tautan email & undangan).
 * Ini penjaga tampilan, bukan keamanan sungguhan; perlindungan data tetap Supabase Auth + RLS.
 */
export function LoginAreaGuard() {
  const access = useAccess()
  const navigate = useNavigate()
  const [passed, setPassed] = useState(() => hasLoginPass())

  if (!access)
    return (
      <div className="grid place-items-center py-10">
        <Spinner className="size-8 text-sky-deep" />
      </div>
    )
  if (access.mode === 'open' || passed) return <Outlet />
  if (access.mode === 'pin' && !access.pin) return <Outlet />
  if (!access.pin) return <Navigate to="/" replace />

  return (
    <>
      <Card>
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full bg-lilac/20 text-lilac-deep">
            <Lock className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl sm:text-2xl">Halaman terkunci</h1>
            <p className="text-ink-soft">Masukkan PIN untuk membuka halaman masuk.</p>
          </div>
        </div>
        <Button className="mt-6 w-full" onClick={() => navigate('/', { replace: true })} variant="secondary">
          Kembali ke halaman depan
        </Button>
      </Card>
      <PinDialog open onClose={() => navigate('/', { replace: true })} onOk={() => setPassed(true)} />
    </>
  )
}
