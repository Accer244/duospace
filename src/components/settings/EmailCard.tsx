import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { requestEmailChange, resendEmailChange } from '@/services/workspaceService'
import { authErrorMessage } from '@/utils/authErrors'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function EmailCard() {
  const { session } = useAuth()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const user = session?.user
  if (!user) return null
  const pending = user.new_email ?? null

  const run = async (action: () => Promise<void>, title: string) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      toast({ tone: 'success', title, description: 'Periksa kotak masuk (dan folder spam) untuk tautan konfirmasi.' })
      return true
    } catch (err) {
      setError(authErrorMessage(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next = email.trim().toLowerCase()
    if (!EMAIL_RE.test(next)) return setError('Format email tidak valid.')
    if (next === (user.email ?? '').toLowerCase()) return setError('Email baru sama dengan email saat ini.')
    if (await run(() => requestEmailChange(next), 'Tautan konfirmasi dikirim')) setEmail('')
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">
        Email saat ini: <span className="font-semibold break-all text-ink">{user.email}</span>
      </p>
      {pending && (
        <div role="status" className="rounded-2xl bg-surface-2 p-4 text-sm">
          <p>
            Menunggu konfirmasi untuk <span className="font-semibold break-all">{pending}</span>. Email lama tetap dipakai sampai dikonfirmasi.
          </p>
          <Button variant="secondary" className="mt-3" loading={busy} onClick={() => void run(() => resendEmailChange(pending), 'Tautan dikirim ulang')}>
            Kirim ulang tautan
          </Button>
        </div>
      )}
      <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(e) => void submit(e)} noValidate>
        <div className="min-w-0 flex-1">
          <Input label="Email baru" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Button type="submit" loading={busy} disabled={!email.trim()}>
          Ganti email
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <p className="text-sm text-ink-soft">
        Supabase biasanya meminta konfirmasi dari email lama dan email baru. Buka tautan di keduanya, lalu masuk dengan email baru.
      </p>
    </div>
  )
}
