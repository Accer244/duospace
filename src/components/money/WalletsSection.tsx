import { ArrowLeftRight, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { Card } from '@/components/ui/Card'
import { IconButton } from '@/components/ui/IconButton'
import { WALLET_KIND_LABEL, type Wallet, type WalletTotals } from '@/types/money'
import { formatRupiah } from '@/utils/format'
import { balanceOf } from '@/utils/money'

interface Props {
  wallets: Wallet[]
  totals: Map<string, WalletTotals>
  /** Masuk/keluar bulan yang ditampilkan per dompet. */
  month: Map<string, WalletTotals>
  onAdd: () => void
  onEdit: (w: Wallet) => void
  onRestore: (w: Wallet) => void
  onDelete: (w: Wallet) => void
  onTransfer: () => void
  /** Jumlah transaksi lama tanpa dompet. */
  unassigned: number
  onAssign: (w: Wallet) => void
}

export function WalletsSection({ wallets, totals, month, onAdd, onEdit, onRestore, onDelete, onTransfer, unassigned, onAssign }: Props) {
  const [showArchived, setShowArchived] = useState(false)
  const [target, setTarget] = useState('')
  const active = wallets.filter((w) => !w.archived)
  const archived = wallets.filter((w) => w.archived)
  const shared = active.filter((w) => !w.is_private)
  const chosen = shared.find((w) => w.id === target) ?? shared[0]
  const total = active.reduce((sum, w) => sum + balanceOf(w, totals), 0)

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2>Dompet</h2>
          {active.length > 0 && (
            <p className="mt-1 text-sm text-ink-soft">
              Total saldo <span className="font-medium text-ink">{formatRupiah(total)}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={active.length < 2} onClick={onTransfer}>
            <ArrowLeftRight className="size-4.5" aria-hidden="true" /> Transfer
          </Button>
          <Button variant="secondary" onClick={onAdd}>
            <Plus className="size-4.5" aria-hidden="true" /> Tambah dompet
          </Button>
        </div>
      </div>

      {active.length === 0 ? (
        <p className="mt-4 text-ink-soft">Belum ada dompet. Tambahkan rekening, tunai, atau e-wallet untuk melacak saldo masing-masing.</p>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {active.map((w) => {
            const m = month.get(w.id) ?? { income: 0, expense: 0 }
            const balance = balanceOf(w, totals)
            return (
              <li key={w.id} className="rounded-2xl border border-line bg-surface-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{w.name}</p>
                    <p className="text-xs text-ink-soft">
                      {WALLET_KIND_LABEL[w.kind]}
                      {w.is_private ? ' · Pribadi' : ''}
                    </p>
                  </div>
                  <IconButton label={`Ubah dompet ${w.name}`} onClick={() => onEdit(w)}>
                    <Pencil className="size-4.5" aria-hidden="true" />
                  </IconButton>
                </div>
                <p className={`mt-2 text-xl font-medium break-all ${balance < 0 ? 'text-bad' : ''}`}>{formatRupiah(balance)}</p>
                <p className="mt-1 text-xs text-ink-soft">
                  Bulan ini: <span className="text-ok">+{formatRupiah(m.income)}</span> ·{' '}
                  <span className="text-bad">−{formatRupiah(m.expense)}</span>
                </p>
              </li>
            )
          })}
        </ul>
      )}

      {unassigned > 0 && chosen && (
        <div className="mt-4 rounded-2xl border border-line bg-surface-2 p-4 text-sm">
          <p>
            Ada <span className="font-medium">{unassigned}</span> transaksi lama tanpa dompet. Pasang semuanya ke satu dompet bersama agar
            ikut dihitung di saldo.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <Select label="Pasang ke dompet" value={chosen.id} onChange={(e) => setTarget(e.target.value)}>
              {shared.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
            <Button variant="secondary" onClick={() => onAssign(chosen)}>
              Pasang
            </Button>
          </div>
        </div>
      )}

      {archived.length > 0 && (
        <div className="mt-4">
          <Button variant="quiet" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? 'Sembunyikan' : 'Tampilkan'} dompet diarsipkan ({archived.length})
          </Button>
          {showArchived && (
            <ul className="mt-2 space-y-2">
              {archived.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line p-3 text-ink-soft">
                  <span className="min-w-0 break-words">
                    {w.name} · {formatRupiah(balanceOf(w, totals))}
                  </span>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" onClick={() => onRestore(w)}>
                      Aktifkan
                    </Button>
                    <Button variant="danger" onClick={() => onDelete(w)}>
                      Hapus
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}
