import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  /** Tahap pengembangan saat fitur aktif; ditampilkan sebagai keterangan jujur. */
  stage?: number
  children?: ReactNode
}

export function EmptyState({ icon: Icon, title, description, stage, children }: EmptyStateProps) {
  return (
    <section className="rounded-3xl border border-dashed border-line bg-surface p-6 sm:p-8">
      <span className="grid size-12 place-items-center rounded-2xl bg-sky/15 text-sky-deep">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h2 className="mt-5">{title}</h2>
      <p className="mt-1.5 max-w-prose text-ink-soft">{description}</p>
      {stage !== undefined && (
        <p className="mt-4 inline-flex rounded-full bg-lilac/20 px-3 py-1 text-sm font-medium text-lilac-deep">
          Aktif di tahap {stage}
        </p>
      )}
      {children && <div className="mt-5">{children}</div>}
    </section>
  )
}
