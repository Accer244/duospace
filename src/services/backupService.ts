import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from 'fflate'
import { getSupabase } from '@/lib/supabase'
import type { Membership } from '@/types/auth'
import { buildReport, type Row } from '@/utils/backupReport'
import { toCsv } from '@/utils/csv'
import { dateKey } from '@/utils/jakarta'

export interface BackupProgress {
  done: number
  total: number
  label: string
}

export interface BackupResult {
  blob: Blob
  filename: string
  bytes: number
  /** Jumlah baris per jenis data, untuk ringkasan. */
  counts: Record<string, number>
}

/** Gagal pada satu jenis data; cadangan yang kurang lengkap tidak pernah diberikan diam-diam. */
export class BackupError extends Error {
  readonly label: string
  readonly detail: unknown
  constructor(label: string, detail: unknown) {
    super(`Gagal mengambil ${label}`)
    this.label = label
    this.detail = detail
  }
}

/** Tabel tanpa foto: semua kolom. */
const PLAIN: { key: string; label: string }[] = [
  { key: 'wallets', label: 'Dompet' },
  { key: 'transactions', label: 'Transaksi' },
  { key: 'transfers', label: 'Transfer' },
  { key: 'tasks', label: 'Tugas' },
  { key: 'task_history', label: 'Riwayat tugas' },
  { key: 'events', label: 'Agenda' },
  { key: 'notes', label: 'Catatan' },
  { key: 'goals', label: 'Target' },
  { key: 'goal_logs', label: 'Catatan target' },
  { key: 'messages', label: 'Obrolan' },
  { key: 'story_settings', label: 'Pengaturan cerita' },
]

/** Tabel dengan foto (data URL, besar): kolom foto hanya diambil bila diminta. */
const WITH_PHOTO: { key: string; label: string; base: string }[] = [
  { key: 'wishes', label: 'Wishlist', base: 'id, workspace_id, name, description, category, priority, target_price, achieved_at, created_by, created_at' },
  { key: 'story_chapters', label: 'Bab cerita', base: 'id, workspace_id, chapter_date, title, body, created_by, created_at' },
  // `thumb` tidak disimpan: dapat dibuat ulang dari `image`.
  { key: 'memories', label: 'Galeri foto', base: 'id, workspace_id, taken_on, caption, created_by, created_at' },
]

const ROWS_PER_PAGE = 500
const PHOTOS_PER_PAGE = 10

const aborted = () => new DOMException('Dibatalkan', 'AbortError')

/** Ambil semua baris (Supabase membatasi 1000 per permintaan) halaman demi halaman. */
async function* pages(
  workspaceId: string,
  table: string,
  columns: string,
  pageSize: number,
  signal: AbortSignal,
): AsyncGenerator<Record<string, unknown>[]> {
  const seen = new Set<unknown>()
  for (let from = 0; ; from += pageSize) {
    if (signal.aborted) throw aborted()
    let rows: Record<string, unknown>[] | null = null
    let lastError: unknown
    // Satu kali ulang untuk gangguan jaringan sesaat.
    for (let attempt = 0; attempt < 2 && rows === null; attempt++) {
      const { data, error } = await getSupabase()
        .from(table)
        .select(columns)
        .eq('workspace_id', workspaceId)
        .order(table === 'story_settings' ? 'workspace_id' : 'id') // story_settings tidak punya kolom id (kuncinya workspace_id)
        .range(from, from + pageSize - 1)
      if (error) lastError = error
      else rows = data as unknown as Record<string, unknown>[]
    }
    if (rows === null) throw lastError
    // Baris yang ditambah pasangan saat unduhan berjalan bisa menggeser halaman; buang duplikat.
    const fresh = rows.filter((r) => !seen.has(r.id ?? r.workspace_id))
    fresh.forEach((r) => seen.add(r.id ?? r.workspace_id))
    if (fresh.length > 0) yield fresh
    if (rows.length < pageSize) return
  }
}

export interface BackupOptions {
  photos: boolean
}

export async function createBackup(
  membership: Membership,
  options: BackupOptions,
  onProgress: (p: BackupProgress) => void,
  signal: AbortSignal,
  now = new Date(),
): Promise<BackupResult> {
  const { workspaceId } = membership
  const jobs = [
    ...PLAIN.map((t) => ({ ...t, columns: '*', pageSize: ROWS_PER_PAGE })),
    ...WITH_PHOTO.map((t) => ({
      key: t.key,
      label: t.label,
      columns: options.photos ? `${t.base}, image` : t.base,
      pageSize: options.photos ? PHOTOS_PER_PAGE : ROWS_PER_PAGE,
    })),
  ]
  const total = jobs.length + 1
  const counts: Record<string, number> = {}
  const data: Record<string, Row[]> = {}

  for (const [i, job] of jobs.entries()) {
    if (signal.aborted) throw aborted()
    onProgress({ done: i, total, label: job.label })
    const all: Row[] = []
    try {
      for await (const rows of pages(workspaceId, job.key, job.columns, job.pageSize, signal)) {
        all.push(...rows)
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new BackupError(job.label, e)
    }
    data[job.key] = all
    counts[job.key] = all.length
  }

  onProgress({ done: jobs.length, total, label: 'Menyusun file' })
  const members = [membership.me, ...(membership.partner ? [membership.partner] : [])].map((m) => ({
    id: m.id,
    display_name: m.display_name,
    avatar: options.photos ? m.avatar : null,
  }))
  const report = buildReport({ workspaceName: membership.workspaceName, exportedAt: now, members, data })
  const readme = [
    'CADANGAN DUOSPACE',
    '',
    '1. Ekstrak dulu file ZIP ini (klik kanan > Extract All, atau "Ekstrak" di HP).',
    '2. Buka "Lihat-Cadangan.html" dengan Chrome, Edge, atau browser lain. Tidak perlu internet.',
    ...(options.photos ? ['3. Semua foto juga tersimpan sebagai file biasa di folder "foto".'] : []),
    '',
    'Isinya hanya data yang dapat kamu lihat. File tidak dienkripsi, simpan di tempat aman.',
  ].join('\r\n')
  const blob = await zipFiles(
    [
      { name: 'BACA-SAYA.txt', bytes: strToU8(readme) },
      { name: 'Lihat-Cadangan.html', bytes: strToU8(report.html) },
      ...report.photos.map((p) => ({ ...p, stored: true })),
    ],
    now,
    signal,
  )
  return { blob, filename: `duospace-cadangan-${dateKey(now)}.zip`, bytes: blob.size, counts }
}

/** Susun ZIP bertahap (jeda ke browser tiap ~2 MB). Foto JPEG disimpan apa adanya, tidak dikompres ulang. */
async function zipFiles(entries: { name: string; bytes: Uint8Array; stored?: boolean }[], now: Date, signal: AbortSignal): Promise<Blob> {
  const out: Uint8Array[] = []
  let failure: Error | null = null
  const zip = new Zip((err, chunk) => {
    if (err) failure = err
    else out.push(chunk)
  })
  let since = 0
  for (const entry of entries) {
    if (signal.aborted) {
      zip.terminate()
      throw aborted()
    }
    const file = entry.stored ? new ZipPassThrough(entry.name) : new ZipDeflate(entry.name, { level: 6 })
    file.mtime = now
    zip.add(file)
    file.push(entry.bytes, true)
    since += entry.bytes.length
    if (since > 2_000_000) {
      since = 0
      await new Promise((resolve) => setTimeout(resolve))
    }
  }
  zip.end()
  if (failure) throw failure
  return new Blob(out as BlobPart[], { type: 'application/zip' })
}

/** Keuangan (transaksi + transfer antar dompet) sebagai CSV untuk Excel/Google Sheets. */
export async function createFinanceCsv(membership: Membership, signal: AbortSignal, now = new Date()): Promise<BackupResult> {
  const { workspaceId } = membership
  const collect = async (table: string, label: string) => {
    const all: Record<string, unknown>[] = []
    try {
      for await (const rows of pages(workspaceId, table, '*', ROWS_PER_PAGE, signal)) all.push(...rows)
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new BackupError(label, e)
    }
    return all
  }
  const wallets = await collect('wallets', 'Dompet')
  const transactions = await collect('transactions', 'Transaksi')
  const transfers = await collect('transfers', 'Transfer')

  const walletName = new Map(wallets.map((w) => [w.id, String(w.name)]))
  const person = (id: unknown) =>
    id === membership.me.id ? membership.me.display_name : membership.partner && id === membership.partner.id ? membership.partner.display_name : ''
  const text = (v: unknown) => (v == null ? '' : String(v))

  const rows: { date: string; line: (string | number)[] }[] = [
    ...transactions.map((t) => ({
      date: text(t.occurred_on),
      line: [
        text(t.occurred_on),
        t.kind === 'income' ? 'Pemasukan' : 'Pengeluaran',
        Number(t.amount),
        walletName.get(t.wallet_id) ?? '',
        text(t.method),
        text(t.category),
        text(t.note),
        person(t.created_by),
      ],
    })),
    ...transfers.map((t) => ({
      date: text(t.occurred_on),
      line: [
        text(t.occurred_on),
        'Transfer',
        Number(t.amount),
        `${walletName.get(t.from_wallet_id) ?? '?'} → ${walletName.get(t.to_wallet_id) ?? '?'}`,
        '',
        '',
        text(t.note),
        person(t.created_by),
      ],
    })),
  ].sort((a, b) => a.date.localeCompare(b.date))

  const csv = toCsv([['Tanggal', 'Jenis', 'Jumlah (Rp)', 'Dompet', 'Metode', 'Kategori', 'Catatan', 'Dicatat oleh'], ...rows.map((r) => r.line)])
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  return {
    blob,
    filename: `duospace-keuangan-${dateKey(now)}.csv`,
    bytes: blob.size,
    counts: { transactions: transactions.length, transfers: transfers.length },
  }
}

/** Mulai unduhan di browser. */
export function saveFile(result: BackupResult): void {
  const url = URL.createObjectURL(result.blob)
  const a = document.createElement('a')
  a.href = url
  a.download = result.filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Beri waktu browser mulai membaca blob sebelum dilepas.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
