import { CalendarPlus, History, ListPlus, Wallet, Settings, UserPlus, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { GoalsSummary } from '@/components/system/GoalsSummary'
import { MoneySummary } from '@/components/system/MoneySummary'
import { PlannerSummary, ReminderBanner } from '@/components/system/PlannerSummary'
import { WishlistSummary } from '@/components/system/WishlistSummary'
import { Avatar } from '@/components/ui/Avatar'
import { PairCard } from '@/components/system/PairCard'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useDashboard } from '@/hooks/useDashboard'
import { useNow } from '@/hooks/useNow'
import type { Membership } from '@/types/auth'
import { formatLongDate, formatRelative, formatTime } from '@/utils/datetime'
import { dateKey } from '@/utils/jakarta'

const ACTIVITY_TEXT: Record<string, string> = {
  workspace_created: 'membuat ruang ini',
  member_joined: 'bergabung ke ruang',
  name_changed: 'mengganti nama',
  avatar_changed: 'memperbarui foto profil',
  task_created: 'menambahkan tugas',
  task_completed: 'menyelesaikan tugas',
  task_deleted: 'menghapus tugas',
  event_created: 'menambahkan agenda',
  event_updated: 'mengubah agenda',
  event_deleted: 'menghapus agenda',
  note_created: 'menulis catatan bersama',
  wish_created: 'menambahkan wishlist',
  wish_achieved: 'mewujudkan sebuah wishlist',
  transaction_created: 'mencatat transaksi',
  goal_created: 'membuat target',
  goal_achieved: 'mencapai sebuah target',
  memory_created: 'menambahkan foto ke galeri',
}

const actionClass =
  'flex min-h-12 items-center gap-2.5 rounded-xl border border-line bg-surface px-3 text-sm font-medium sm:gap-3 sm:px-4 sm:text-base transition-colors hover:bg-surface-2'

export function DashboardPage() {
  const { membership } = useAuth()
  return membership ? <Dashboard membership={membership} /> : null
}

function Dashboard({ membership }: { membership: Membership }) {
  const now = useNow()
  const { me, partner, workspaceId, workspaceName } = membership
  const { data, error, retry } = useDashboard(workspaceId, partner?.id ?? null)

  return (
    <>
      <header className="mb-8">
        <p className="text-ink-soft">
          {formatLongDate(now)} <span aria-hidden="true">·</span> <time dateTime={now.toISOString()}>{formatTime(now)} WIB</time>
        </p>
        <h1 className="mt-1 break-words">Beranda</h1>
      </header>

      <div className="space-y-6">
        <ReminderBanner workspaceId={workspaceId} now={now} />
        <PairCard me={me} partner={partner} workspaceName={workspaceName} partnerSeenAt={data?.partnerSeenAt} now={now} />
        <nav aria-label="Aksi cepat" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Link to="/tasks?new=1" className={actionClass}>
            <ListPlus className="size-5 text-ink-soft" aria-hidden="true" />
            Tambah tugas
          </Link>
          <Link to="/calendar?new=1" className={actionClass}>
            <CalendarPlus className="size-5 text-ink-soft" aria-hidden="true" />
            Tambah agenda
          </Link>
          <Link to="/money?new=1" className={actionClass}>
            <Wallet className="size-5 text-ink-soft" aria-hidden="true" />
            Catat transaksi
          </Link>
          {!partner && (
            <Link to="/settings" className={actionClass}>
              <UserPlus className="size-5 text-ink-soft" aria-hidden="true" />
              Undang pasangan
            </Link>
          )}
          <Link to="/settings" className={actionClass}>
            {partner ? (
              <Settings className="size-5 text-ink-soft" aria-hidden="true" />
            ) : (
              <UserRound className="size-5 text-sky-deep" aria-hidden="true" />
            )}
            Ubah profil
          </Link>
        </nav>

        {error && (
          <Card role="alert">
            <p className="text-bad">{error}</p>
            <Button variant="secondary" className="mt-3" onClick={retry}>
              Coba lagi
            </Button>
          </Card>
        )}

        <PlannerSummary workspaceId={workspaceId} userId={me.id} now={now} />
        <div className="grid gap-6 lg:grid-cols-2">
          <MoneySummary workspaceId={workspaceId} today={dateKey(now)} />
          <GoalsSummary workspaceId={workspaceId} today={dateKey(now)} />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <WishlistSummary workspaceId={workspaceId} />
          <ActivityCard data={data} error={error} me={me} partner={partner} now={now} />
        </div>
      </div>
    </>
  )
}

type DashData = ReturnType<typeof useDashboard>['data']

function ActivityCard({
  data,
  error,
  me,
  partner,
  now,
}: {
  data: DashData
  error: string | null
  me: Membership['me']
  partner: Membership['partner']
  now: Date
}) {
  return (
    <Card>
      <h2 className="flex items-center gap-2">
        <History className="size-5" aria-hidden="true" />
        Aktivitas terbaru
      </h2>
      {!data ? (
        !error && (
          <div className="mt-4 space-y-3" aria-busy="true" aria-label="Memuat aktivitas">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        )
      ) : data.activities.length === 0 ? (
        <p className="mt-3 text-ink-soft">Belum ada aktivitas.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {data.activities.map((a) => {
            const actor = a.actor_id === me.id ? me : partner
            return (
              <li key={a.id} className="flex items-center gap-3 py-3">
                <Avatar name={actor?.display_name} src={actor?.avatar} />
                <p className="min-w-0 break-words">
                  <span className="font-medium">{a.actor_id === me.id ? 'Kamu' : (partner?.display_name ?? 'Anggota')}</span>{' '}
                  {ACTIVITY_TEXT[a.kind] ?? 'melakukan perubahan'}
                  <time dateTime={a.created_at} className="block text-sm text-ink-soft">
                    {formatRelative(a.created_at, now)}
                  </time>
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
