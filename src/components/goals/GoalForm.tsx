import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Select, Textarea } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { CADENCE_LABEL, type Cadence, type Goal, type GoalInput } from '@/types/goals'
import { authErrorMessage } from '@/utils/authErrors'
import { formatRupiah } from '@/utils/format'

interface Props {
  goal: Goal | null
  onSubmit: (input: GoalInput) => Promise<void>
}

export function GoalForm({ goal, onSubmit }: Props) {
  const [title, setTitle] = useState(goal?.title ?? '')
  const [description, setDescription] = useState(goal?.description ?? '')
  const [cadence, setCadence] = useState<Cadence>(goal?.cadence ?? 'once')
  const [amount, setAmount] = useState(goal?.target_amount?.toString() ?? '')
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const [isPrivate, setPrivate] = useState(goal?.is_private ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const once = cadence === 'once'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit({
        title: title.trim(),
        description,
        cadence,
        target_amount: once && amount !== '' ? Number(amount) : null,
        deadline: once && deadline ? deadline : null,
        is_private: isPrivate,
      })
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Input label="Nama target" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Textarea label="Deskripsi (opsional)" maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
      <Select label="Jenis" value={cadence} disabled={goal !== null} onChange={(e) => setCadence(e.target.value as Cadence)}>
        {Object.entries(CADENCE_LABEL).map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </Select>
      {goal && <p className="-mt-2 text-sm text-ink-soft">Jenis tidak bisa diubah setelah target dibuat.</p>}
      {once && (
        <>
          <Input
            label="Nominal yang dikumpulkan (Rp, opsional)"
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 12))}
            hint={amount ? formatRupiah(Number(amount)) : 'Kosongkan bila target bukan soal uang.'}
          />
          <Input label="Tenggat (opsional)" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </>
      )}
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" checked={isPrivate} onChange={(e) => setPrivate(e.target.checked)} />
        Pribadi (hanya kamu yang bisa melihat)
      </label>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <Button type="submit" className="w-full" loading={busy} disabled={!title.trim() || (once && amount !== '' && Number(amount) < 1)}>
        Simpan
      </Button>
    </form>
  )
}
