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
  me: { id: ME, display_name: 'Rina', avatar: 'data:image/jpeg;base64,AVATAR' },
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
  return JSON.parse(strFromU8(Object.values(files)[0]))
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
  wishes: many(3, () => ({ name: 'x', image: 'data:image/jpeg;base64,WISH' })),
  story_chapters: many(2, () => ({ title: 't', image: 'data:image/jpeg;base64,CH' })),
  memories: many(25, (i) => ({ taken_on: '2026-01-01', caption: `foto ${i}`, image: `data:image/jpeg;base64,IMG${i}`, thumb: 'THUMB' })),
  // data milik ruang lain tidak boleh ikut
  other: [],
})
dataset().other.push(row(1, { workspace_id: 'ws-lain' }))

// ===== 1. cadangan penuh dengan foto
{
  const db = dataset()
  db.transactions.push(row(9999, { workspace_id: 'ws-lain', kind: 'income', amount: 1 }))
  const calls = fakeDb(db)
  const progress = []
  const res = await svc.createBackup(membership(), { photos: true }, (p) => progress.push(p), live())
  const j = await read(res)
  check('format & versi', j.format === 'duospace-backup' && j.version === 1 && j.app === 'DUOSPACE')
  check('nama ruang & anggota', j.workspace.name === 'Ruang Kami' && j.members.length === 2 && j.members[0].display_name === 'Rina')
  check('avatar ikut saat foto aktif', j.members[0].avatar === 'data:image/jpeg;base64,AVATAR' && j.includes_photos === true)
  check('transaksi >1000 baris lengkap (paginasi)', j.data.transactions.length === 1234 && j.counts.transactions === 1234)
  check('pesan 1500 baris lengkap', j.data.messages.length === 1500)
  check('tidak ada baris ruang lain', j.data.transactions.every((r) => r.workspace_id === WS))
  check('semua permintaan memfilter workspace_id', calls.every((c) => c.eq[0] === 'workspace_id' && c.eq[1] === WS))
  check('foto galeri lengkap dengan gambar', j.data.memories.length === 25 && j.data.memories.every((m) => m.image?.startsWith('data:image/jpeg;base64,IMG')))
  check('thumb galeri tidak disimpan', j.data.memories.every((m) => !('thumb' in m)))
  const memCalls = calls.filter((c) => c.table === 'memories')
  check('galeri diambil per 10 foto (3 permintaan)', memCalls.length === 3 && memCalls[0].to - memCalls[0].from === 9, JSON.stringify(memCalls.map((c) => [c.from, c.to])))
  check('kolom galeri berisi image dan tanpa thumb', memCalls[0].cols.includes('image') && !memCalls[0].cols.includes('thumb'))
  check('wishlist & bab cerita membawa gambar', j.data.wishes[0].image === 'data:image/jpeg;base64,WISH' && j.data.story_chapters[0].image === 'data:image/jpeg;base64,CH')
  check('teks khusus bertahan (baris baru, kutip, ;, emoji)', j.data.transactions.find((r) => r.note?.includes('kutip')).note === 'baris\nbaru "kutip" ; titik koma é 😀')
  check('pengaturan cerita 1 baris', j.data.story_settings.length === 1 && j.data.story_settings[0].since === '2025-03-14')
  check('kode undangan & aktivitas tidak diminta', !calls.some((c) => ['workspace_invites', 'activities'].includes(c.table)))
  check('semua jenis data ada', ['wallets', 'transactions', 'transfers', 'tasks', 'task_history', 'events', 'notes', 'goals', 'goal_logs', 'messages', 'story_settings', 'wishes', 'story_chapters', 'memories'].every((k) => Array.isArray(j.data[k])))
  check('ukuran = isi blob & nama berekstensi .zip', res.bytes === res.blob.size && /^duospace-cadangan-\d{4}-\d{2}-\d{2}\.zip$/.test(res.filename))
  {
    const files = await unzip(res)
    const names = Object.keys(files)
    check('ZIP berisi satu berkas .json bernama sama', names.length === 1 && names[0] === res.filename.replace(/\.zip$/, '.json'), names.join())
    check('tipe blob application/zip & berawalan PK', res.blob.type === 'application/zip' && files && new Uint8Array(await res.blob.slice(0, 2).arrayBuffer()).join() === '80,75')
    check('terkompresi lebih kecil dari JSON asli', res.bytes < Object.values(files)[0].length)
  }
  check('progres naik dan berakhir di "Menyusun file"', progress.every((p, i) => i === 0 || p.done >= progress[i - 1].done) && progress.at(-1).label === 'Menyusun file' && progress.at(-1).done === progress.at(-1).total - 1)
}

// ===== 2. tanpa foto
{
  const calls = fakeDb(dataset())
  const res = await svc.createBackup(membership(), { photos: false }, noop, live())
  const j = await read(res)
  check('tanpa foto: kolom image tidak pernah diminta', calls.filter((c) => ['wishes', 'story_chapters', 'memories'].includes(c.table)).every((c) => !c.cols.includes('image')))
  check('tanpa foto: baris tetap ada tanpa gambar', j.data.memories.length === 25 && j.data.memories.every((m) => !('image' in m) && m.caption.startsWith('foto')))
  check('tanpa foto: avatar tidak disertakan', !('avatar' in j.members[0]) && j.includes_photos === false)
  check('tanpa foto: ukuran jauh lebih kecil', res.bytes < 600_000)
  check('tanpa foto: galeri diambil per 500 (1 permintaan)', calls.filter((c) => c.table === 'memories').length === 1)
}

// ===== 3. duplikat akibat geser halaman
{
  fakeDb(dataset(), {
    onPage: (table, from, page, sorted) => (table === 'transactions' && from === 500 ? [sorted[0], ...page] : undefined),
  })
  const j = await read(await svc.createBackup(membership(), { photos: false }, noop, live()))
  const ids = j.data.transactions.map((r) => r.id)
  check('duplikat dibuang', new Set(ids).size === ids.length && ids.length === 1234, `${ids.length}`)
}

// ===== 4. gagal sesaat -> ulang; gagal terus -> error tanpa file
{
  const calls = fakeDb(dataset(), { failures: { messages: 1 } })
  const res = await svc.createBackup(membership(), { photos: false }, noop, live())
  check('gangguan sesaat dicoba ulang dan berhasil', (await read(res)).data.messages.length === 1500)
  check('percobaan ulang tercatat (2 kali halaman pertama)', calls.filter((c) => c.table === 'messages' && c.from === 0).length === 2)

  fakeDb(dataset(), { failures: { messages: Infinity } })
  let err = null
  try { await svc.createBackup(membership(), { photos: false }, noop, live()) } catch (e) { err = e }
  check('gagal terus: melempar BackupError berlabel "Obrolan"', err?.name === 'Error' && err?.label === 'Obrolan' && err?.detail?.message === 'boom', String(err))
}

// ===== 5. dibatalkan
{
  fakeDb(dataset())
  const ctl = new AbortController()
  let err = null
  try {
    await svc.createBackup(membership(), { photos: false }, (p) => { if (p.done === 2) ctl.abort() }, ctl.signal)
  } catch (e) { err = e }
  check('batal: AbortError, tidak ada hasil', err?.name === 'AbortError')
  const calls = fakeDb(dataset())
  const pre = new AbortController(); pre.abort()
  try { await svc.createBackup(membership(), { photos: false }, noop, pre.signal) } catch (e) { err = e }
  check('sudah dibatalkan sebelum mulai: tidak ada permintaan', err?.name === 'AbortError' && calls.length === 0)
}

// ===== 6. ruang kosong & tanpa pasangan & tanggal Jakarta
{
  fakeDb({})
  const res = await svc.createBackup(membership(false), { photos: true }, noop, live(), new Date('2026-12-13T18:30:00Z'))
  const j = await read(res)
  check('ruang kosong: JSON sah, semua daftar kosong', Object.values(j.data).every((a) => Array.isArray(a) && a.length === 0) && Object.values(j.counts).every((n) => n === 0))
  check('tanpa pasangan: hanya 1 anggota', j.members.length === 1)
  check('nama file memakai tanggal Jakarta (UTC 18:30 = 14 Des)', res.filename === 'duospace-cadangan-2026-12-14.zip', res.filename)
  check('exported_at ISO', j.exported_at === '2026-12-13T18:30:00.000Z')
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
