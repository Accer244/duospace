import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { playLoginTransition } from '@/lib/loginTransition'
import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'
import { clearLoginFailures, lockMessage, loginLockSeconds, reportLoginFailure } from '@/services/loginGateService'
import { authErrorMessage } from '@/utils/authErrors'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(env.configProblem)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const mail = email.trim()
    try {
      const locked = await loginLockSeconds(mail)
      if (locked > 0) {
        setError(lockMessage(locked))
        setBusy(false)
        return
      }
      const { error } = await getSupabase().auth.signInWithPassword({ email: mail, password })
      if (error) {
        if (/Invalid login credentials/i.test(error.message)) {
          const after = await reportLoginFailure(mail)
          if (after > 0) throw new Error('LOGIN_LOCKED:' + after)
        }
        throw error
      }
      void clearLoginFailures()
      // Animasi sukses diputar di lapisan global, karena GuestOnly segera melepas halaman ini.
      playLoginTransition()
    } catch (err) {
      const raw = (err as { message?: string } | null)?.message ?? ''
      const lock = /^LOGIN_LOCKED:(\d+)$/.exec(raw)
      // Pesan dari hook Supabase Auth (bila diaktifkan) sudah berbahasa Indonesia dan ditampilkan apa adanya.
      setError(lock ? lockMessage(Number(lock[1])) : raw.startsWith('Login terkunci') ? raw : authErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Card>
      {busy && <div aria-hidden="true" className="login-bar fixed inset-x-0 top-0 z-[70] h-1 bg-sky-deep" />}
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
        <Button type="submit" className="w-full" loading={busy} sweep disabled={!env.isSupabaseConfigured}>
          {busy ? 'Memeriksa…' : 'Masuk'}
        </Button>
      </form>

      <Link to="/forgot-password" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-sky-deep hover:underline">
        Lupa kata sandi?
      </Link>
    </Card>
  )
}
