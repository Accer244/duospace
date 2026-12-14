import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { WALLET_KIND_LABEL, type Wallet, type WalletInput, type WalletKind } from '@/types/money'
import { authErrorMessage } from '@/utils/authErrors'
import { formatRupiah } from '@/utils/format'

interface Props {
  wallet: Wallet | null
  onSubmit: (input: WalletInput) => Promise<void>
  onArchive?: () => Promise<void>
  onDelete?: () => void
}

export function WalletForm({ wallet, onSubmit, onArchive, onDelete }: Props) {
  const [name, setName] = useState(wallet?.name ?? '')
  const [kind, setKind] = useState<WalletKind>(wallet?.kind ?? 'bank')
  const [opening, setOpening] = useState(wallet ? String(wallet.opening_balance) : '')
  const [isPrivate, setIsPrivate] = useState(wallet?.is_private ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const balance = Number(opening || '0')

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) void run(() => onSubmit({ name: name.trim(), kind, opening_balance: balance, is_private: isPrivate }))
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Input label="Nama dompet" required maxLength={40} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      <Select label="Jenis" value={kind} onChange={(e) => setKind(e.target.value as WalletKind)}>
        {(Object.keys(WALLET_KIND_LABEL) as WalletKind[]).map((k) => (
          <option key={k} value={k}>
            {WALLET_KIND_LABEL[k]}
          </option>
        ))}
      </Select>
      <Input
        label="Saldo awal (Rp)"
        inputMode="numeric"
        autoComplete="off"
        value={opening}
        onChange={(e) => setOpening(e.target.value.replace(/\D/g, '').slice(0, 12))}
        hint={balance > 0 ? formatRupiah(balance) : 'Kosongkan bila mulai dari nol.'}
      />
      {wallet ? (
        wallet.is_private && <p className="text-sm text-ink-soft">Dompet pribadi: hanya kamu yang melihat dompet ini dan transaksinya.</p>
      ) : (
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 size-4" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
          <span>
            <span className="font-semibold">Dompet pribadi</span>
            <span className="block text-ink-soft">
              Hanya kamu yang melihat dompet ini dan transaksinya. Tidak bisa diubah setelah dibuat.
            </span>
          </span>
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={busy} disabled={!name.trim()}>
        Simpan
      </Button>
      {wallet && onArchive && (
        <Button variant="secondary" className="w-full" disabled={busy} onClick={() => void run(onArchive)}>
          Arsipkan dompet
        </Button>
      )}
      {wallet && onDelete && (
        <Button variant="danger" className="w-full" disabled={busy} onClick={onDelete}>
          Hapus dompet
        </Button>
      )}
    </form>
  )
}
