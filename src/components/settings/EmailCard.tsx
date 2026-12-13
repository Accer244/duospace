import { Info } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { SettingsCard } from '@/components/settings/SettingsLayout'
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
    <SettingsCard
      title="Email"
      description="Dipakai untuk masuk."
      noValidate
      onSubmit={(e) => void submit(e)}
      footer={
        <Button type="submit" className="max-sm:w-full" loading={busy} disabled={!email.trim()}>
          Ganti email
        </Button>
      }
    >
      <div>
        <p className="text-sm font-semibold">Email saat ini</p>
        <p className="mt-1.5 rounded-2xl bg-surface-2 px-4 py-3 break-all">{user.email}</p>
      </div>
      {pending && (
        <div role="status" className="rounded-2xl border border-line bg-surface-2 p-4 text-sm">
          <p>
            Menunggu konfirmasi untuk <span className="font-semibold break-all">{pending}</span>. Email lama tetap dipakai sampai dikonfirmasi.
          </p>
          <Button variant="secondary" className="mt-3 max-sm:w-full" loading={busy} onClick={() => void run(() => resendEmailChange(pending), 'Tautan dikirim ulang')}>
            Kirim ulang tautan
          </Button>
        </div>
      )}
      <div className="space-y-2">
        <Input label="Email baru" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </div>
      <p className="flex gap-2 text-sm text-ink-soft">
        <Info className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
        Supabase biasanya meminta konfirmasi dari email lama dan email baru. Buka tautan di keduanya, lalu masuk dengan email baru.
      </p>
    </SettingsCard>
  )
}
