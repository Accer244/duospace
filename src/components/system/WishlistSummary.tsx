import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { useLive } from '@/hooks/useLive'
import { listWishes } from '@/services/libraryService'
import { formatRupiah } from '@/utils/format'

const RANK = { high: 0, medium: 1, low: 2 }

export function WishlistSummary({ workspaceId }: { workspaceId: string }) {
  const fetcher = useCallback(() => listWishes(workspaceId), [workspaceId])
  const { data, error, reload } = useLive(fetcher, 'wishes')
  const open = (data ?? []).filter((w) => !w.achieved_at).sort((a, b) => RANK[a.priority] - RANK[b.priority])

  return (
    <Card>
      <h2><Link to="/wishlist" className="hover:underline">Wishlist</Link></h2>
      {error ? (
        <div role="alert" className="mt-3">
          <p className="text-sm text-bad">{error}</p>
          <Button variant="secondary" className="mt-2" onClick={() => void reload()}>Coba lagi</Button>
        </div>
      ) : !data ? (
        <Skeleton className="mt-4 h-14" />
      ) : open.length === 0 ? (
        <p className="mt-3 text-ink-soft">Belum ada wishlist aktif.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">{open.length} keinginan aktif</p>
          <ul className="mt-3 space-y-2">
            {open.slice(0, 3).map((w) => (
              <li key={w.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">{w.name}</span>
                {w.target_price !== null && <span className="shrink-0 font-semibold">{formatRupiah(w.target_price)}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}
