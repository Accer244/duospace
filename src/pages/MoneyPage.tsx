import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { TransactionForm } from '@/components/money/TransactionForm'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { IconButton } from '@/components/ui/IconButton'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/useToast'
import { deleteTransaction, listTransactions, saveTransaction } from '@/services/moneyService'
import type { Membership } from '@/types/auth'
import { KIND_LABEL, type Transaction, type TransactionInput, type TransactionKind } from '@/types/money'
import { authErrorMessage } from '@/utils/authErrors'
import { formatRupiah } from '@/utils/format'
import { addMonths, dateKey, formatDateKey } from '@/utils/jakarta'
import { monthOf, summarize } from '@/utils/money'

type Filter = 'all' | TransactionKind

const share = (value: number, total: number) => (total > 0 ? Math.max(2, Math.round((value / total) * 100)) : 0)

export function MoneyPage() {
  const { membership } = useAuth()
  return membership ? <Money membership={membership} /> : null
}

function Bar({ percent, tone }: { percent: number; tone: 'sky' | 'lilac' }) {
  return (
    <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-surface-2">
      <div className={tone === 'sky' ? 'h-full rounded-full bg-sky' : 'h-full rounded-full bg-lilac'} style={{ width: `${percent}%` }} />
    </div>
  )
}

function Money({ membership }: { membership: Membership }) {
  const { workspaceId, me, partner } = membership
  const today = dateKey(useNow())
  const currentMonth = monthOf(today)
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [month, setMonth] = useState(currentMonth)
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [removing, setRemoving] = useState<Transaction | null>(null)
  const [busy, setBusy] = useState(false)

  const fetcher = useCallback(() => listTransactions(workspaceId, month), [workspaceId, month])
  const { data, error, reload } = useLive(fetcher, 'transactions')
  const summary = useMemo(() => (data ? summarize(data) : null), [data])

  const creating = params.has('new')
  const close = () => {
    setEditing(null)
    if (creating) setParams({}, { replace: true })
  }

  const nameOf = (id: string | null) => (id === me.id ? `${me.display_name} (kamu)` : id && id === partner?.id ? partner.display_name : 'Akun lama')

  const submit = async (input: TransactionInput) => {
    // Error ditampilkan di dalam formulir (toast tertutup modal).
    await saveTransaction(workspaceId, input, editing?.id)
    toast({ tone: 'success', title: editing ? 'Transaksi diperbarui' : 'Transaksi dicatat' })
    // Pindah ke bulan transaksi agar hasilnya langsung terlihat.
    setMonth(monthOf(input.occurred_on))
    close()
    await reload()
  }

  const remove = async () => {
    if (!removing) return
    setBusy(true)
    try {
      await deleteTransaction(removing.id)
      toast({ tone: 'success', title: 'Transaksi dihapus' })
      await reload()
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(e) })
    }
    setBusy(false)
    setRemoving(null)
  }

  const shown = (data ?? []).filter((t) => filter === 'all' || t.kind === filter)
  const days = shown.reduce<[string, Transaction[]][]>((acc, t) => {
    const last = acc[acc.length - 1]
    if (last && last[0] === t.occurred_on) last[1].push(t)
    else acc.push([t.occurred_on, [t]])
    return acc
  }, [])

  const peopleRows = summary
    ? [me.id, ...(partner ? [partner.id] : []), ...[...summary.people.keys()].filter((k) => k !== me.id && k !== partner?.id)].map((id) => ({
        id,
        name: nameOf(id || null),
        totals: summary.people.get(id) ?? { income: 0, expense: 0 },
      }))
    : []
  const maxPerson = Math.max(0, ...peopleRows.map((p) => p.totals.expense))
  const maxCategory = summary?.categories[0]?.total ?? 0

  return (
    <>
      <PageHeader
        title="Keuangan"
        description="Catat pemasukan dan pengeluaran bersama."
        actions={
          <Button onClick={() => setParams({ new: '1' })}>
            <Plus className="size-4.5" aria-hidden="true" /> Catat transaksi
          </Button>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <IconButton label="Bulan sebelumnya" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft className="size-5" aria-hidden="true" />
        </IconButton>
        <h2 className="min-w-40 text-center capitalize" aria-live="polite">
          {formatDateKey(month, { month: 'long', year: 'numeric' })}
        </h2>
        <IconButton label="Bulan berikutnya" onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight className="size-5" aria-hidden="true" />
        </IconButton>
        {month !== currentMonth && (
          <Button variant="quiet" onClick={() => setMonth(currentMonth)}>
            Bulan ini
          </Button>
        )}
      </div>

      {error && (
        <Card role="alert" className="mb-4">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void reload()}>
            Coba lagi
          </Button>
        </Card>
      )}

      {!data || !summary ? (
        !error && (
          <div aria-busy="true" aria-label="Memuat transaksi" className="space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-40" />
          </div>
        )
      ) : data.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Belum ada transaksi bulan ini"
          description="Catat pemasukan atau pengeluaran pertama untuk melihat ringkasan, rekap masing-masing, dan grafik kategori."
        >
          <Button onClick={() => setParams({ new: '1' })}>
            <Plus className="size-4.5" aria-hidden="true" /> Catat transaksi
          </Button>
        </EmptyState>
      ) : (
        <div className="space-y-6">
          <dl className="grid gap-3 sm:grid-cols-3">
            <Card className="p-5 sm:p-5">
              <dt className="text-sm text-ink-soft">Pemasukan</dt>
              <dd className="mt-1 text-xl font-bold break-all text-ok">{formatRupiah(summary.income)}</dd>
            </Card>
            <Card className="p-5 sm:p-5">
              <dt className="text-sm text-ink-soft">Pengeluaran</dt>
              <dd className="mt-1 text-xl font-bold break-all text-bad">{formatRupiah(summary.expense)}</dd>
            </Card>
            <Card className="p-5 sm:p-5">
              <dt className="text-sm text-ink-soft">Selisih</dt>
              <dd className="mt-1 text-xl font-bold break-all">{formatRupiah(summary.balance)}</dd>
            </Card>
          </dl>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2>Rekap masing-masing</h2>
              <ul className="mt-4 space-y-4">
                {peopleRows.map((p) => (
                  <li key={p.id} className="space-y-1.5">
                    <p className="font-semibold break-words">{p.name}</p>
                    <Bar percent={share(p.totals.expense, maxPerson)} tone="sky" />
                    <p className="flex flex-wrap justify-between gap-x-4 text-sm text-ink-soft">
                      <span>Keluar {formatRupiah(p.totals.expense)}</span>
                      <span>Masuk {formatRupiah(p.totals.income)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <h2>Pengeluaran per kategori</h2>
              {summary.categories.length === 0 ? (
                <p className="mt-3 text-ink-soft">Belum ada pengeluaran bulan ini.</p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {summary.categories.map((c) => (
                    <li key={c.name} className="space-y-1.5">
                      <p className="flex justify-between gap-3">
                        <span className="min-w-0 font-semibold break-words">{c.name}</span>
                        <span className="shrink-0">
                          {formatRupiah(c.total)} <span className="text-sm text-ink-soft">({Math.round((c.total / summary.expense) * 100)}%)</span>
                        </span>
                      </p>
                      <Bar percent={share(c.total, maxCategory)} tone="lilac" />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <section aria-label="Daftar transaksi">
            <div className="mb-3 flex flex-wrap gap-2">
              {(['all', 'expense', 'income'] as const).map((f) => (
                <Button key={f} variant={filter === f ? 'primary' : 'secondary'} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'Semua' : KIND_LABEL[f]}
                </Button>
              ))}
            </div>
            {days.length === 0 ? (
              <p className="text-ink-soft">Tidak ada {filter === 'all' ? '' : KIND_LABEL[filter as TransactionKind].toLowerCase() + ' '}pada bulan ini.</p>
            ) : (
              <div className="space-y-5">
                {days.map(([day, rows]) => (
                  <div key={day}>
                    <h3 className="mb-2 text-sm font-semibold text-ink-soft capitalize">
                      {formatDateKey(day, { weekday: 'long', day: 'numeric', month: 'long' })}
                    </h3>
                    <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
                      {rows.map((t) => (
                        <li key={t.id} className="flex items-center gap-2 p-3 pl-4">
                          {t.kind === 'income' ? (
                            <ArrowDownRight className="size-5 shrink-0 text-ok" aria-label="Pemasukan" />
                          ) : (
                            <ArrowUpRight className="size-5 shrink-0 text-bad" aria-label="Pengeluaran" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold break-words">{t.category.trim() || (t.kind === 'income' ? 'Pemasukan' : 'Pengeluaran')}</p>
                            <p className="text-sm break-words text-ink-soft">{[t.note, nameOf(t.created_by)].filter(Boolean).join(' · ')}</p>
                          </div>
                          <p className={`shrink-0 font-bold ${t.kind === 'income' ? 'text-ok' : 'text-bad'}`}>
                            {t.kind === 'income' ? '+' : '−'}
                            {formatRupiah(t.amount)}
                          </p>
                          <IconButton label={`Ubah transaksi ${formatRupiah(t.amount)}`} onClick={() => setEditing(t)}>
                            <Pencil className="size-4.5" aria-hidden="true" />
                          </IconButton>
                          <IconButton label={`Hapus transaksi ${formatRupiah(t.amount)}`} onClick={() => setRemoving(t)}>
                            <Trash2 className="size-4.5" aria-hidden="true" />
                          </IconButton>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <Modal
        open={creating || editing !== null}
        onClose={close}
        title={editing ? 'Ubah transaksi' : 'Catat transaksi'}
        variant="sheet"
      >
        {(creating || editing) && <TransactionForm key={editing?.id ?? 'new'} transaction={editing} today={today} onSubmit={submit} />}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Hapus transaksi ini?"
        description={removing ? `${KIND_LABEL[removing.kind]} ${formatRupiah(removing.amount)} akan dihapus permanen.` : ''}
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={remove}
      />
    </>
  )
}
