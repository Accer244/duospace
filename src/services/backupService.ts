import { Zip, ZipDeflate, strToU8 } from 'fflate'
import { getSupabase } from '@/lib/supabase'
import type { Membership } from '@/types/auth'
import { toCsv } from '@/utils/csv'
import { dateKey } from '@/utils/jakarta'

/** Versi susunan file; naikkan bila bentuknya berubah agar pemulihan di masa depan tahu cara membacanya. */
export const BACKUP_FORMAT = 'duospace-backup'
export const BACKUP_VERSION = 1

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
  // Potongan teks dikumpulkan lalu dijadikan satu Blob: tidak membuat satu string raksasa di memori.
  const parts: string[] = []

  const members = [membership.me, ...(membership.partner ? [membership.partner] : [])].map((m) => ({
    id: m.id,
    display_name: m.display_name,
    ...(options.photos ? { avatar: m.avatar } : {}),
  }))
  parts.push(
    '{',
    `"format":${JSON.stringify(BACKUP_FORMAT)},`,
    `"version":${BACKUP_VERSION},`,
    `"app":"DUOSPACE",`,
    `"exported_at":${JSON.stringify(now.toISOString())},`,
    `"exported_by":${JSON.stringify(membership.me.id)},`,
    `"workspace":${JSON.stringify({ id: workspaceId, name: membership.workspaceName })},`,
    `"members":${JSON.stringify(members)},`,
    `"includes_photos":${options.photos},`,
    '"notes":' +
      JSON.stringify([
        'Berisi data yang dapat dilihat pemilik cadangan; item pribadi pasangan tidak ikut.',
        'Kolom thumb galeri tidak disimpan; dapat dibuat ulang dari image.',
        'Log aktivitas dan kode undangan tidak disertakan.',
      ]) +
      ',',
    '"data":{',
  )

  for (const [i, job] of jobs.entries()) {
    if (signal.aborted) throw aborted()
    onProgress({ done: i, total, label: job.label })
    parts.push(`${i ? ',' : ''}${JSON.stringify(job.key)}:[`)
    let count = 0
    try {
      for await (const rows of pages(workspaceId, job.key, job.columns, job.pageSize, signal)) {
        parts.push((count ? ',' : '') + rows.map((r) => JSON.stringify(r)).join(','))
        count += rows.length
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new BackupError(job.label, e)
    }
    parts.push(']')
    counts[job.key] = count
  }

  onProgress({ done: jobs.length, total, label: 'Menyusun file' })
  parts.push('},', `"counts":${JSON.stringify(counts)}`, '}')
  const name = `duospace-cadangan-${dateKey(now)}`
  const blob = await zipText(parts, `${name}.json`, now, signal)
  return { blob, filename: `${name}.zip`, bytes: blob.size, counts }
}

/**
 * Kompres potongan teks menjadi satu file ZIP berisi satu berkas JSON. Dikerjakan bertahap (jeda ke browser
 * tiap ~2 MB) agar halaman tidak membeku pada cadangan besar, tanpa membuat satu string/array raksasa.
 */
async function zipText(parts: string[], entry: string, now: Date, signal: AbortSignal): Promise<Blob> {
  const out: Uint8Array[] = []
  let failure: Error | null = null
  const zip = new Zip((err, chunk) => {
    if (err) failure = err
    else out.push(chunk)
  })
  const file = new ZipDeflate(entry, { level: 6 })
  file.mtime = now
  zip.add(file)
  let since = 0
  for (const part of parts) {
    if (signal.aborted) {
      zip.terminate()
      throw aborted()
    }
    const bytes = strToU8(part)
    file.push(bytes)
    since += bytes.length
    if (since > 2_000_000) {
      since = 0
      await new Promise((resolve) => setTimeout(resolve))
    }
  }
  file.push(new Uint8Array(0), true)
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
