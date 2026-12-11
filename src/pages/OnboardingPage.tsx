import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/hooks/useAuth'
import { createWorkspace, joinWorkspace, workspaceExists } from '@/services/workspaceService'
import { authErrorMessage } from '@/utils/authErrors'

/** Akun pertama membuat ruang; akun kedua bergabung memakai kode undangan. */
export function OnboardingPage() {
  const { refresh, signOut, session } = useAuth()
  const [exists, setExists] = useState<boolean | null>(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const check = useCallback(() => {
    workspaceExists().then(
      (v) => {
        setExists(v)
        setError(null)
      },
      (e) => setError(authErrorMessage(e)),
    )
  }, [])

  useEffect(check, [check])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await (exists ? joinWorkspace(value) : createWorkspace(value))
      await refresh()
    } catch (err) {
      // Pasangan lebih dulu membuat ruang: ganti ke formulir gabung.
      if ((err as { message?: string }).message?.includes('WORKSPACE_EXISTS')) {
        setExists(true)
        setValue('')
      }
      setError(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h1 className="text-2xl sm:text-2xl">{exists ? 'Gabung ke ruang' : 'Buat ruang kalian'}</h1>
      <p className="mt-1 text-sm break-all text-ink-soft">Masuk sebagai {session?.user.email}</p>

      {exists === null ? (
        !error && <Spinner className="mt-6 size-6" />
      ) : (
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <Input
            label={exists ? 'Kode undangan' : 'Nama ruang'}
            hint={exists ? 'Minta kode dari pasanganmu (menu Pengaturan).' : 'Contoh: Rumah Kita.'}
            required
            maxLength={exists ? 20 : 60}
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button type="submit" className="w-full" loading={busy} disabled={!value.trim()}>
            {exists ? 'Gabung' : 'Buat ruang'}
          </Button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm text-bad">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {exists === null && error && (
          <Button variant="secondary" onClick={check}>
            Coba lagi
          </Button>
        )}
        <Button variant="quiet" onClick={() => void signOut()}>
          Keluar
        </Button>
      </div>
    </Card>
  )
}
