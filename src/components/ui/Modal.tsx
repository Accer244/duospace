import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/utils/cn'
import { IconButton } from './IconButton'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  /** "sheet" menempel di bawah layar pada HP. */
  variant?: 'center' | 'sheet'
  children?: ReactNode
}

/** Modal berbasis <dialog> native: fokus terkunci, Esc menutup, klik latar menutup. */
export function Modal({ open, onClose, title, description, variant = 'center', children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // Layout effect: tutup sebelum layar digambar, supaya isi yang sudah dikosongkan tidak sempat berkedip.
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className={cn(
        'max-h-[85dvh] border border-line bg-surface p-0 text-ink backdrop:bg-black/40',
        variant === 'center' && 'm-auto w-[calc(100%-2rem)] max-w-md rounded-3xl',
        variant === 'sheet' &&
          'mx-0 mt-auto mb-0 w-full max-w-none rounded-t-3xl pb-[env(safe-area-inset-bottom)] sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-md sm:rounded-3xl',
      )}
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
          </div>
          <IconButton label="Tutup" onClick={onClose} className="-mt-2 -mr-2">
            <X className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
        {children && <div className="mt-5">{children}</div>}
      </div>
    </dialog>
  )
}
