import type { FormEventHandler, ReactNode } from 'react'

/**
 * Satu kelompok pengaturan. Di layar lebar judul di kiri (menempel saat digulir) dan
 * kartu di kanan; di HP/tablet/laptop kecil judul di atas kartu.
 */
export function SettingsSection({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={`${id}-judul`}
      className="grid gap-4 border-t border-line pt-8 first:border-t-0 first:pt-0 xl:grid-cols-[14rem_minmax(0,1fr)] xl:gap-12"
    >
      <div className="xl:sticky xl:top-24 xl:self-start">
        <h2 id={`${id}-judul`}>{title}</h2>
        <p className="mt-1 text-sm text-ink-soft">{description}</p>
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  )
}

interface SettingsCardProps {
  title: string
  description?: string
  /** Tombol kecil di kanan judul (turun ke bawah judul bila sempit). */
  action?: ReactNode
  /** Baris aksi di dasar kartu; tombol penuh lebar di HP, rata kanan di layar lebih besar. */
  footer?: ReactNode
  /** Bila diisi, kartu menjadi <form>. */
  onSubmit?: FormEventHandler<HTMLFormElement>
  noValidate?: boolean
  children?: ReactNode
}

export function SettingsCard({ title, description, action, footer, onSubmit, noValidate, children }: SettingsCardProps) {
  // Tanpa onSubmit yang dirender <div> (onSubmit & noValidate di-undefined-kan); tipe form dipakai agar props valid.
  const Root = (onSubmit ? 'form' : 'div') as 'form'
  return (
    <Root
      onSubmit={onSubmit}
      noValidate={onSubmit ? noValidate : undefined}
      className="rise overflow-hidden rounded-3xl border border-line bg-surface"
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h3 className="font-semibold">{title}</h3>
            {description && <p className="mt-0.5 text-sm text-ink-soft">{description}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
      {footer && (
        <div className="grid gap-2 border-t border-line bg-surface-2 px-5 py-3 sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:px-6">{footer}</div>
      )}
    </Root>
  )
}
