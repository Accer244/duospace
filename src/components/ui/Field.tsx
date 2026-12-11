import { useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

const control = 'min-h-11 w-full rounded-2xl border border-line bg-surface px-4 text-ink focus:border-sky-deep focus:outline-none'

function Labeled({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      {children}
    </div>
  )
}

export function Select({ label, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId()
  return (
    <Labeled id={id} label={label}>
      <select id={id} className={cn(control, className)} {...rest} />
    </Labeled>
  )
}

export function Textarea({ label, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const id = useId()
  return (
    <Labeled id={id} label={label}>
      <textarea id={id} rows={3} className={cn(control, 'py-2.5', className)} {...rest} />
    </Labeled>
  )
}
