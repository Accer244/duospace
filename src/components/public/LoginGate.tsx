import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useAccess } from '@/hooks/useAccess'
import { grantLoginPass } from '@/lib/loginPass'
import { checkPin } from '@/services/accessService'

const MESSAGE = {
  wrong: 'PIN salah. Tiga kali salah mengunci selama 5 jam.',
  error: 'Tidak bisa memeriksa PIN sekarang. Coba lagi.',
} as const

function lockedMessage(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.ceil((seconds % 3600) / 60)
  const left = h > 0 ? `${h} jam${m > 0 ? ` ${m} menit` : ''}` : `${Math.max(1, m)} menit`
  return `Terlalu banyak PIN salah. Coba lagi dalam ${left}.`
}

export function PinDialog({ open, onClose, onOk }: { open: boolean; onClose: () => void; onOk: () => void }) {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setPin('')
      setError(null)
    }
  }, [open])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const r = await checkPin(pin)
      if (r === 'ok') {
        grantLoginPass()
        onOk()
      }
      else {
        setError(r === 'wrong' ? MESSAGE.wrong : lockedMessage(r.locked))
        setPin('')
      }
    } catch {
      setError(MESSAGE.error)
    }
    setBusy(false)
  }
  return (
    <Modal open={open} onClose={onClose} title="Masukkan PIN" description="Hanya untuk kami berdua.">
      {open && (
        <form className="space-y-4" onSubmit={submit}>
          <Input
            label="PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            error={error ?? undefined}
          />
          <Button type="submit" className="w-full" loading={busy} disabled={pin.length < 4}>
            Buka
          </Button>
        </form>
      )}
    </Modal>
  )
}

/** Tombol/tautan Masuk yang mengikuti mode akses: biasa, minta PIN, atau tidak tampil. */
export function LoginLink({ className, children }: { className: string; children: ReactNode }) {
  const access = useAccess()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  if (!access || access.mode === 'hidden') return null
  if (access.mode === 'open')
    return (
      <Link to="/login" className={className}>
        {children}
      </Link>
    )
  return (
    <>
      <button type="button" className={className} onClick={() => setAsking(true)}>
        {children}
      </button>
      <PinDialog open={asking} onClose={() => setAsking(false)} onOk={() => navigate('/login')} />
    </>
  )
}
