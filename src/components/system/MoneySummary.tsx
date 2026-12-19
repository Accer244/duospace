import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { useLive } from '@/hooks/useLive'
import { listTransactions } from '@/services/moneyService'
import { formatRupiah } from '@/utils/format'
import { formatDateKey } from '@/utils/jakarta'
import { monthOf, summarize } from '@/utils/money'

/** Ringkasan keuangan bulan berjalan untuk dashboard. */
export function MoneySummary({ workspaceId, today }: { workspaceId: string; today: string }) {
  const month = monthOf(today)
  const fetcher = useCallback(() => listTransactions(workspaceId, month), [workspaceId, month])
  const { data, error, reload } = useLive(fetcher, 'transactions')
  const summary = data ? summarize(data) : null

  return (
    <Card>
      <h2>
        <Link to="/money" className="hover:underline">
          Keuangan
        </Link>
      </h2>
      <p className="mt-1 text-sm text-ink-soft capitalize">{formatDateKey(month, { month: 'long', year: 'numeric' })}</p>
      {error ? (
        <div role="alert" className="mt-3">
          <p className="text-sm text-bad">{error}</p>
          <Button variant="secondary" className="mt-2" onClick={() => void reload()}>
            Coba lagi
          </Button>
        </div>
      ) : !summary ? (
        <Skeleton className="mt-4 h-14" />
      ) : data!.length === 0 ? (
        <p className="mt-3 text-ink-soft">Belum ada transaksi bulan ini.</p>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Pemasukan ${formatRupiah(summary.income)}, pengeluaran ${formatRupiah(summary.expense)}`}
            className="mt-4 flex h-2 gap-1 overflow-hidden rounded-full"
          >
            <span className="bg-ok" style={{ flexGrow: summary.income }} />
            <span className="bg-bad" style={{ flexGrow: summary.expense }} />
          </div>
          <dl className="mt-4 space-y-2">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-soft">Pemasukan</dt>
              <dd className="font-medium text-ok">{formatRupiah(summary.income)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-soft">Pengeluaran</dt>
              <dd className="font-medium text-bad">{formatRupiah(summary.expense)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-line pt-2">
              <dt className="text-ink-soft">Selisih</dt>
              <dd className="font-medium">{formatRupiah(summary.balance)}</dd>
            </div>
          </dl>
        </>
      )}
    </Card>
  )
}
