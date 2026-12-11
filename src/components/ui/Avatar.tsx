import { UserRound } from 'lucide-react'
import { cn } from '@/utils/cn'

/** Foto bila ada, jika tidak inisial; tanpa nama menampilkan ikon pengguna. */
export function Avatar({ name, src, className }: { name?: string | null; src?: string | null; className?: string }) {
  const initials = name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-lilac/25 text-sm font-semibold text-lilac-deep',
        className,
      )}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials || <UserRound className="size-4.5" aria-hidden="true" />}
    </span>
  )
}
