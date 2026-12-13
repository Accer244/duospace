import { Download, FileSpreadsheet, ShieldAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { createBackup, createFinanceCsv, saveFile, BackupError, type BackupProgress, type BackupResult } from '@/services/backupService'
import { useToast } from '@/hooks/useToast'
import type { Membership } from '@/types/auth'
import { authErrorMessage } from '@/utils/authErrors'

const LABEL: Record<string, string> = {
  wallets: 'dompet',
  transactions: 'transaksi',
  transfers: 'transfer',
  tasks: 'tugas',
  task_history: 'riwayat tugas',
  goal_logs: 'catatan target',
  events: 'agenda',
  notes: 'catatan',
  wishes: 'wishlist',
  goals: 'target',
  messages: 'pesan',
  story_chapters: 'bab cerita',
  memories: 'foto galeri',
}

function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

type Kind = 'backup' | 'csv'

export function BackupCard({ membership }: { membership: Membership }) {
  const toast = useToast()
  const [photos, setPhotos] = useState(true)
  const [running, setRunning] = useState<Kind | null>(null)
  const [progress, setProgress] = useState<BackupProgress | null>(null)
  const [result, setResult] = useState<BackupResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)

  // Pindah halaman saat unduhan berjalan: hentikan permintaan yang tersisa.
  useEffect(() => () => abort.current?.abort(), [])

  const run = async (kind: Kind) => {
    const controller = new AbortController()
    abort.current = controller
    setRunning(kind)
    setError(null)
    setResult(null)
    setProgress({ done: 0, total: 1, label: 'Memulai' })
    try {
      const made =
        kind === 'backup'
          ? await createBackup(membership, { photos }, setProgress, controller.signal)
          : await createFinanceCsv(membership, controller.signal)
      setResult(made)
      saveFile(made)
      toast({ tone: 'success', title: kind === 'backup' ? 'Cadangan siap' : 'Ekspor keuangan siap', description: made.filename })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        // Sertakan pesan asli server (kode + teks) agar penyebab sebenarnya terlihat, bukan hanya pesan umum.
        const raw = (e instanceof BackupError ? e.detail : e) as { message?: string; code?: string } | null
        const tech = [raw?.code, raw?.message].filter(Boolean).join(' ')
        const friendly = e instanceof BackupError ? `${e.message}: ${authErrorMessage(e.detail)}` : authErrorMessage(e)
        setError(tech ? `${friendly} (Detail teknis: ${tech})` : friendly)
      }
    } finally {
      abort.current = null
      setRunning(null)
    }
  }

  const summary = result
    ? Object.entries(result.counts)
        .filter(([k, n]) => n > 0 && k !== 'story_settings')
        .map(([k, n]) => `${n} ${LABEL[k] ?? k}`)
        .join(', ')
    : ''

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">
        Unduh semua data ruang ini (tugas, agenda, catatan, wishlist, keuangan, target, obrolan, cerita, dan foto) sebagai satu file ZIP untuk kamu
        simpan sendiri. Ekstrak, lalu buka Lihat-Cadangan.html di browser.
      </p>

      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={photos} disabled={running !== null} onChange={(e) => setPhotos(e.target.checked)} />
        <span className="min-w-0">
          Sertakan foto
          <span className="block text-sm text-ink-soft">Galeri, foto cerita, wishlist, dan avatar. File jauh lebih besar; matikan bila hanya butuh teks dan angka.</span>
        </span>
      </label>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button onClick={() => void run('backup')} loading={running === 'backup'} disabled={running !== null}>
          <Download className="size-4.5" aria-hidden="true" /> Unduh cadangan
        </Button>
        <Button variant="secondary" onClick={() => void run('csv')} loading={running === 'csv'} disabled={running !== null}>
          <FileSpreadsheet className="size-4.5" aria-hidden="true" /> Ekspor keuangan (CSV)
        </Button>
      </div>

      {running && progress && (
        <div className="space-y-2" role="status">
          <div
            role="progressbar"
            aria-label="Kemajuan cadangan"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            className="h-2 overflow-hidden rounded-full bg-surface-2"
          >
            <div className="h-full rounded-full bg-sky transition-[width]" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
          <p className="text-sm text-ink-soft">
            {running === 'backup' ? `Mengambil ${progress.label.toLowerCase()}… (${progress.done}/${progress.total})` : 'Mengambil data keuangan…'}
          </p>
          <Button variant="quiet" className="-ml-3" onClick={() => abort.current?.abort()}>
            Batal
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm break-words text-bad">
          {error}. Tidak ada file yang dibuat; coba lagi.
        </p>
      )}

      {result && !running && (
        <div role="status" className="rounded-2xl bg-sky/15 p-4 text-sm">
          <p className="font-semibold break-all">{result.filename}</p>
          <p className="text-ink-soft">
            {formatBytes(result.bytes)}
            {summary && ` · ${summary}`}
          </p>
          <p className="mt-2">Jika unduhan tidak mulai sendiri, tekan tombol di bawah.</p>
          <Button variant="secondary" className="mt-2" onClick={() => saveFile(result)}>
            Simpan file
          </Button>
        </div>
      )}

      <p className="flex gap-2 text-sm text-ink-soft">
        <ShieldAlert className="mt-0.5 size-4.5 shrink-0 text-warn" aria-hidden="true" />
        <span>
          File tidak dienkripsi dan memuat obrolan serta keuangan kalian; simpan di tempat aman. Isinya hanya yang bisa kamu lihat, jadi catatan, agenda,
          dan target pribadi pasanganmu tidak ikut.
        </span>
      </p>
    </div>
  )
}
