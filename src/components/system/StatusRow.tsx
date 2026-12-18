import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Spinner } from '@/components/ui/Spinner'

type Tone = 'ok' | 'warn' | 'bad' | 'pending' | 'neutral'

const words: Record<Tone, string> = { ok: 'Baik', warn: 'Peringatan', bad: 'Masalah', pending: 'Memeriksa', neutral: 'Info' }

const icons: Record<Tone, ReactNode> = {
  ok: <CircleCheck className="size-5 text-ok" aria-hidden="true" />,
  warn: <TriangleAlert className="size-5 text-warn" aria-hidden="true" />,
  bad: <CircleAlert className="size-5 text-bad" aria-hidden="true" />,
  pending: <Spinner className="size-5 text-sky-deep" />,
  neutral: <CircleDashed className="size-5 text-ink-soft" aria-hidden="true" />,
}

export function StatusRow({ tone, title, detail }: { tone: Tone; title: string; detail: ReactNode }) {
  return (
    <li className="flex gap-3 py-3">
      <span className="mt-0.5 shrink-0">
        {icons[tone]}
        <span className="sr-only">{words[tone]}: </span>
      </span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <div className="mt-0.5 break-words text-sm text-ink-soft">{detail}</div>
      </div>
    </li>
  )
}
