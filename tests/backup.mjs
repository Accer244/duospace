// Uji layanan cadangan & ekspor CSV (src/services/backupService.ts) dengan klien Supabase tiruan, tanpa browser.
import { build } from 'esbuild'
import { unzipSync, strFromU8 } from 'fflate'

const out = await build({
  entryPoints: ['src/services/backupService.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '@': './src' },
  plugins: [
    {
      name: 'fake-supabase',
      setup(b) {
        b.onResolve({ filter: /^@\/lib\/supabase$/ }, () => ({ path: 'fake', namespace: 'fake' }))
        b.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({ contents: 'export const getSupabase = () => globalThis.__db.client()', loader: 'js' }))
      },
    },
  ],
})
const svc = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`)

let pass = 0, fail = 0
const check = (label, cond, extra = '') => {
  if (cond) pass++
  else { fail++; console.log(`GAGAL: ${label} ${extra}`) }
}

const WS = 'ws-1', ME = 'u-me', PARTNER = 'u-partner'
const membership = (partner = true) => ({
  workspaceId: WS,
  workspaceName: 'Ruang Kami',
  me: { id: ME, display_name: 'Rina', avatar: 'data:image/jpeg;base64,QUJD' },
  partner: partner ? { id: PARTNER, display_name: 'Dimas', avatar: null } : null,
})

/** Klien tiruan yang meniru from().select().eq().order().range() milik Supabase. */
function fakeDb(tables, { failures = {}, onPage } = {}) {
  const calls = []
  const left = { ...failures }
  globalThis.__db = {
    calls,
    client: () => ({
      from(table) {
        const q = { table }
        const b = {
          select(cols) { q.cols = cols; return b },
          eq(c, v) { q.eq = [c, v]; return b },
          order(c) { q.order = c; return b },
          async range(from, to) {
            calls.push({ ...q, from, to })
            if (left[table] > 0 || left[table] === Infinity) {
              if (left[table] !== Infinity) left[table]--
              return { data: null, error: { message: 'boom' } }
            }
            // Meniru database asli: story_settings tidak punya kolom `id`.
            if (table === 'story_settings' && q.order === 'id') return { data: null, error: { message: 'column story_settings.id does not exist' } }
            const rows = (tables[table] ?? []).filter((r) => r.workspace_id === q.eq[1])
            const sorted = [...rows].sort((a, c) => String(a.id ?? '').localeCompare(String(c.id ?? '')))
            let page = sorted.slice(from, to + 1)
            if (onPage) page = onPage(table, from, page, sorted) ?? page
            // Supabase hanya mengembalikan kolom yang diminta.
            if (q.cols && q.cols !== '*') {
              const want = q.cols.split(',').map((c) => c.trim())
              page = page.map((r) => Object.fromEntries(want.filter((c) => c in r).map((c) => [c, r[c]])))
            }
            return { data: page, error: null }
          },
        }
        return b
      },
    }),
  }
  return calls
}

const row = (i, extra = {}) => ({ id: `id-${String(i).padStart(6, '0')}`, workspace_id: WS, created_at: '2026-12-01T00:00:00Z', ...extra })
const many = (n, extra = () => ({})) => Array.from({ length: n }, (_, i) => row(i, extra(i)))
const noop = () => {}
const live = () => new AbortController().signal
const unzip = async (res) => unzipSync(new Uint8Array(await res.blob.arrayBuffer()))
const read = async (res) => {
  const files = await unzip(res)
  const html = strFromU8(files['Lihat-Cadangan.html'] ?? new Uint8Array())
  // isi tabel satu bagian, per judul
  const rows = (title) => (html.split(`<h2>${title} (`)[1]?.split('</section>')[0].match(/<tr><td/g) ?? []).length
  return { files, html, rows, names: Object.keys(files) }
}

const dataset = () => ({
  wallets: many(2, (i) => ({ name: `Dompet ${i}` })),
  transactions: many(1234, (i) => ({ kind: 'expense', amount: i + 1, occurred_on: '2026-12-01', note: i === 5 ? 'baris\nbaru "kutip" ; titik koma é 😀' : '' })),
  transfers: [],
  tasks: many(3),
  task_history: many(2),
  events: many(1),
  notes: many(4),
  goals: many(2),
  goal_logs: many(5),
  messages: many(1500, (i) => ({ body: `pesan ${i}` })),
  story_settings: [{ workspace_id: WS, title: 'Cerita Kami', intro: '', since: '2025-03-14', closing: '' }],
  wishes: many(3, () => ({ name: 'x', image: 'data:image/jpeg;base64,QUJD' })),
  story_chapters: many(2, () => ({ title: 't', image: 'data:image/jpeg;base64,QUJD' })),
  memories: many(25, (i) => ({ taken_on: '2026-01-01', caption: `foto ${i}`, image: `data:image/jpeg;base64,QUJD`, thumb: 'THUMB' })),
  // data milik ruang lain tidak boleh ikut
  other: [],
})
dataset().other.push(row(1, { workspace_id: 'ws-lain' }))

// ===== 1. cadangan penuh: bisa dibaca, tanpa JSON
{
  const db = dataset()
  db.transactions.push(row(9999, { workspace_id: 'ws-lain', kind: 'income', amount: 1, note: 'RAHASIA-LAIN' }))
  db.notes[0] = row(0, { title: '<script>x</script>', content: 'isi & "kutip"', created_by: PARTNER, is_private: false })
  const calls = fakeDb(db)
  const r = await read(await svc.createBackup(membership(), { photos: true }, noop, live()))
  check('tidak ada berkas JSON', !r.names.some((n) => n.endsWith('.json')), r.names.join())
  check('ada halaman baca & petunjuk', r.names.includes('Lihat-Cadangan.html') && r.names.includes('BACA-SAYA.txt'))
  check('paginasi lengkap', r.rows('Transaksi') === 1234 && r.rows('Obrolan') === 1500, `${r.rows('Transaksi')} ${r.rows('Obrolan')}`)
  check('ruang lain tidak ikut', !r.html.includes('RAHASIA-LAIN') && calls.every((c) => c.eq[1] === WS))
  check('teks di-escape', !r.html.includes('<script>') && r.html.includes('&lt;script&gt;') && r.html.includes('isi &amp; &quot;kutip&quot;'))
  check('nama orang, bukan id', r.html.includes('<td>Dimas</td>') && !r.html.includes(PARTNER) && !r.html.includes('id-000001'))
  const photos = r.names.filter((n) => n.startsWith('foto/'))
  check('foto jadi file .jpg (25+3+2+avatar)', photos.length === 31 && photos.every((n) => n.endsWith('.jpg')), `${photos.length}`)
  check('foto ditautkan di halaman', photos.every((n) => r.html.includes(`src="${n}"`)))
}

// ===== 2. tanpa foto
{
  const calls = fakeDb(dataset())
  const r = await read(await svc.createBackup(membership(), { photos: false }, noop, live()))
  check('tanpa foto: tidak diminta & tidak ada', !r.names.some((n) => n.startsWith('foto/')) && calls.filter((c) => ['wishes', 'story_chapters', 'memories'].includes(c.table)).every((c) => !c.cols.includes('image')))
  check('tanpa foto: baris galeri tetap ada', r.rows('Galeri foto') === 25)
}

// ===== 3. gagal & batal
{
  fakeDb(dataset(), { failures: { messages: Infinity } })
  let err = null
  try { await svc.createBackup(membership(), { photos: false }, noop, live()) } catch (e) { err = e }
  check('gagal: BackupError "Obrolan"', err?.label === 'Obrolan')
  const calls = fakeDb(dataset())
  const pre = new AbortController(); pre.abort()
  try { await svc.createBackup(membership(), { photos: false }, noop, pre.signal) } catch (e) { err = e }
  check('batal: AbortError tanpa permintaan', err?.name === 'AbortError' && calls.length === 0)
}

// ===== 3b. duplikat akibat geser halaman & gangguan sesaat
{
  fakeDb(dataset(), { onPage: (t, from, page, sorted) => (t === 'transactions' && from === 500 ? [sorted[0], ...page] : undefined) })
  check('duplikat dibuang', (await read(await svc.createBackup(membership(), { photos: false }, noop, live()))).rows('Transaksi') === 1234)
  fakeDb(dataset(), { failures: { messages: 1 } })
  check('gangguan sesaat dicoba ulang', (await read(await svc.createBackup(membership(), { photos: false }, noop, live()))).rows('Obrolan') === 1500)
}

// ===== 4. ruang kosong
{
  fakeDb({})
  const res = await svc.createBackup(membership(false), { photos: false }, noop, live(), new Date('2026-12-13T18:30:00Z'))
  check('kosong: halaman tetap jadi', (await read(res)).html.includes('Belum ada data'))
  check('nama file tanggal Jakarta', res.filename === 'duospace-cadangan-2026-12-14.zip', res.filename)
}

// ===== 7. CSV keuangan
{
  fakeDb({
    wallets: [row(1, { id: 'w1', name: 'BCA' }), row(2, { id: 'w2', name: 'Tunai; "dompet"' })],
    transactions: [
      row(1, { id: 't1', kind: 'expense', amount: 25000, occurred_on: '2026-12-02', wallet_id: 'w1', method: 'QRIS', category: 'Makan', note: '=HYPERLINK("http://x")', created_by: ME }),
      row(2, { id: 't2', kind: 'income', amount: 5000000, occurred_on: '2026-12-01', wallet_id: 'w2', method: '', category: 'Gaji', note: 'bulan; ini', created_by: PARTNER }),
      row(3, { id: 't3', kind: 'expense', amount: 1000, occurred_on: '2026-12-03', wallet_id: null, method: '', category: '', note: '-minus', created_by: 'orang-hilang' }),
    ],
    transfers: [row(4, { id: 'x1', from_wallet_id: 'w1', to_wallet_id: 'w2', amount: 300000, occurred_on: '2026-12-02', note: 'tarik tunai', created_by: ME })],
  })
  const res = await svc.createFinanceCsv(membership(), live(), new Date('2026-12-13T05:00:00Z'))
  const text = await res.blob.text()
  const lines = text.split('\r\n')
  const head = new Uint8Array(await res.blob.arrayBuffer()).slice(0, 3)
  check('CSV: BOM UTF-8 + header', head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf && lines[0] === 'Tanggal;Jenis;Jumlah (Rp);Dompet;Metode;Kategori;Catatan;Dicatat oleh', lines[0])
  check('CSV: 4 baris data urut tanggal', lines.length === 6 && lines[1].startsWith('2026-12-01;Pemasukan;5000000;') && lines[2].startsWith('2026-12-02;') && lines[4].startsWith('2026-12-03;'), JSON.stringify(lines))
  check('CSV: ; dan kutip di dalam sel di-escape', lines[1].includes('"Tunai; ""dompet"""') && lines[1].includes('"bulan; ini"') && lines[1].endsWith(';Dimas'))
  check('CSV: rumus diawali apostrof (anti CSV injection)', text.includes(`"'=HYPERLINK(""http://x"")"`) && text.includes(";'-minus;"))
  check('CSV: transfer menampilkan arah', text.includes('Transfer;300000;' + '"BCA → Tunai; ""dompet"""'))
  check('CSV: dompet hilang/tanpa dompet = kosong, pencatat tak dikenal = kosong', lines[4].includes(';Pengeluaran;1000;;;;') && lines[4].endsWith(';'))
  check('CSV: jumlah angka tanpa tanda kutip', lines[2].includes(';25000;') && lines[2].includes(';Rina'))
  check('CSV: nama file & jumlah', res.filename === 'duospace-keuangan-2026-12-13.csv' && res.counts.transactions === 3 && res.counts.transfers === 1)

  fakeDb({}, { failures: { transactions: Infinity } })
  let err = null
  try { await svc.createFinanceCsv(membership(), live()) } catch (e) { err = e }
  check('CSV: gagal -> BackupError "Transaksi"', err?.label === 'Transaksi')
}

console.log(`Uji cadangan: ${pass} lulus, ${fail} gagal`)
process.exit(fail ? 1 : 0)
