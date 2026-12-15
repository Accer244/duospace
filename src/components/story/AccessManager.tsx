import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/hooks/useToast'
import { getAccess, saveAccess, type AccessMode } from '@/services/accessService'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'

const OPTIONS: { value: AccessMode; title: string; text: string }[] = [
  { value: 'open', title: 'Tampil biasa', text: 'Tombol Masuk terlihat dan langsung ke halaman masuk.' },
  { value: 'pin', title: 'Minta PIN', text: 'Tombol Masuk terlihat, tapi harus mengisi PIN dulu.' },
  { value: 'hidden', title: 'Disembunyikan', text: 'Tidak ada tombol Masuk. Ketuk logo DUOSPACE 5 kali untuk membukanya (minta PIN bila kamu membuatnya).' },
]

/** Pengaturan tombol Masuk di halaman depan. */
export function AccessManager() {
  const toast = useToast()
  const [state, setState] = useState<{ mode: AccessMode; has_pin: boolean } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setMode] = useState<AccessMode>('open')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = () =>
    getAccess().then(
      (a) => {
        setState(a)
        setMode(a.mode)
        setLoadError(null)
      },
      (e) => setLoadError(authErrorMessage(e)),
    )
  useEffect(() => {
    void load()
  }, [])

  const needsPin = mode === 'pin' && !state?.has_pin
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await saveAccess(mode, pin || null)
      toast({ tone: 'success', title: 'Pengaturan akses disimpan' })
      setPin('')
      await load()
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <div className="mt-12 border-t border-line pt-8">
      <h2 className="text-2xl">Akses halaman depan</h2>
      <p className="mt-1 text-ink-soft">
        Atur tombol Masuk di halaman depan. Ini menyembunyikan pintunya, bukan mengunci rumahnya: alamat /login tetap bisa dibuka langsung, dan kunci yang sebenarnya tetap email dan kata sandi.
      </p>
      <Card className="mt-6">
        {loadError ? (
          <p role="alert" className="text-bad">
            {loadError}
          </p>
        ) : !state ? (
          <p className="text-ink-soft">Memuat…</p>
        ) : (
          <form className="space-y-5" onSubmit={submit}>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-semibold">Tombol Masuk</legend>
              {OPTIONS.map((o) => (
                <label
                  key={o.value}
                  className={cn('flex cursor-pointer gap-3 rounded-2xl border p-4 transition-colors', mode === o.value ? 'border-sky-deep bg-sky-deep/5' : 'border-line hover:bg-surface-2')}
                >
                  <input type="radio" name="akses" value={o.value} checked={mode === o.value} onChange={() => setMode(o.value)} className="mt-1 accent-sky-deep" />
                  <span>
                    <span className="block font-semibold">{o.title}</span>
                    <span className="block text-sm text-ink-soft">{o.text}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {mode !== 'open' && (
              <Input
                label={state.has_pin ? 'PIN baru (kosongkan bila tidak diganti)' : mode === 'pin' ? 'PIN (4 sampai 8 angka)' : 'PIN (opsional, 4 sampai 8 angka)'}
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={8}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                hint="PIN disimpan terenkripsi di database dan hanya diperiksa di server. Tiga kali salah mengunci pemeriksaan PIN selama 5 jam, untuk semua orang termasuk kamu."
              />
            )}
            {mode === 'open' && state.has_pin && <p className="text-sm text-ink-soft">Memilih "Tampil biasa" menghapus PIN yang tersimpan.</p>}
            {error && (
              <p role="alert" className="text-sm text-bad">
                {error}
              </p>
            )}
            <Button type="submit" loading={busy} disabled={needsPin && pin.length < 4}>
              Simpan
            </Button>
          </form>
        )}
      </Card>
    </div>
  )
}
