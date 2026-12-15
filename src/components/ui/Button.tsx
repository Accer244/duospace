import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  loading?: boolean
  /** Saat loading, tampilkan kilau yang bergerak kiri ke kanan, bukan spinner. */
  sweep?: boolean
}

const variants: Record<Variant, string> = {
  primary: 'bg-sky-deep text-on-accent hover:bg-ink',
  secondary: 'border border-line bg-surface text-ink hover:bg-surface-2',
  quiet: 'bg-transparent text-sky-deep hover:bg-sky/10',
  danger: 'bg-bad text-on-accent hover:opacity-90',
}

export function Button({ variant = 'primary', loading = false, sweep = false, disabled, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        loading && sweep && 'relative overflow-hidden disabled:opacity-100',
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...rest}
    >
      {loading && sweep && <span aria-hidden="true" className="btn-sweep" />}
      {loading && !sweep && <Spinner />}
      {children}
    </button>
  )
}
