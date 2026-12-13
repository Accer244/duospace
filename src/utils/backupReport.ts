import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
/** Menyusun isi cadangan menjadi dokumen PDF. */

export type Row = Record<string, unknown>

export interface ReportInput {
  workspaceName: string
  exportedAt: Date
  members: { id: string; display_name: string; avatar?: string | null }[]
  data: Record<string, Row[]>
}

const WORDS: Record<string, string> = {
  todo: 'Belum dikerjakan', in_progress: 'Dikerjakan', done: 'Selesai', low: 'Rendah', medium: 'Sedang', high: 'Tinggi',
  income: 'Pemasukan', expense: 'Pengeluaran', once: 'Sekali', daily: 'Harian', weekly: 'Mingguan', monthly: 'Bulanan',
  cash: 'Tunai', bank: 'Bank', ewallet: 'E-wallet', savings: 'Tabungan', other: 'Lainnya',
}

type Kind = 'text' | 'date' | 'time' | 'word' | 'money' | 'person' | 'wallet' | 'task' | 'goal' | 'yes' | 'photo'
type Column = [field: string, title: string, kind?: Kind]

const SECTIONS: [key: string, title: string, columns: Column[]][] = [
  ['wallets', 'Dompet', [['name', 'Nama'], ['kind', 'Jenis', 'word'], ['opening_balance', 'Saldo awal', 'money'], ['is_private', 'Pribadi', 'yes'], ['archived', 'Diarsipkan', 'yes']]],
  ['transactions', 'Transaksi', [['occurred_on', 'Tanggal', 'date'], ['kind', 'Jenis', 'word'], ['amount', 'Jumlah', 'money'], ['wallet_id', 'Dompet', 'wallet'], ['method', 'Metode'], ['category', 'Kategori'], ['note', 'Catatan'], ['created_by', 'Oleh', 'person']]],
  ['transfers', 'Transfer', [['occurred_on', 'Tanggal', 'date'], ['from_wallet_id', 'Dari', 'wallet'], ['to_wallet_id', 'Ke', 'wallet'], ['amount', 'Jumlah', 'money'], ['note', 'Catatan'], ['created_by', 'Oleh', 'person']]],
  ['tasks', 'Tugas', [['title', 'Judul'], ['description', 'Keterangan'], ['status', 'Status', 'word'], ['priority', 'Prioritas', 'word'], ['category', 'Kategori'], ['due_date', 'Tenggat', 'date'], ['assignee_id', 'Penanggung jawab', 'person']]],
  ['task_history', 'Riwayat tugas', [['created_at', 'Waktu', 'time'], ['task_id', 'Tugas', 'task'], ['from_status', 'Dari', 'word'], ['to_status', 'Menjadi', 'word'], ['actor_id', 'Oleh', 'person']]],
  ['events', 'Agenda', [['starts_at', 'Mulai', 'time'], ['ends_at', 'Selesai', 'time'], ['title', 'Judul'], ['description', 'Keterangan'], ['category', 'Kategori'], ['is_private', 'Pribadi', 'yes'], ['created_by', 'Oleh', 'person']]],
  ['notes', 'Catatan', [['title', 'Judul'], ['content', 'Isi'], ['category', 'Kategori'], ['is_private', 'Pribadi', 'yes'], ['updated_at', 'Diubah', 'time'], ['created_by', 'Oleh', 'person']]],
  ['wishes', 'Wishlist', [['name', 'Nama'], ['description', 'Keterangan'], ['target_price', 'Harga', 'money'], ['priority', 'Prioritas', 'word'], ['achieved_at', 'Tercapai', 'time'], ['image', 'Foto', 'photo']]],
  ['goals', 'Target', [['title', 'Judul'], ['description', 'Keterangan'], ['cadence', 'Jenis', 'word'], ['target_amount', 'Nominal', 'money'], ['deadline', 'Tenggat', 'date'], ['achieved_at', 'Tercapai', 'time']]],
  ['goal_logs', 'Catatan target', [['logged_on', 'Tanggal', 'date'], ['goal_id', 'Target', 'goal'], ['amount', 'Setoran', 'money'], ['created_by', 'Oleh', 'person']]],
  ['messages', 'Obrolan', [['created_at', 'Waktu', 'time'], ['sender_id', 'Pengirim', 'person'], ['body', 'Pesan']]],
  ['story_settings', 'Pengaturan cerita', [['title', 'Judul'], ['intro', 'Pembuka'], ['since', 'Bersama sejak', 'date'], ['closing', 'Penutup']]],
  ['story_chapters', 'Bab cerita', [['chapter_date', 'Tanggal', 'date'], ['title', 'Judul'], ['body', 'Cerita'], ['image', 'Foto', 'photo']]],
  ['memories', 'Galeri foto', [['taken_on', 'Tanggal', 'date'], ['caption', 'Keterangan'], ['image', 'Foto', 'photo']]],
]

const DATE = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' })
const TIME = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' })

/** Font bawaan PDF hanya mengenal huruf Latin; emoji dan aksara lain diberi penanda. */
const clean = (v: unknown) =>
  String(v)
    .replace(/→/g, '->')
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\p{Extended_Pictographic}(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f)*/gu, '[emoji]')
    .replace(/[^\t\n\r -~¡-ÿ‘’“”–—…•€[\]]/g, '?')

const BLUE: [number, number, number] = [62, 99, 186]
const INK: [number, number, number] = [30, 41, 59]
const MARGIN = 14
const PHOTO = 28

export function buildReport({ workspaceName, exportedAt, members, data }: ReportInput): ArrayBuffer {
  const lookup = (rows: Row[] | undefined, field: string) => new Map((rows ?? []).map((r) => [r.id, String(r[field])]))
  const names = {
    person: new Map<unknown, string>(members.map((m) => [m.id, m.display_name])),
    wallet: lookup(data.wallets, 'name'),
    task: lookup(data.tasks, 'title'),
    goal: lookup(data.goals, 'title'),
  }

  const cell = (row: Row, [field, , kind = 'text']: Column): string => {
    const v = row[field]
    if (kind === 'photo') return ''
    if (kind === 'person' && row.is_bot) return 'Bot'
    if (v == null || v === '') return '-'
    if (kind === 'date') return DATE.format(new Date(`${String(v)}T00:00:00Z`))
    if (kind === 'time') return TIME.format(new Date(String(v)))
    if (kind === 'word') return WORDS[String(v)] ?? String(v)
    if (kind === 'money') return `Rp ${Number(v).toLocaleString('id-ID')}`
    if (kind === 'yes') return v ? 'Ya' : '-'
    if (kind === 'text') return String(v)
    return names[kind].get(v) ?? '-'
  }

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  const endY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const table = { margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN }, theme: 'striped' as const, rowPageBreak: 'avoid' as const, styles: { fontSize: 9, cellPadding: 2.5, textColor: INK, overflow: 'linebreak' as const }, headStyles: { fillColor: BLUE, textColor: 255 } }

  doc.setFillColor(...BLUE).rect(0, 0, width, 34, 'F')
  doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(22).text('Cadangan DUOSPACE', MARGIN, 16)
  doc.setFont('helvetica', 'normal').setFontSize(11)
  doc.text(clean(`${workspaceName} (${members.map((m) => m.display_name).join(' & ')})`), MARGIN, 24)
  doc.text(clean(`Dibuat ${TIME.format(exportedAt)} WIB`), MARGIN, 30)
  autoTable(doc, { ...table, startY: 42, tableWidth: 120, head: [['Bagian', 'Jumlah']], body: SECTIONS.map(([key, title]) => [title, String(data[key]?.length ?? 0)]) })

  const filled = SECTIONS.filter(([key]) => data[key]?.length)
  let y = height
  for (const [key, title, columns] of filled) {
    const rows = [...data[key]]
    const dateField = columns.find((c) => c[2] === 'date' || c[2] === 'time')?.[0]
    if (dateField) rows.sort((a, b) => String(a[dateField]).localeCompare(String(b[dateField])))
    const photoAt = columns.findIndex((c) => c[2] === 'photo' && rows.some((r) => r.image))
    const shown = columns.filter((c, i) => c[2] !== 'photo' || i === photoAt)
    if (y > height - (photoAt < 0 ? 45 : 70)) {
      doc.addPage()
      y = MARGIN
    }
    doc.setTextColor(...BLUE).setFont('helvetica', 'bold').setFontSize(14).text(`${title} (${rows.length})`, MARGIN, y + 4)
    autoTable(doc, {
      ...table,
      startY: y + 7,
      head: [shown.map((c) => c[1])],
      body: rows.map((r) => shown.map((c) => clean(cell(r, c)))),
      columnStyles: photoAt < 0 ? {} : { [photoAt]: { cellWidth: PHOTO + 5, minCellHeight: PHOTO + 5 } },
      didDrawCell: (d) => {
        if (d.section !== 'body' || d.column.index !== photoAt) return
        const url = rows[d.row.index].image
        if (typeof url !== 'string' || !url.startsWith('data:image/jpeg;base64,')) return
        try {
          const size = doc.getImageProperties(url)
          const scale = PHOTO / Math.max(size.width, size.height)
          doc.addImage(url, 'JPEG', d.cell.x + 2.5, d.cell.y + 2.5, size.width * scale, size.height * scale)
        } catch {
          doc.setFontSize(8).text('Foto rusak', d.cell.x + 2.5, d.cell.y + 6)
        }
      },
    })
    y = endY() + 8
  }

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(120)
    doc.text(`Halaman ${i} dari ${pages}`, width - MARGIN, height - 6, { align: 'right' })
  }
  return doc.output('arraybuffer')
}
