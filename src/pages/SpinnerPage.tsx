import { Dices, Plus, Trash2 } from 'lucide-react'
import { useCallback, useState, type FormEvent } from 'react'
import { ActivityWheel } from '@/components/spinner/ActivityWheel'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useSpinSpeed } from '@/hooks/useSpinSpeed'
import { useToast } from '@/hooks/useToast'
import { addActivity, deleteActivity, listActivities, setActivityEnabled } from '@/services/spinnerService'
import type { Membership } from '@/types/auth'
import { MAX_ACTIVITIES, SPEEDS, type ActivityOption, type SpinSpeed } from '@/types/spinner'
import { authErrorMessage } from '@/utils/authErrors'
import { QUICK_IDEAS } from '@/utils/spinner'

export function SpinnerPage() {
  const { membership } = useAuth()
  return membership ? <Spinner membership={membership} /> : null
}

function messageFor(e: unknown): string {
  const code = (e as { code?: string } | null)?.code
  if (code === '23505') return 'Aktivitas itu sudah ada di daftar'
  if (code === '42501') return `Daftar penuh, maksimal ${MAX_ACTIVITIES} aktivitas`
  return authErrorMessage(e)
}

function Spinner({ membership }: { membership: Membership }) {
  const { workspaceId } = membership
  const toast = useToast()
  const fetcher = useCallback(() => listActivities(workspaceId), [workspaceId])
  const { data, error, reload } = useLive(fetcher, 'activity_options')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ActivityOption | null>(null)
  const { speed, setSpeed } = useSpinSpeed()
  const [spinning, setSpinning] = useState(false)

  const all = data ?? []
  const active = all.filter((o) => o.enabled)
  const full = all.length >= MAX_ACTIVITIES
  const ideas = QUICK_IDEAS.filter((i) => !all.some((o) => o.title.toLowerCase() === i.toLowerCase())).slice(0, 8)

  const run = async (action: () => Promise<void>) => {
    try {
      await action()
      await reload()
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal', description: messageFor(e) })
    }
  }

  const add = async (text: string) => {
    const value = text.trim()
    if (!value || busy) return
    setBusy(true)
    await run(() => addActivity(workspaceId, value))
    setBusy(false)
    setTitle('')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void add(title)
  }

  return (
    <>
      <PageHeader title="Spinner" description="Putar roda untuk memilih aktivitas secara acak" />
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-bad">
          {error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <Card className="lg:sticky lg:top-6 lg:self-start">
          {data === null ? (
            <Skeleton className="mx-auto aspect-square w-full max-w-[22rem] rounded-full" />
          ) : (
            <ActivityWheel
              options={active}
              winnerId={result?.id ?? null}
              speed={speed}
              onSpinStart={() => {
                setResult(null)
                setSpinning(true)
              }}
              onResult={(o) => {
                setSpinning(false)
                setResult(o)
              }}
            />
          )}
          <div role="radiogroup" aria-label="Lama putaran" className="mx-auto mt-5 grid max-w-[22rem] grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
            {(Object.keys(SPEEDS) as SpinSpeed[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={speed === k}
                disabled={spinning}
                onClick={() => setSpeed(k)}
                className={`min-h-10 rounded-lg text-sm transition-colors disabled:opacity-60 ${speed === k ? 'bg-surface font-medium text-ink shadow-sm' : 'text-ink-soft hover:text-ink'}`}
              >
                {SPEEDS[k].label}
              </button>
            ))}
          </div>
          <div aria-live="polite" className="mt-6 min-h-16 text-center">
            {result && (
              <>
                <p className="text-sm text-ink-soft">Hasilnya</p>
                <p className="mt-1 text-2xl font-medium text-sky-deep">{result.title}</p>
                {active.length > 2 && (
                  <button
                    type="button"
                    className="mt-2 min-h-11 text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                    onClick={() => void run(() => setActivityEnabled(result.id, false)).then(() => setResult(null))}
                  >
                    Keluarkan dari putaran berikutnya
                  </button>
                )}
              </>
            )}
          </div>
        </Card>

        <Card>
          <h2>Daftar aktivitas</h2>
          <p className="mt-1.5 text-ink-soft">
            {all.length} dari {MAX_ACTIVITIES} aktivitas, {active.length} ikut diputar
          </p>

          <form onSubmit={submit} className="mt-5 flex items-end gap-2">
            <div className="flex-1">
              <Input label="Aktivitas baru" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} disabled={full} />
            </div>
            <Button type="submit" className="min-h-11" disabled={!title.trim() || full} loading={busy}>
              <Plus className="size-4.5" aria-hidden="true" />
              Tambah
            </Button>
          </form>

          {ideas.length > 0 && !full && (
            <div className="mt-5">
              <p className="text-sm text-ink-soft">Ide cepat, ketuk untuk menambah</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {ideas.map((idea) => (
                  <li key={idea}>
                    <button
                      type="button"
                      onClick={() => void add(idea)}
                      disabled={busy}
                      className="min-h-11 rounded-xl border border-line px-3 text-sm transition-colors hover:bg-surface-2 disabled:opacity-60"
                    >
                      {idea}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data !== null && all.length === 0 ? (
            <p className="mt-6 flex items-center gap-3 rounded-xl bg-surface-2 p-4 text-ink-soft">
              <Dices className="size-5 shrink-0" aria-hidden="true" />
              Belum ada aktivitas. Tulis sendiri atau ketuk salah satu ide di atas
            </p>
          ) : (
            <ul className="mt-6 divide-y divide-line">
              {all.map((o) => (
                <li key={o.id} className="flex min-h-12 items-center gap-3 py-1">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={o.enabled}
                      onChange={(e) => void run(() => setActivityEnabled(o.id, e.target.checked))}
                      className="size-5 shrink-0 accent-sky-deep"
                    />
                    <span className={o.enabled ? 'truncate' : 'truncate text-ink-soft line-through'}>{o.title}</span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Hapus ${o.title}`}
                    title="Hapus"
                    onClick={() => void run(() => deleteActivity(o.id)).then(() => setResult((r) => (r?.id === o.id ? null : r)))}
                    className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-surface-2 hover:text-bad"
                  >
                    <Trash2 className="size-4.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
