import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { getSupabase } from '@/lib/supabase'
import { authErrorMessage } from '@/utils/authErrors'
import { formatTime } from '@/utils/datetime'
import { recordReset, resetBlockedUntil, RESET_MAX } from '@/utils/resetLimit'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const blocked = resetBlockedUntil()
    if (blocked) {
      setError(`Tautan sudah dikirim ${RESET_MAX} kali. Coba lagi setelah pukul ${formatTime(new Date(blocked))} WIB.`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}reset-password`
      const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), { redirectTo })
      if (error) throw error
      recordReset()
      setSent(true)
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h1 className="text-2xl sm:text-2xl">Lupa kata sandi</h1>
      {sent ? (
        <p role="status" className="mt-4">
          Jika email itu terdaftar, tautan atur ulang sudah dikirim. Buka tautan terbaru dari email tersebut.
        </p>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" loading={busy}>
            Kirim tautan
          </Button>
        </form>
      )}
      <Link to="/login" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-sky-deep hover:underline">
        Kembali ke halaman masuk
      </Link>
    </Card>
  )
}
