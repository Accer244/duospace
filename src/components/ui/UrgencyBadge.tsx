import type { Urgency } from '@/utils/upcoming'
import { cn } from '@/utils/cn'

const TONE: Record<Urgency, string> = {
  live: 'bg-ok/15 text-ok',
  soon: 'bg-warn/25 text-ink',
  today: 'bg-sky/25 text-ink',
  tomorrow: 'bg-sky/15 text-sky-deep',
  week: 'bg-surface-2 text-ink-soft',
  later: 'bg-surface-2 text-ink-soft',
  overdue: 'bg-bad/15 text-bad',
}

/** Lencana kecil: seberapa dekat agenda atau tenggat. */
export function UrgencyBadge({ urgency, children }: { urgency: Urgency; children: string }) {
  return <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', TONE[urgency])}>{children}</span>
}
