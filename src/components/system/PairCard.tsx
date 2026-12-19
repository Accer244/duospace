import { Link } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { Card } from '@/components/ui/Card'
import { daysTogether, useStoryView } from '@/hooks/useStoryView'
import type { Profile } from '@/types/auth'
import { formatRelative } from '@/utils/datetime'
import { dateKey, formatDateKey } from '@/utils/jakarta'

interface PairCardProps {
  me: Profile
  partner: Profile | null
  workspaceName: string
  partnerSeenAt: string | null | undefined
  now: Date
}

/** Kartu pembuka dashboard: kalian berdua dan jumlah hari bersama (tanggal mulai dari Cerita Kami). */
export function PairCard({ me, partner, workspaceName, partnerSeenAt, now }: PairCardProps) {
  const view = useStoryView()
  const since = view?.since ?? ''
  const days = daysTogether(since, dateKey(now))

  if (!partner) {
    return (
      <Card className="flex items-center gap-4">
        <Avatar name={me.display_name} src={me.avatar} className="size-14" />
        <div className="min-w-0">
          <h2 className="truncate">{workspaceName}</h2>
          <p className="mt-1 text-ink-soft">
            Pasanganmu belum bergabung. Buat kode undangan di{' '}
            <Link to="/settings" className="text-sky-deep hover:underline">
              Pengaturan
            </Link>
            .
          </p>
        </div>
      </Card>
    )
  }

  return (
    <Card className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex shrink-0 -space-x-3">
          <Avatar name={me.display_name} src={me.avatar} className="size-14 border-2 border-surface" />
          <Avatar name={partner.display_name} src={partner.avatar} className="size-14 border-2 border-surface" />
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-xl">
            {me.display_name} <span className="text-ink-soft">dan</span> {partner.display_name}
          </h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            {partnerSeenAt ? `${partner.display_name} terakhir aktif ${formatRelative(partnerSeenAt, now)}` : workspaceName}
          </p>
        </div>
      </div>
      {days !== null && (
        <div className="sm:text-right">
          <p className="text-4xl leading-none font-medium tracking-tight text-sky-deep">{days.toLocaleString('id-ID')}</p>
          <p className="mt-1.5 text-sm text-ink-soft">
            hari bersama sejak {formatDateKey(since, { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
      )}
    </Card>
  )
}
