import { ArrowLeft, ClipboardCopy, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { StatusRow } from '@/components/system/StatusRow'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/hooks/useToast'
import { GROUP_ORDER, runHealthCheck, summarize, toReportText, type HealthReport, type HealthStatus } from '@/services/healthCheckService'

const tone: Record<HealthStatus, 'ok' | 'warn' | 'bad' | 'neutral'> = { ok: 'ok', warn: 'warn', bad: 'bad', info: 'neutral' }

export function HealthPage() {
  const toast = useToast()
  const [report, setReport] = useState<HealthReport | null>(null)
  const [running, setRunning] = useState(true)
  const [checkedAt, setCheckedAt] = useState<Date | null>(null)
  const alive = useRef(true)

  const run = useCallback(async () => {
    setRunning(true)
    const r = await runHealthCheck()
    if (!alive.current) return
    setReport(r)
    setCheckedAt(new Date())
    setRunning(false)
  }, [])

  useEffect(() => {
    alive.current = true
    void run()
    return () => {
      alive.current = false
    }
  }, [run])

  const copy = async () => {
    if (!report) return
    try {
      await navigator.clipboard.writeText(toReportText(report))
      toast({ tone: 'success', title: 'Laporan disalin', description: 'Tempel ke chat untuk dikirim. Tidak berisi rahasia.' })
    } catch {
      toast({ tone: 'error', title: 'Tidak bisa menyalin', description: 'Izinkan akses clipboard di browser.' })
    }
  }

  const s = report ? summarize(report.items) : null

  return (
    <>
      <Link to="/settings" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-sky-deep hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Pengaturan
      </Link>
      <PageHeader
        title="Cek kesehatan"
        description="Memeriksa perangkat ini, database, keamanan tamu, dan jalur notifikasi. Hanya membaca; tidak mengubah data."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void run()} loading={running}>
              {!running && <RefreshCw className="size-4" aria-hidden="true" />}
              Periksa ulang
            </Button>
            <Button variant="secondary" onClick={() => void copy()} disabled={!report || running}>
              <ClipboardCopy className="size-4" aria-hidden="true" />
              Salin laporan
            </Button>
          </div>
        }
      />

      <div role="status" aria-live="polite" data-testid="ringkasan" className="mb-6 rounded-3xl border border-line bg-surface p-5 sm:p-6">
        {running || !s ? (
          <Skeleton className="h-6 w-64" />
        ) : (
          <>
            <p className="text-lg font-semibold">
              {s.bad > 0 ? `${s.bad} masalah perlu diperbaiki` : s.warn > 0 ? `${s.warn} peringatan` : 'Semua baik'}
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              {s.bad} masalah · {s.warn} peringatan · {s.ok} baik
              {checkedAt && ` · diperiksa ${checkedAt.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })} WIB`}
            </p>
          </>
        )}
      </div>

      {report &&
        GROUP_ORDER.map((g) => {
          const rows = report.items.filter((i) => i.group === g)
          if (rows.length === 0) return null
          return (
            <section key={g} aria-labelledby={`kes-${g}`} className="mb-6">
              <h2 id={`kes-${g}`} className="mb-2 text-base">
                {g}
              </h2>
              <ul className="divide-y divide-line rounded-3xl border border-line bg-surface px-5 sm:px-6">
                {rows.map((r) => (
                  <StatusRow key={r.id} tone={tone[r.status]} title={r.label} detail={r.detail} />
                ))}
              </ul>
            </section>
          )
        })}
    </>
  )
}
