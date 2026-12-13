import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import type { Wallet, TransferInput } from '@/types/money'
import { authErrorMessage } from '@/utils/authErrors'
import { formatRupiah } from '@/utils/format'

interface Props {
  wallets: Wallet[]
  today: string
  onSubmit: (input: TransferInput) => Promise<void>
}

export function TransferForm({ wallets, today, onSubmit }: Props) {
  const [from, setFrom] = useState(wallets[0]?.id ?? '')
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = Number(amount)
  const source = wallets.find((w) => w.id === from)
  // Dompet pribadi hanya bisa ke dompet pribadi, dan sebaliknya.
  const targets = wallets.filter((w) => w.id !== from && w.is_private === (source?.is_private ?? false))
  const valid = from !== '' && to !== '' && to !== from && value >= 1 && date !== ''

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ from_wallet_id: from, to_wallet_id: to, amount: value, occurred_on: date, note: note.trim() })
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Select
        label="Dari dompet"
        value={from}
        onChange={(e) => {
          setFrom(e.target.value)
          setTo('')
        }}
      >
        {wallets.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
            {w.is_private ? ' (pribadi)' : ''}
          </option>
        ))}
      </Select>
      <Select label="Ke dompet" value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="">Pilih dompet tujuan</option>
        {targets.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </Select>
      <Input
        label="Jumlah (Rp)"
        required
        inputMode="numeric"
        autoComplete="off"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 12))}
        hint={value > 0 ? formatRupiah(value) : undefined}
      />
      <Input label="Tanggal" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      <Input label="Catatan (opsional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={busy} disabled={!valid}>
        Transfer
      </Button>
    </form>
  )
}
