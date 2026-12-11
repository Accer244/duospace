import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { getSupabase } from '@/lib/supabase'
import { authErrorMessage } from '@/utils/authErrors'

/** Tujuan tautan email. Supabase menukar ?code= menjadi sesi sebelum formulir ditampilkan. */
export function ResetPasswordPage() {
  const { loading, session } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  // Alasan penolakan dari Supabase dikirim lewat URL.
  const [linkError] = useState(() => new URLSearchParams(window.location.hash.slice(1) || window.location.search).get('error_description'))
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password !== repeat) {
      setError('Ulangan kata sandi tidak sama.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { error } = await getSupabase().auth.updateUser({ password })
      if (error) throw error
      toast({ tone: 'success', title: 'Kata sandi diperbarui' })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(authErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Card>
      <h1 className="text-2xl sm:text-2xl">Kata sandi baru</h1>
      {loading ? (
        <Spinner className="mt-6 size-6" />
      ) : !session ? (
        <>
          <p role="alert" className="mt-4">
            Tautan tidak berlaku atau sudah kedaluwarsa. Minta tautan baru.{linkError && ` (${linkError})`}
          </p>
          <Link to="/forgot-password" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-sky-deep hover:underline">
            Minta tautan baru
          </Link>
        </>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <Input
            label="Kata sandi baru"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            hint="Minimal 8 karakter."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="Ulangi kata sandi"
            type="password"
            autoComplete="new-password"
            required
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" loading={busy}>
            Simpan kata sandi
          </Button>
        </form>
      )}
    </Card>
  )
}
