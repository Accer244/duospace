import { Check, Flame, Pencil, PiggyBank, Plus, RotateCcw, Target, Trash2, Undo2 } from 'lucide-react'
import { useCallback, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { GoalForm } from '@/components/goals/GoalForm'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { IconButton } from '@/components/ui/IconButton'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useNow } from '@/hooks/useNow'
import { useToast } from '@/hooks/useToast'
import { addLog, deleteGoal, deleteLogs, listGoals, listLogs, saveGoal } from '@/services/goalService'
import type { Membership } from '@/types/auth'
import { CADENCE_LABEL, PERIOD_NOW, type Goal, type GoalInput, type GoalLog } from '@/types/goals'
import { authErrorMessage } from '@/utils/authErrors'
import { formatRupiah } from '@/utils/format'
import { formatDateKey, dateKey } from '@/utils/jakarta'
import { checks, isDoneNow, periodKey, progress, saved, streak } from '@/utils/goals'

const UNIT = { daily: 'hari', weekly: 'minggu', monthly: 'bulan' } as const

export function GoalsPage() {
  const { membership } = useAuth()
  return membership ? <Goals membership={membership} /> : null
}

function Goals({ membership }: { membership: Membership }) {
  const { workspaceId, me, partner } = membership
  const today = dateKey(useNow())
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const goalsFetcher = useCallback(() => listGoals(workspaceId), [workspaceId])
  const logsFetcher = useCallback(() => listLogs(workspaceId), [workspaceId])
  const goals = useLive(goalsFetcher, 'goals')
  const logs = useLive(logsFetcher, 'goal_logs')
  const [tab, setTab] = useState<'active' | 'done'>('active')
  const [editing, setEditing] = useState<Goal | null>(null)
  const [removing, setRemoving] = useState<Goal | null>(null)
  const [depositing, setDepositing] = useState<Goal | null>(null)
  const [busy, setBusy] = useState(false)

  const creating = params.has('new')
  const close = () => {
    setEditing(null)
    if (creating) setParams({}, { replace: true })
  }
  const error = goals.error ?? logs.error
  const reload = () => void Promise.all([goals.reload(), logs.reload()])
  const nameOf = (id: string) => (id === me.id ? 'Kamu' : (partner?.display_name ?? 'Anggota'))

  const run = async (action: () => Promise<void>, success?: string) => {
    try {
      await action()
      if (success) toast({ tone: 'success', title: success })
      await Promise.all([goals.reload(), logs.reload()])
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal', description: authErrorMessage(e) })
    }
  }

  const submit = async (input: GoalInput) => {
    // Jenis hanya dikirim saat membuat (kolomnya tidak bisa diubah di database).
    const { cadence, ...rest } = input
    await saveGoal(workspaceId, editing ? rest : { ...rest, cadence }, editing?.id)
    toast({ tone: 'success', title: editing ? 'Target diperbarui' : 'Target ditambahkan' })
    close()
    await Promise.all([goals.reload(), logs.reload()])
  }

  const toggleCheck = (goal: Goal, all: GoalLog[]) => {
    if (goal.cadence === 'once') return
    const now = periodKey(goal.cadence, today)
    const mine = checks(all, goal.id).filter((l) => l.created_by === me.id && periodKey(goal.cadence as 'daily', l.logged_on) === now)
    return run(
      mine.length > 0 ? () => deleteLogs(mine.map((l) => l.id)) : () => addLog(workspaceId, goal.id, today, null),
      mine.length > 0 ? 'Centang dibatalkan' : 'Tercentang',
    )
  }

  const all = logs.data ?? []
  const shown = (goals.data ?? []).filter((g) => (tab === 'done' ? g.achieved_at !== null : g.achieved_at === null))

  return (
    <>
      <PageHeader
        title="Target"
        description="Target dan kebiasaan harian, mingguan, bulanan."
        actions={
          <Button onClick={() => setParams({ new: '1' })}>
            <Plus className="size-4.5" aria-hidden="true" /> Tambah target
          </Button>
        }
      />
      <div className="mb-6 flex gap-2">
        {(['active', 'done'] as const).map((t) => (
          <Button key={t} variant={tab === t ? 'primary' : 'secondary'} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t === 'active' ? 'Berjalan' : 'Tercapai'}
          </Button>
        ))}
      </div>

      {error && (
        <Card role="alert" className="mb-4">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>Coba lagi</Button>
        </Card>
      )}

      {!goals.data || !logs.data ? (
        !error && <Skeleton className="h-32" aria-busy="true" />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Target}
          title={tab === 'active' ? 'Belum ada target' : 'Belum ada yang tercapai'}
          description={tab === 'active' ? 'Buat target bersama atau kebiasaan yang ingin kalian jaga.' : 'Target yang ditandai tercapai akan muncul di sini.'}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((g) => {
            const pct = progress(g, all)
            const habit = g.cadence !== 'once'
            const doneNow = habit && isDoneNow(g, all, today)
            const mineDone = habit && isDoneNow(g, all, today, me.id)
            const doneBy = habit
              ? [...new Set(checks(all, g.id).filter((l) => isDoneNow(g, [l], today)).map((l) => l.created_by))].map(nameOf)
              : []
            const run_ = streak(g, all, today)
            const overdue = !habit && !g.achieved_at && g.deadline !== null && g.deadline < today
            return (
              <li key={g.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4">
                <p className="font-semibold break-words">{g.title}</p>
                <p className="text-sm break-words text-ink-soft">
                  {[CADENCE_LABEL[g.cadence], g.is_private ? 'Pribadi' : null].filter(Boolean).join(' · ')}
                </p>
                {g.description && <p className="mt-1 text-sm break-words whitespace-pre-wrap">{g.description}</p>}

                {habit && (
                  <div className="mt-3 space-y-1">
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <Flame className="size-4 text-warn" aria-hidden="true" />
                      Beruntun {run_} {UNIT[g.cadence as 'daily']}
                    </p>
                    <p className={doneNow ? 'text-sm text-ok' : 'text-sm text-ink-soft'}>
                      {doneNow ? `Sudah ${PERIOD_NOW[g.cadence as 'daily']}: ${doneBy.join(', ')}` : `Belum dicentang ${PERIOD_NOW[g.cadence as 'daily']}`}
                    </p>
                  </div>
                )}

                {!habit && g.target_amount !== null && pct !== null && (
                  <div className="mt-3 space-y-1.5">
                    <div
                      role="progressbar"
                      aria-label={`Progres ${g.title}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                      className="h-2 overflow-hidden rounded-full bg-surface-2"
                    >
                      <div className="h-full rounded-full bg-sky" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-sm text-ink-soft">
                      {formatRupiah(saved(all, g.id))} dari {formatRupiah(g.target_amount)} ({pct}%)
                    </p>
                  </div>
                )}
                {!habit && g.deadline && (
                  <p className={overdue ? 'mt-2 text-sm text-bad' : 'mt-2 text-sm text-ink-soft'}>
                    {overdue ? 'Lewat tenggat ' : 'Tenggat '}
                    {formatDateKey(g.deadline, { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                )}
                {g.achieved_at && <p className="mt-2 text-sm text-ok">Tercapai {formatDateKey(dateKey(g.achieved_at), { day: 'numeric', month: 'long', year: 'numeric' })}</p>}

                <div className="mt-auto flex flex-wrap items-center gap-1 pt-3">
                  {habit ? (
                    <Button variant={mineDone ? 'secondary' : 'primary'} className="mr-auto" onClick={() => void toggleCheck(g, all)}>
                      {mineDone ? <Undo2 className="size-4" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                      {mineDone ? 'Batalkan centang' : `Centang ${PERIOD_NOW[g.cadence as 'daily']}`}
                    </Button>
                  ) : (
                    <div className="mr-auto flex flex-wrap gap-2">
                      {g.target_amount !== null && !g.achieved_at && (
                        <Button variant="secondary" onClick={() => setDepositing(g)}>
                          <PiggyBank className="size-4" aria-hidden="true" /> Setoran
                        </Button>
                      )}
                      <Button
                        variant={g.achieved_at ? 'secondary' : 'primary'}
                        onClick={() => void run(() => saveGoal(workspaceId, { achieved_at: g.achieved_at ? null : new Date().toISOString() }, g.id), g.achieved_at ? 'Dikembalikan ke berjalan' : 'Target tercapai')}
                      >
                        {g.achieved_at ? <RotateCcw className="size-4" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                        {g.achieved_at ? 'Batalkan' : 'Tandai tercapai'}
                      </Button>
                    </div>
                  )}
                  <IconButton label={`Ubah ${g.title}`} onClick={() => setEditing(g)}>
                    <Pencil className="size-4.5" aria-hidden="true" />
                  </IconButton>
                  <IconButton label={`Hapus ${g.title}`} onClick={() => setRemoving(g)}>
                    <Trash2 className="size-4.5" aria-hidden="true" />
                  </IconButton>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Modal open={creating || editing !== null} onClose={close} title={editing ? 'Ubah target' : 'Target baru'}>
        {(creating || editing) && <GoalForm key={editing?.id ?? 'new'} goal={editing} onSubmit={submit} />}
      </Modal>

      <Modal open={depositing !== null} onClose={() => setDepositing(null)} title="Setoran" description={depositing?.title}>
        {depositing && (
          <Deposits
            goal={depositing}
            logs={all.filter((l) => l.goal_id === depositing.id && l.amount !== null)}
            meId={me.id}
            nameOf={nameOf}
            onAdd={async (amount) => {
              await addLog(workspaceId, depositing.id, today, amount)
              toast({ tone: 'success', title: 'Setoran dicatat' })
              await logs.reload()
            }}
            onRemove={(id) => run(() => deleteLogs([id]), 'Setoran dihapus')}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Hapus target ini?"
        description={`"${removing?.title ?? ''}" beserta seluruh riwayatnya akan dihapus permanen.`}
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          setBusy(true)
          await run(() => deleteGoal(removing!.id), 'Target dihapus')
          setBusy(false)
          setRemoving(null)
        }}
      />
    </>
  )
}

function Deposits({
  goal,
  logs,
  meId,
  nameOf,
  onAdd,
  onRemove,
}: {
  goal: Goal
  logs: GoalLog[]
  meId: string
  nameOf: (id: string) => string
  onAdd: (amount: number) => Promise<void>
  onRemove: (id: string) => Promise<void>
}) {
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = Number(amount)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (value < 1) return
    setBusy(true)
    setError(null)
    try {
      await onAdd(value)
      setAmount('')
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-soft">
        Terkumpul {formatRupiah(saved(logs, goal.id))} dari {formatRupiah(goal.target_amount ?? 0)}
      </p>
      <form className="space-y-3" onSubmit={submit}>
        <Input
          label="Jumlah setoran (Rp)"
          inputMode="numeric"
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 12))}
          hint={value > 0 ? formatRupiah(value) : undefined}
        />
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <Button type="submit" className="w-full" loading={busy} disabled={value < 1}>Catat setoran</Button>
      </form>
      {logs.length > 0 && (
        <ul className="divide-y divide-line">
          {logs.slice(0, 8).map((l) => (
            <li key={l.id} className="flex items-center gap-2 py-2">
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">{formatRupiah(l.amount ?? 0)}</span>
                <span className="block text-ink-soft">{nameOf(l.created_by)} · {formatDateKey(l.logged_on, { day: 'numeric', month: 'short' })}</span>
              </p>
              {l.created_by === meId && (
                <IconButton label={`Hapus setoran ${formatRupiah(l.amount ?? 0)}`} onClick={() => void onRemove(l.id)}>
                  <Trash2 className="size-4.5" aria-hidden="true" />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
