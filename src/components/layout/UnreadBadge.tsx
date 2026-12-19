import { cn } from '@/utils/cn'

export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null
  return (
    <span className={cn('grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1.5 text-[11px] leading-none font-medium text-on-accent', className)}>
      <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
      <span className="sr-only">{count} pesan belum dibaca</span>
    </span>
  )
}
