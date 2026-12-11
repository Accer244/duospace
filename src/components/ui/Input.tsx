import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
}

export function Input({ label, hint, error, className, id, type, ...rest }: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const msgId = `${inputId}-msg`
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
      <input
        type={isPassword && show ? 'text' : type}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? msgId : undefined}
        className={cn(
          'min-h-11 w-full rounded-2xl border border-line bg-surface px-4 text-ink placeholder:text-ink-soft/70',
          'focus:border-sky-deep focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70',
          error && 'border-bad',
          isPassword && 'pr-12',
          className,
        )}
        {...rest}
      />
      {isPassword && (
        <button
          type="button"
          onClick={() => setShow(!show)}
          aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          aria-pressed={show}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-2xl text-ink-soft"
        >
          {show ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      )}
      </div>
      {(error || hint) && (
        <p id={msgId} className={cn('text-sm', error ? 'text-bad' : 'text-ink-soft')}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}
