import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { useSupabaseHealth } from '@/hooks/useSupabaseHealth'
import { env } from '@/lib/env'
import { StatusRow } from './StatusRow'

const toneByStatus = { unconfigured: 'neutral', loading: 'pending', success: 'ok', error: 'bad' } as const

export function SystemStatusCard() {
  const health = useSupabaseHealth()

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Status sistem</h2>
        {env.isSupabaseConfigured && (
          <Button variant="quiet" onClick={() => void health.recheck()} loading={health.status === 'loading'}>
            {health.status !== 'loading' && <RefreshCw className="size-4" aria-hidden="true" />}
            Periksa ulang
          </Button>
        )}
      </div>
      <ul className="mt-2 divide-y divide-line">
        <StatusRow
          tone={env.isSupabaseConfigured ? 'ok' : 'bad'}
          title="Konfigurasi environment"
          detail={env.isSupabaseConfigured ? 'URL dan anon key Supabase terbaca.' : env.configProblem}
        />
        <StatusRow
          tone={toneByStatus[health.status]}
          title="Koneksi Supabase"
          detail={
            health.status === 'loading' ? (
              <Skeleton className="mt-1.5 h-3.5 w-52" />
            ) : health.status === 'unconfigured' ? (
              'Menunggu konfigurasi environment.'
            ) : (
              health.message
            )
          }
        />
        <StatusRow tone="neutral" title="Mode build" detail={`${env.mode} · base path ${env.baseUrl}`} />
      </ul>
    </Card>
  )
}
