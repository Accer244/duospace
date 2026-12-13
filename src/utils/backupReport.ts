/** Menyusun isi cadangan menjadi halaman HTML yang bisa dibaca langsung; foto dipisah menjadi file .jpg. */

export type Row = Record<string, unknown>

export interface ReportInput {
  workspaceName: string
  exportedAt: Date
  members: { id: string; display_name: string; avatar?: string | null }[]
  data: Record<string, Row[]>
}

const esc = (v: unknown) =>
  String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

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

const fromDataUrl = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))

export function buildReport({ workspaceName, exportedAt, members, data }: ReportInput) {
  const photos: { name: string; bytes: Uint8Array }[] = []
  const lookup = (rows: Row[] | undefined, field: string) => new Map((rows ?? []).map((r) => [r.id, String(r[field])]))
  const people = new Map<unknown, string>(members.map((m) => [m.id, m.display_name]))
  const names = { person: people, wallet: lookup(data.wallets, 'name'), task: lookup(data.tasks, 'title'), goal: lookup(data.goals, 'title') }

  const photo = (url: unknown, name: string) => {
    if (typeof url !== 'string' || !url.startsWith('data:image/jpeg;base64,')) return ''
    const path = `foto/${name}.jpg`
    photos.push({ name: path, bytes: fromDataUrl(url) })
    return `<a href="${path}"><img src="${path}" alt="${esc(name)}" loading="lazy"></a>`
  }

  const cell = (row: Row, [field, , kind = 'text']: Column, photoName: string) => {
    const v = row[field]
    if (kind === 'photo') return photo(v, photoName)
    if (kind === 'person' && row.is_bot) return 'Bot'
    if (v == null || v === '') return ''
    if (kind === 'date') return DATE.format(new Date(`${String(v)}T00:00:00Z`))
    if (kind === 'time') return TIME.format(new Date(String(v)))
    if (kind === 'word') return esc(WORDS[String(v)] ?? v)
    if (kind === 'money') return `Rp ${Number(v).toLocaleString('id-ID')}`
    if (kind === 'yes') return v ? 'Ya' : ''
    if (kind === 'text') return esc(v)
    return esc(names[kind].get(v) ?? '-')
  }

  const avatars = members.map((m, i) => photo(m.avatar, `profil-${i + 1}`)).join(' ')
  const sections = SECTIONS.map(([key, title, columns], s) => {
    const rows = [...(data[key] ?? [])]
    const dateField = columns.find((c) => c[2] === 'date' || c[2] === 'time')?.[0]
    if (dateField) rows.sort((a, b) => String(a[dateField]).localeCompare(String(b[dateField])))
    const body = rows.map((r, i) => `<tr>${columns.map((c) => `<td>${cell(r, c, `${key}-${i + 1}`)}</td>`).join('')}</tr>`)
    const table = rows.length
      ? `<div><table><thead><tr>${columns.map((c) => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${body.join('\n')}</tbody></table></div>`
      : '<p>Belum ada data.</p>'
    return { link: `<a href="#s${s}">${title} (${rows.length})</a>`, html: `<section id="s${s}"><h2>${title} (${rows.length})</h2>${table}</section>` }
  })

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'">
<title>Cadangan DUOSPACE</title>
<style>
:root{color-scheme:light dark}body{font-family:system-ui,sans-serif;margin:0 auto;max-width:70rem;padding:1rem}
nav{display:flex;flex-wrap:wrap;gap:.5rem 1rem}section>div{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.9rem}
th,td{border:1px solid #8886;padding:.4rem .6rem;text-align:left;vertical-align:top}td{white-space:pre-wrap;min-width:5rem}img{max-width:10rem;max-height:10rem}
</style></head><body>
<h1>Cadangan DUOSPACE</h1>
<p>${esc(workspaceName)} · ${esc(members.map((m) => m.display_name).join(' & '))} · dibuat ${TIME.format(exportedAt)} WIB</p>
<p>${avatars}</p>
<nav>${sections.map((s) => s.link).join('')}</nav>
${sections.map((s) => s.html).join('\n')}
</body></html>`

  return { html, photos }
}
