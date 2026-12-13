import { useState } from 'react'
import { Input } from './Input'
import { dmyToIso, isoToDmy, maskDmy } from '@/utils/dateinput'

interface DateFieldProps {
  label: string
  /** Nilai "YYYY-MM-DD", atau "" bila kosong/belum valid. */
  value: string
  onChange: (iso: string) => void
  required?: boolean
}

/** Tanggal ditulis tanggal-bulan-tahun (14-03-2025), apa pun pengaturan bahasa perangkat. */
export function DateField({ label, value, onChange, required }: DateFieldProps) {
  const [text, setText] = useState(isoToDmy(value))
  const invalid = text.length === 10 && dmyToIso(text) === null
  return (
    <Input
      label={label}
      inputMode="numeric"
      autoComplete="off"
      placeholder="14-03-2025"
      maxLength={10}
      required={required}
      value={text}
      error={invalid ? 'Tanggal tidak valid.' : undefined}
      hint={invalid ? undefined : 'Format: tanggal-bulan-tahun'}
      onChange={(e) => {
        const next = maskDmy(e.target.value)
        setText(next)
        onChange(dmyToIso(next) ?? '')
      }}
    />
  )
}
