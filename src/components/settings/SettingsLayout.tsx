import type { ReactNode } from 'react'

/** Satu panel untuk seluruh pengaturan; bagian dipisah garis tipis. */
export function SettingsPanel({ children }: { children: ReactNode }) {
  return <div className="rise divide-y divide-line rounded-3xl border border-line bg-surface">{children}</div>
}

/** Judul di kiri (tablet ke atas) atau di atas isi (HP). */
export function SettingsGroup({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-judul`} className="p-5 sm:p-6 md:grid md:grid-cols-[12rem_minmax(0,1fr)] md:gap-8">
      <div className="mb-4 md:mb-0">
        <h2 id={`${id}-judul`}>{title}</h2>
        <p className="mt-0.5 text-sm text-ink-soft">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}
