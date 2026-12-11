import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { CATEGORY_SUGGESTIONS, KIND_LABEL, type Transaction, type TransactionInput, type TransactionKind } from '@/types/money'
import { authErrorMessage } from '@/utils/authErrors'
import { formatRupiah } from '@/utils/format'

interface Props {
  transaction: Transaction | null
  /** Tanggal hari ini (Jakarta), nilai awal untuk transaksi baru. */
  today: string
  onSubmit: (input: TransactionInput) => Promise<void>
}

export function TransactionForm({ transaction, today, onSubmit }: Props) {
  const listId = useId()
  const [kind, setKind] = useState<TransactionKind>(transaction?.kind ?? 'expense')
  const [amount, setAmount] = useState(transaction?.amount.toString() ?? '')
  const [date, setDate] = useState(transaction?.occurred_on ?? today)
  const [category, setCategory] = useState(transaction?.category ?? '')
  const [note, setNote] = useState(transaction?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const value = Number(amount)
  const valid = value >= 1 && date !== ''

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ kind, amount: value, category: category.trim(), note: note.trim(), occurred_on: date })
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div role="group" aria-label="Jenis transaksi" className="grid grid-cols-2 gap-2">
        {(['expense', 'income'] as const).map((k) => (
          <Button key={k} variant={kind === k ? 'primary' : 'secondary'} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {KIND_LABEL[k]}
          </Button>
        ))}
      </div>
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
      <Input
        label="Kategori (opsional)"
        maxLength={40}
        list={listId}
        autoComplete="off"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
      />
      <datalist id={listId}>
        {CATEGORY_SUGGESTIONS[kind].map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Input label="Catatan (opsional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={busy} disabled={!valid}>
        Simpan
      </Button>
    </form>
  )
}
