import { ArrowRight, Trash2 } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { IconButton } from '@/components/ui/IconButton'
import type { Transfer, Wallet } from '@/types/money'
import { formatRupiah } from '@/utils/format'
import { formatDateKey } from '@/utils/jakarta'

interface Props {
  transfers: Transfer[]
  wallets: Wallet[]
  onRemove: (t: Transfer) => void
}

export function TransfersCard({ transfers, wallets, onRemove }: Props) {
  const name = (id: string) => wallets.find((w) => w.id === id)?.name ?? 'Dompet'
  return (
    <Card>
      <h2>Transfer antar dompet</h2>
      <ul className="mt-4 divide-y divide-line">
        {transfers.map((t) => (
          <li key={t.id} className="flex items-center gap-2 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 font-semibold break-words">
                {name(t.from_wallet_id)} <ArrowRight className="size-4 shrink-0 text-ink-soft" aria-label="ke" /> {name(t.to_wallet_id)}
              </p>
              <p className="text-sm break-words text-ink-soft">
                {[formatDateKey(t.occurred_on, { day: 'numeric', month: 'short' }), t.note].filter(Boolean).join(' · ')}
              </p>
            </div>
            <p className="shrink-0 font-bold">{formatRupiah(t.amount)}</p>
            <IconButton label={`Hapus transfer ${formatRupiah(t.amount)}`} onClick={() => onRemove(t)}>
              <Trash2 className="size-4.5" aria-hidden="true" />
            </IconButton>
          </li>
        ))}
      </ul>
    </Card>
  )
}
