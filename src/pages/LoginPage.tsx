import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { PhotoSlider } from '@/components/auth/PhotoSlider'
import { useLoginPhotos } from '@/hooks/useLoginPhotos'
import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'
import { authErrorMessage } from '@/utils/authErrors'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(env.configProblem)

  const photos = useLoginPhotos()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      // Pengalihan ditangani GuestOnly setelah sesi tersimpan.
    } catch (err) {
      setError(authErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className={photos.length ? 'grid gap-6 lg:grid-cols-2' : 'mx-auto w-full max-w-md'}>
      {photos.length > 0 && <PhotoSlider photos={photos} />}
      <Card>
        <h1 className="text-2xl sm:text-2xl">Masuk</h1>
        <p className="mt-1 text-ink-soft">Gunakan akun yang terdaftar di ruang kalian.</p>

        <form className="mt-6 space-y-4" onSubmit={submit}>
          <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input
            label="Kata sandi"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" loading={busy} disabled={!env.isSupabaseConfigured}>
            Masuk
          </Button>
        </form>

        <Link to="/forgot-password" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-sky-deep hover:underline">
          Lupa kata sandi?
        </Link>
      </Card>
    </div>
  )
}
