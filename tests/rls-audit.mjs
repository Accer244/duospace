// Audit RLS lokal: jalankan semua migrasi di PGlite dengan skema auth tiruan.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdirSync, readFileSync } from 'node:fs'

const db = new PGlite({ extensions: { pgcrypto } })
await db.exec(`
  create role anon; create role authenticated; create role supabase_auth_admin; create role service_role bypassrls;
  create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`)
for (const f of readdirSync('supabase').filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort())
  await db.exec(readFileSync(`supabase/${f}`, 'utf8'))

let pass = 0, fail = 0
const check = (label, ok) => { ok ? pass++ : (fail++, console.log('GAGAL:', label)) }
const [A, B, X] = [1, 2, 3].map((n) => `00000000-0000-0000-0000-00000000000${n}`)
for (const [i, id] of [A, B, X].entries())
  await db.query('insert into auth.users values ($1, $2)', [id, `u${i}@x.id`])

async function as(uid, sql, role = 'authenticated') {
  await db.exec(`set app.uid = '${uid}'; set role ${role};`)
  try { return await db.query(sql) } catch (e) { return { error: e.message, rows: [] } }
  finally { await db.exec(`reset role; set app.uid = '';`) }
}

const ws = (await as(A, `select create_workspace('Kita') id`)).rows[0].id
const code = (await as(A, 'select create_invite() c')).rows[0].c
await as(B, `select join_workspace('${code}')`)
check('orang ketiga tidak bisa membuat ruang', (await as(X, `select create_workspace('x')`)).error)
check('kode undangan sekali pakai', (await as(X, `select join_workspace('${code}')`)).error)

const seed = [
  `insert into tasks (workspace_id,title) values ('${ws}','t')`,
  `insert into events (workspace_id,title,starts_at,ends_at,is_private) values ('${ws}','e',now(),now(),true)`,
  `insert into notes (workspace_id,title,is_private) values ('${ws}','n',true)`,
  `insert into wishes (workspace_id,name) values ('${ws}','w')`,
  `insert into transactions (workspace_id,kind,amount,occurred_on) values ('${ws}','income',1,current_date)`,
  `insert into goals (workspace_id,title,is_private) values ('${ws}','g',true)`,
  `insert into goal_logs (goal_id,workspace_id,logged_on) select id,workspace_id,current_date from goals`,
  `insert into messages (workspace_id,body) values ('${ws}','halo')`,
]
for (const sql of seed) { const r = await as(A, sql); check(`seed: ${r.error}`, !r.error) }

const tables = (await db.query(`select tablename t, rowsecurity r from pg_tables where schemaname='public'`)).rows
for (const { t, r } of tables) {
  check(`RLS aktif ${t}`, r)
  check(`orang luar tidak membaca ${t}`, (await as(X, `select * from ${t}`)).rows.filter((x) => x.id !== X).length === 0)
  check(`anon ditolak ${t}`, (await as('', `select * from ${t}`, 'anon')).error)
  await as(X, `delete from ${t}`)
}
for (const t of ['events', 'notes', 'goals', 'goal_logs']) {
  check(`pasangan tidak melihat data pribadi ${t}`, (await as(B, `select * from ${t}`)).rows.length === 0)
  check(`pemilik melihat ${t}`, (await as(A, `select * from ${t}`)).rows.length === 1)
}
for (const t of ['tasks', 'wishes', 'transactions', 'messages'])
  check(`data bersama utuh ${t}`, (await as(B, `select * from ${t}`)).rows.length === 1)
check('pengirim tidak bisa menandai terbaca', !(await as(A, 'update messages set read_at=now() returning id')).rows.length)
check('isi pesan tidak bisa diedit', (await as(B, `update messages set body='x'`)).error)
check('pencatat transaksi tidak bisa diubah', (await as(B, `update transactions set created_by='${B}'`)).error)

// Bot: pesan ditulis server (role postgres, tanpa RLS); pengguna tidak bisa memalsukannya.
const mid = (await db.query(`select id from messages limit 1`)).rows[0].id
await db.query(`insert into messages (workspace_id, body, is_bot, reply_to) values ('${ws}', 'halo', true, '${mid}')`)
await db.exec(`set role service_role`)
const svc = await db.query(`select count(*)::int n from messages`).then((r) => r.rows[0].n >= 1, () => false)
const svcIns = await db.query(`insert into messages (workspace_id, body, is_bot) values ('${ws}', 'svc', true)`).then(() => true, () => false)
await db.exec(`reset role`)
await db.query(`delete from messages where body = 'svc'`)
check('service_role bisa membaca dan menulis pesan (fungsi bot)', svc && svcIns)
check('pesan bot terlihat kedua anggota', (await as(A, `select * from messages where is_bot`)).rows.length === 1 && (await as(B, `select * from messages where is_bot`)).rows.length === 1)
check('orang ketiga tidak melihat pesan bot', (await as(X, `select * from messages where is_bot`)).rows.length === 0)
check('pengguna tidak bisa menulis is_bot', (await as(A, `insert into messages (workspace_id, body, is_bot) values ('${ws}','x',true)`)).error)
check('pengguna tidak bisa menulis sender_id kosong', (await as(A, `insert into messages (workspace_id, sender_id, body) values ('${ws}', null, 'x')`)).error)
check('pengguna tidak bisa memalsukan balasan', (await as(A, `insert into messages (workspace_id, body, reply_to) values ('${ws}','x','${mid}')`)).error)
check('satu pesan hanya dibalas sekali', (await db.query(`insert into messages (workspace_id, body, is_bot, reply_to) values ('${ws}', 'dua', true, '${mid}')`).then(() => false, () => true)))
check('pesan bot tidak bisa diedit pengguna', !(await as(A, `update messages set body='x' where is_bot returning id`)).rows.length)
check('orang ketiga tidak bisa menghapus pesan bot', !(await as(X, `delete from messages where is_bot returning id`)).rows.length)
check('pesan manusia pasangan tidak bisa dihapus', !(await as(B, `delete from messages where not is_bot returning id`)).rows.length)
check('anggota bisa menghapus pesan bot', (await as(B, `delete from messages where is_bot returning id`)).rows.length === 1)

// --- Dompet & metode pembayaran (010) ---
const w1 = (await as(A, `insert into wallets (workspace_id,name,kind,opening_balance) values ('${ws}','BCA','bank',100000) returning id`)).rows[0]?.id
check('anggota membuat dompet', !!w1)
check('pasangan melihat dompet', (await as(B, 'select * from wallets')).rows.length === 1)
check('orang luar tidak melihat dompet', (await as(X, 'select * from wallets')).rows.length === 0)
check('orang luar tidak membuat dompet', (await as(X, `insert into wallets (workspace_id,name) values ('${ws}','x')`)).error)
check('saldo awal negatif ditolak', (await as(A, `insert into wallets (workspace_id,name,opening_balance) values ('${ws}','y',-1)`)).error)
check('dompet tidak bisa dihapus', !(await as(A, 'delete from wallets returning id')).rows.length)
check('transaksi dengan dompet+metode', !(await as(A, `insert into transactions (workspace_id,kind,amount,occurred_on,wallet_id,method) values ('${ws}','income',500000,current_date,'${w1}','Transfer')`)).error)
await as(A, `insert into transactions (workspace_id,kind,amount,occurred_on,wallet_id,method) values ('${ws}','expense',120000,current_date,'${w1}','QRIS')`)
const tot = (await as(B, 'select * from wallet_totals()')).rows[0]
check('wallet_totals benar', tot && Number(tot.income) === 500000 && Number(tot.expense) === 120000)
check('wallet_totals kosong untuk orang luar', (await as(X, 'select * from wallet_totals()')).rows.length === 0)
check('anon tidak bisa wallet_totals', (await as('', 'select * from wallet_totals()', 'anon')).error)
check('dompet palsu ditolak', (await as(A, `insert into transactions (workspace_id,kind,amount,occurred_on,wallet_id) values ('${ws}','expense',1,current_date,'00000000-0000-0000-0000-0000000000ff')`)).error)
check('metode terlalu panjang ditolak', (await as(A, `insert into transactions (workspace_id,kind,amount,occurred_on,method) values ('${ws}','expense',1,current_date,'${'m'.repeat(31)}')`)).error)
check('arsipkan dompet', !(await as(B, `update wallets set archived=true where id='${w1}' returning id`)).error)
check('kolom workspace dompet tidak bisa diubah', (await as(A, `update wallets set workspace_id=gen_random_uuid() where id='${w1}'`)).error)

// --- Dompet v2 (011): pribadi + transfer ---
const wp = (await as(A, `insert into wallets (workspace_id,name,kind,is_private) values ('${ws}','Pribadi A','bank',true) returning id`)).rows[0]?.id
const wp2 = (await as(A, `insert into wallets (workspace_id,name,kind,is_private) values ('${ws}','Pribadi A2','cash',true) returning id`)).rows[0]?.id
const ws2 = (await as(A, `insert into wallets (workspace_id,name,kind) values ('${ws}','Bersama 2','cash') returning id`)).rows[0]?.id
await as(B, `update wallets set archived=false where id='${w1}'`)
check('pembuat membuat dompet pribadi', !!wp && !!wp2)
check('pasangan tidak melihat dompet pribadi', (await as(B, `select * from wallets where is_private`)).rows.length === 0)
check('pemilik melihat dompet pribadi', (await as(A, `select * from wallets where is_private`)).rows.length === 2)
check('is_private tidak bisa diubah', (await as(A, `update wallets set is_private=false where id='${wp}'`)).error)
check('pasangan tidak bisa mengubah dompet pribadi', !(await as(B, `update wallets set name='x' where id='${wp}' returning id`)).rows.length)
check('transaksi di dompet pribadi dibuat pemilik', !(await as(A, `insert into transactions (workspace_id,kind,amount,occurred_on,wallet_id) values ('${ws}','expense',777,current_date,'${wp}')`)).error)
check('pasangan tidak melihat transaksi dompet pribadi', (await as(B, `select * from transactions where amount=777`)).rows.length === 0)
check('pemilik melihat transaksi dompet pribadi', (await as(A, `select * from transactions where amount=777`)).rows.length === 1)
check('pasangan tidak bisa memakai dompet pribadi', (await as(B, `insert into transactions (workspace_id,kind,amount,occurred_on,wallet_id) values ('${ws}','expense',1,current_date,'${wp}')`)).error)
check('tidak ada aktivitas dari dompet pribadi', (await db.query(`select count(*)::int n from activities where kind='transaction_created'`)).rows[0].n === 3)
check('wallet_totals tidak membocorkan dompet pribadi', (await as(B, 'select * from wallet_totals()')).rows.every((r) => r.wallet_id !== wp))
const tr = (await as(A, `insert into transfers (workspace_id,from_wallet_id,to_wallet_id,amount,occurred_on) values ('${ws}','${w1}','${ws2}',50000,current_date) returning id`))
check('transfer antar dompet bersama', !tr.error)
check('pasangan melihat transfer bersama', (await as(B, 'select * from transfers')).rows.length === 1)
check('transfer ke diri sendiri ditolak', (await as(A, `insert into transfers (workspace_id,from_wallet_id,to_wallet_id,amount,occurred_on) values ('${ws}','${w1}','${w1}',1,current_date)`)).error)
check('transfer campur pribadi-bersama ditolak', (await as(A, `insert into transfers (workspace_id,from_wallet_id,to_wallet_id,amount,occurred_on) values ('${ws}','${wp}','${w1}',1,current_date)`)).error)
check('transfer antar dompet pribadi sendiri', !(await as(A, `insert into transfers (workspace_id,from_wallet_id,to_wallet_id,amount,occurred_on) values ('${ws}','${wp}','${wp2}',999,current_date)`)).error)
check('pasangan tidak melihat transfer pribadi', (await as(B, 'select * from transfers where amount=999')).rows.length === 0)
check('pasangan tidak bisa transfer dari dompet pribadi', (await as(B, `insert into transfers (workspace_id,from_wallet_id,to_wallet_id,amount,occurred_on) values ('${ws}','${wp}','${wp2}',1,current_date)`)).error)
check('orang luar tidak melihat transfer', (await as(X, 'select * from transfers')).rows.length === 0)
check('jumlah transfer nol ditolak', (await as(A, `insert into transfers (workspace_id,from_wallet_id,to_wallet_id,amount,occurred_on) values ('${ws}','${w1}','${ws2}',0,current_date)`)).error)
const tt = Object.fromEntries((await as(B, 'select * from wallet_totals()')).rows.map((r) => [r.wallet_id, r]))
check('saldo transfer: keluar dari BCA', Number(tt[w1]?.transfer_out) === 50000 && Number(tt[w1]?.income) === 500000)
check('saldo transfer: masuk ke dompet tujuan', Number(tt[ws2]?.transfer_in) === 50000)
check('transfer bisa dihapus peserta', (await as(B, `delete from transfers where id='${tr.rows[0]?.id}' returning id`)).rows.length === 1)
check('transfer tidak bisa diedit', (await as(A, `update transfers set amount=1`)).error)
check('anon ditolak transfers', (await as('', 'select * from transfers', 'anon')).error)

// --- Hapus dompet (013) ---
{
  const mk = async (name, priv) => (await as(A, `insert into wallets (workspace_id,name,is_private) values ('${ws}','${name}',${priv}) returning id`)).rows[0].id
  const p = await mk('hapus-pribadi', true)
  await as(A, `insert into transactions (workspace_id,kind,amount,occurred_on,wallet_id) values ('${ws}','income',7,current_date,'${p}')`)
  check('pasangan tidak bisa hapus dompet pribadi', (await as(B, `select delete_wallet('${p}')`)).error)
  check('orang luar tidak bisa hapus', (await as(X, `select delete_wallet('${p}')`)).error)
  check('anon ditolak delete_wallet', (await as('', `select delete_wallet('${p}')`, 'anon')).error)
  check('pemilik bisa hapus', !(await as(A, `select delete_wallet('${p}')`)).error)
  check('transaksinya ikut hilang, tidak jadi tanpa dompet', (await db.query('select 1 from transactions where amount = 7')).rows.length === 0)
}

// --- Cerita + galeri (012) ---
const JPG = 'data:image/jpeg;base64,/9j/4AAQ'
check('anggota menyimpan pengaturan cerita', !(await as(A, `insert into story_settings (workspace_id,title,since) values ('${ws}','Kita','2025-03-14')`)).error)
check('pasangan mengubah pengaturan cerita', !(await as(B, `update story_settings set intro='halo' where workspace_id='${ws}' returning workspace_id`)).error)
check('orang luar tidak bisa menulis pengaturan cerita', !(await as(X, `update story_settings set intro='x' returning workspace_id`)).rows.length)
check('workspace_id cerita tidak bisa diubah', (await as(A, `update story_settings set workspace_id=gen_random_uuid()`)).error)
check('bab cerita dibuat anggota', !(await as(A, `insert into story_chapters (workspace_id,chapter_date,title,body,image) values ('${ws}','2025-03-14','Pertama','isi','${JPG}')`)).error)
check('pasangan melihat bab cerita', (await as(B, 'select * from story_chapters')).rows.length === 1)
check('orang luar tidak membuat bab cerita', (await as(X, `insert into story_chapters (workspace_id,chapter_date,title) values ('${ws}','2025-01-01','x')`)).error)
check('gambar bab non-JPEG ditolak', (await as(A, `insert into story_chapters (workspace_id,chapter_date,title,image) values ('${ws}','2025-01-01','x','http://x.id/a.png')`)).error)
check('judul bab kosong ditolak', (await as(A, `insert into story_chapters (workspace_id,chapter_date,title) values ('${ws}','2025-01-01','  ')`)).error)
check('tanggal bab tak masuk akal ditolak', (await as(A, `insert into story_chapters (workspace_id,chapter_date,title) values ('${ws}','1800-01-01','x')`)).error)
check('anon tidak bisa membaca tabel cerita', (await as('', 'select * from story_chapters', 'anon')).error)
const pub = await as('', 'select public_story() s', 'anon')
const ps = pub.rows[0]?.s
check('tamu (anon) bisa memanggil public_story', !pub.error && ps?.chapters?.length === 1 && ps?.settings?.title === 'Kita')
check('public_story hanya memuat kolom cerita', Object.keys(ps?.chapters?.[0] ?? {}).sort().join() === 'date,id,image,text,title')
check('public_story tidak membocorkan workspace_id', !('workspace_id' in (ps?.settings ?? {})))
check('bab bisa diubah pasangan', !(await as(B, `update story_chapters set title='Baru' where title='Pertama' returning id`)).error)
check('pasangan bisa menghapus bab', (await as(B, `delete from story_chapters returning id`)).rows.length === 1)
for (let i = 0; i < 60; i++) await db.query(`insert into story_chapters (workspace_id,chapter_date,title) values ('${ws}','2025-01-01','b${i}')`)
check('bab ke-61 ditolak', (await as(A, `insert into story_chapters (workspace_id,chapter_date,title) values ('${ws}','2025-01-01','lebih')`)).error)
await db.query('delete from story_chapters')

const mem = (await as(A, `insert into memories (workspace_id,taken_on,caption,thumb,image) values ('${ws}','2025-03-14','pertama','${JPG}','${JPG}') returning id`)).rows[0]?.id
check('anggota menambah foto galeri', !!mem)
check('pasangan melihat galeri', (await as(B, 'select id from memories')).rows.length === 1)
check('orang luar tidak melihat galeri', (await as(X, 'select id from memories')).rows.length === 0)
check('anon ditolak galeri', (await as('', 'select * from memories', 'anon')).error)
check('public_story tidak memuat galeri', !JSON.stringify(ps).includes('thumb'))
check('orang luar tidak menambah foto', (await as(X, `insert into memories (workspace_id,thumb,image) values ('${ws}','${JPG}','${JPG}')`)).error)
check('foto non-JPEG ditolak', (await as(A, `insert into memories (workspace_id,thumb,image) values ('${ws}','${JPG}','http://x.id/a.png')`)).error)
check('thumb terlalu besar ditolak', (await as(A, `insert into memories (workspace_id,thumb,image) values ('${ws}','${JPG}${'A'.repeat(60001)}','${JPG}')`)).error)
check('tanggal & keterangan foto bisa diubah pasangan', !(await as(B, `update memories set caption='baru', taken_on='2025-04-01' where id='${mem}' returning id`)).error)
check('gambar foto tidak bisa diganti', (await as(A, `update memories set image='${JPG}x' where id='${mem}'`)).error)
check('pencatat foto tidak bisa dipalsukan', (await as(A, `update memories set created_by='${B}' where id='${mem}'`)).error)
check('aktivitas foto dicatat (sekali per 10 menit)', (await as(A, `insert into memories (workspace_id,thumb,image) values ('${ws}','${JPG}','${JPG}')`)).rows !== undefined && (await db.query(`select count(*)::int n from activities where kind='memory_created'`)).rows[0].n === 1)
check('pasangan bisa menghapus foto', !!(await as(B, `delete from memories where id='${mem}' returning id`)).rows.length)
check('orang luar tidak bisa menghapus foto', !(await as(X, `delete from memories returning id`)).rows.length)

// ---- Favorit (foto publik di halaman depan) ----
check('anggota menyimpan pengaturan favorit', !(await as(A, `insert into favorite_settings (workspace_id,title,intro) values ('${ws}','Favorit Ray ❤️','cantik')`)).error)
check('orang luar tidak mengubah pengaturan favorit', !(await as(X, `update favorite_settings set intro='x' returning workspace_id`)).rows.length)
const fav = (await as(A, `insert into favorites (workspace_id,caption,thumb,image) values ('${ws}','senyum','${JPG}','${JPG}') returning id`)).rows[0]?.id
check('anggota menambah foto favorit', !!fav)
check('pasangan melihat favorit', (await as(B, 'select id from favorites')).rows.length === 1)
check('orang luar tidak melihat/menambah favorit', (await as(X, 'select id from favorites')).rows.length === 0 && !!(await as(X, `insert into favorites (workspace_id,thumb,image) values ('${ws}','${JPG}','${JPG}')`)).error)
check('anon ditolak tabel favorit', !!(await as('', 'select * from favorites', 'anon')).error && !!(await as('', 'select * from favorite_settings', 'anon')).error)
const pf = (await as('', 'select public_favorites() s', 'anon'))
const pfs = pf.rows?.[0]?.s
check('tamu memanggil public_favorites', !pf.error && pfs?.photos?.length === 1 && pfs?.settings?.title === 'Favorit Ray ❤️')
check('public_favorites hanya id, caption, thumb (tanpa gambar penuh)', Object.keys(pfs?.photos?.[0] ?? {}).sort().join() === 'caption,id,thumb')
check('public_favorites tanpa workspace_id/pencatat', !JSON.stringify(pfs).includes('workspace_id') && !JSON.stringify(pfs).includes('created_by'))
const pi = await as('', `select public_favorite_image('${fav}') s`, 'anon')
check('tamu mengambil gambar penuh satu foto', !pi.error && pi.rows[0]?.s === JPG)
check('id tak dikenal -> kosong', (await as('', `select public_favorite_image(gen_random_uuid()) s`, 'anon')).rows[0]?.s === null)
check('public_favorites tidak memuat galeri/cerita', !JSON.stringify(pfs).includes('pertama'))
check('gambar favorit non-JPEG ditolak', !!(await as(A, `insert into favorites (workspace_id,thumb,image) values ('${ws}','${JPG}','http://x.id/a.png')`)).error)
check('keterangan favorit >200 ditolak', !!(await as(A, `insert into favorites (workspace_id,caption,thumb,image) values ('${ws}','${'k'.repeat(201)}','${JPG}','${JPG}')`)).error)
check('hanya keterangan favorit yang bisa diubah', !(await as(B, `update favorites set caption='baru' where id='${fav}' returning id`)).error && !!(await as(A, `update favorites set image='${JPG}x' where id='${fav}'`)).error)
for (let i = 0; i < 59; i++) await db.query(`insert into favorites (workspace_id,thumb,image) values ('${ws}','${JPG}','${JPG}')`)
check('favorit ke-61 ditolak', !!(await as(A, `insert into favorites (workspace_id,thumb,image) values ('${ws}','${JPG}','${JPG}')`)).error)
check('orang luar tidak menghapus favorit', !(await as(X, `delete from favorites returning id`)).rows.length)
check('pasangan menghapus favorit', !!(await as(B, `delete from favorites where id='${fav}' returning id`)).rows.length)

// ---- Notifikasi push ----
await db.query(`insert into profiles (id, display_name) values ('${A}','Rina'), ('${B}','Dimas') on conflict (id) do update set display_name = excluded.display_name`)
const EP = (n) => `https://push.example.com/send/${'x'.repeat(30)}${n}`
const sub = (uid, n) => as(uid, `insert into push_subscriptions (workspace_id,endpoint,p256dh,auth_key) values ('${ws}','${EP(n)}','${'p'.repeat(40)}','${'a'.repeat(16)}')`)
check('anggota mendaftarkan perangkat', !(await sub(A, 'a1')).error && !(await sub(A, 'a2')).error)
check('orang luar tidak mendaftar ke ruang ini', !!(await sub(X, 'x1')).error)
check('endpoint non-https ditolak', !!(await as(A, `insert into push_subscriptions (workspace_id,endpoint,p256dh,auth_key) values ('${ws}','http://x.id/${'x'.repeat(30)}','${'p'.repeat(40)}','${'a'.repeat(16)}')`)).error)
check('pasangan tidak melihat perangkat orang lain', (await as(B, 'select id from push_subscriptions')).rows.length === 0)
check('pemakai tidak menyetel user_id milik orang lain', (await as(B, `insert into push_subscriptions (user_id,workspace_id,endpoint,p256dh,auth_key) values ('${A}','${ws}','${EP('b0')}','${'p'.repeat(40)}','${'a'.repeat(16)}')`)).error)
check('pemakai tidak membaca push_log', !!(await as(A, 'select * from push_log')).error)
check('browser tidak bisa memanggil claim_notifications', !!(await as(A, 'select * from claim_notifications()')).error && !!(await as('', 'select * from claim_notifications()', 'anon')).error)
check('batas 10 perangkat', await (async () => { for (let i = 0; i < 8; i++) await sub(A, 'f' + i); return !!(await sub(A, 'f9')).error })())
await db.query(`delete from push_subscriptions where endpoint not like '%a1' and endpoint not like '%a2'`)
const claim = async (iso) => (await db.query('select * from claim_notifications($1)', [iso])).rows
await db.exec(`delete from events; delete from tasks; delete from messages; delete from push_log`)
// B belum punya perangkat: tidak ada yang dikirim ke B dan tidak "hangus".
const T0 = '2026-12-15T03:00:00Z' // 10.00 WIB
await db.query(`insert into events (workspace_id,title,starts_at,ends_at,reminder_minutes,is_private,created_by) values
  ('${ws}','Makan malam','${T0}','${T0}',10,false,'${A}'), ('${ws}','Rahasia','${T0}','${T0}',10,true,'${A}')`)
check('agenda belum waktunya: kosong', (await claim('2026-12-15T02:49:00Z')).length === 0)
const ev = await claim('2026-12-15T02:50:30Z')
check('agenda jatuh tempo: 2 perangkat A x 2 agenda, B tanpa perangkat tidak dapat', ev.length === 4 && ev.every((r) => r.n_user === A), `ev=${ev.length}`)
check('isi notifikasi agenda benar', ev.some((r) => r.n_title === 'Agenda: Makan malam' && r.n_body === 'Mulai 10:00 (10 menit lagi)' && r.n_path === 'calendar'), JSON.stringify(ev[0]))
check('klaim kedua tidak mengirim ulang', (await claim('2026-12-15T02:51:30Z')).length === 0)
check('setelah lewat 5 menit tidak ada lagi', (await claim('2026-12-15T03:06:00Z')).length === 0)
await sub(B, 'b1')
await db.exec(`delete from push_log; update events set title = 'Makan malam' where not is_private`)
const ev2 = await claim('2026-12-15T02:55:00Z')
check('B mulai dapat agenda bersama, agenda pribadi A tidak bocor', ev2.filter((r) => r.n_user === B).length === 1 && !ev2.some((r) => r.n_user === B && r.n_title.includes('Rahasia')))
await db.exec(`delete from events; delete from push_log`)
// Tugas
await db.query(`insert into tasks (workspace_id,title,status,due_date,assignee_id) values
  ('${ws}','Bayar listrik','todo','2026-12-15','${B}'), ('${ws}','Belanja','todo','2026-12-15',null),
  ('${ws}','Selesai','done','2026-12-15','${B}'), ('${ws}','Besok','todo','2026-12-16','${A}')`)
check('tugas sebelum 08.00 WIB: kosong', (await claim('2026-12-14T23:59:00Z')).length === 0) // 06.59 WIB
const tk = await claim('2026-12-15T01:05:00Z') // 08.05 WIB
check('tugas hari ini: yang ditugaskan saja, tugas tanpa penanggung jawab ke semua, selesai dilewati', tk.filter((r) => r.n_title === 'Tugas: Bayar listrik').every((r) => r.n_user === B) && tk.filter((r) => r.n_title === 'Tugas: Belanja').map((r) => r.n_user).includes(A) && !tk.some((r) => r.n_title === 'Tugas: Selesai') && !tk.some((r) => r.n_title === 'Tugas: Besok'), `n=${tk.length}`)
const eve = await claim('2026-12-15T10:05:00Z') // 17.05 WIB
check('tenggat besok mulai 17.00 WIB, hanya untuk penanggung jawab', eve.length === 2 && eve.every((r) => r.n_user === A && r.n_body === 'Tenggat besok'), `n=${eve.length}`)
// Obrolan
await db.exec(`delete from tasks; delete from push_log`)
await db.query(`insert into messages (workspace_id,sender_id,body,created_at) values ('${ws}','${A}','sayang, sudah makan?','2026-12-15T05:00:30Z'), ('${ws}','${A}','lama','2026-12-15T04:00:00Z')`)
await db.query(`insert into messages (workspace_id,sender_id,body,is_bot,created_at) values ('${ws}',null,'jawaban bot',true,'2026-12-15T05:00:40Z')`)
const ch = await claim('2026-12-15T05:01:00Z')
check('obrolan: hanya pasangan, pesan lama & bot tidak', ch.length === 1 && ch[0].n_user === B && ch[0].n_title === 'Rina' && ch[0].n_body === 'sayang, sudah makan?' && ch[0].n_path === 'chat', JSON.stringify(ch))
check('obrolan tidak dikirim ulang', (await claim('2026-12-15T05:01:30Z')).length === 0)
await db.exec(`delete from messages; delete from push_log`)
await db.query(`insert into push_log (kind,ref,user_id,sent_at) values ('chat','lama','${A}','2020-01-01')`)
await claim('2026-12-15T05:00:00Z')
check('catatan lama (>3 hari) dibersihkan', (await db.query(`select 1 from push_log where ref='lama'`)).rows.length === 0)
await db.exec(`delete from push_subscriptions; delete from push_log`)

// ---- Akses tombol Masuk (PIN) ----
const pa = async () => (await as('', 'select public_access() s', 'anon')).rows[0]?.s
check('bawaan: mode open tanpa PIN', (await pa())?.mode === 'open' && (await pa())?.pin === false)
check('pemeriksaan PIN tanpa PIN terpasang = lolos', (await as('', `select check_access_pin('') ok`, 'anon')).rows[0]?.ok === true)
check('orang luar tidak mengatur akses', !!(await as(X, `select set_access('open')`)).error && !!(await as(X, 'select get_access()')).error)
check('tamu tidak mengatur/membaca pengaturan akses', !!(await as('', `select set_access('open')`, 'anon')).error && !!(await as('', 'select get_access()', 'anon')).error)
check('PIN bukan angka / terlalu pendek ditolak', !!(await as(A, `select set_access('pin','12ab')`)).error && !!(await as(A, `select set_access('pin','123')`)).error && !!(await as(A, `select set_access('pin','123456789')`)).error)
check('mode pin tanpa PIN ditolak', !!(await as(A, `select set_access('pin')`)).error)
check('mode tak dikenal ditolak', !!(await as(A, `select set_access('x','1234')`)).error)
check('anggota memasang PIN', !(await as(A, `select set_access('pin','2468')`)).error)
check('public_access: mode pin, ada PIN, tanpa PIN-nya', (await pa())?.mode === 'pin' && (await pa())?.pin === true && !JSON.stringify(await pa()).includes('2468'))
check('PIN tersimpan sebagai hash bcrypt, bukan teks', (await db.query('select pin_hash h from access_settings')).rows[0].h.startsWith('$2a$') && !(await db.query('select pin_hash h from access_settings')).rows[0].h.includes('2468'))
check('pasangan bisa membaca status (has_pin) tanpa PIN', (await as(B, 'select get_access() s')).rows[0]?.s?.has_pin === true && !JSON.stringify((await as(B, 'select get_access() s')).rows[0]).includes('$2'))
check('tabel pengaturan akses tertutup untuk semua pemakai', !!(await as(A, 'select * from access_settings')).error && !!(await as('', 'select * from access_settings', 'anon')).error && !!(await as(A, 'select * from access_attempts')).error)
const pin = async (v) => (await as('', `select check_access_pin('${v}') ok`, 'anon'))
check('PIN benar lolos', (await pin('2468')).rows[0]?.ok === true)
check('PIN salah ditolak', (await pin('1111')).rows[0]?.ok === false)
check('p_pin kosong/terlalu panjang ditolak', (await pin('')).rows[0]?.ok === false && (await pin('9'.repeat(40))).rows[0]?.ok === false)
await db.exec('delete from access_attempts')
await pin('0000'); await pin('0000')
check('2 salah: belum terkunci, PIN benar masih lolos', (await pin('2468')).rows[0]?.ok === true)
await db.exec('delete from access_attempts where id > 0')
await pin('0000'); await pin('0000'); await pin('0000')
const locked = await pin('2468')
check('3 salah: terkunci, bahkan PIN benar ditolak', /terkunci:\d+/.test(locked.error ?? ''), locked.error)
const secs = Number(/terkunci:(\d+)/.exec(locked.error ?? '')?.[1])
check('sisa kunci sekitar 5 jam', secs > 17900 && secs <= 18000, `secs=${secs}`)
await db.exec(`update access_attempts set at = now() - interval '4 hours 59 minutes'`)
check('4 jam 59 menit: masih terkunci', /terkunci/.test((await pin('2468')).error ?? ''))
await db.exec(`update access_attempts set at = now() - interval '5 hours 1 minute'`)
check('lewat 5 jam: kunci terbuka', (await pin('2468')).rows[0]?.ok === true)
await pin('0000'); await pin('2468')
check('PIN benar mereset hitungan salah', (await db.query('select count(*)::int n from access_attempts')).rows[0].n === 0)
check('mengganti mode tanpa PIN baru mempertahankan PIN lama', !(await as(A, `select set_access('hidden')`)).error && (await pa())?.mode === 'hidden' && (await pa())?.pin === true && (await pin('2468')).rows[0]?.ok === true)
check('PIN baru mengganti yang lama', !(await as(A, `select set_access('hidden','1357')`)).error && (await pin('2468')).rows[0]?.ok === false && (await pin('1357')).rows[0]?.ok === true)
await db.exec('delete from access_attempts')
check('mode open menghapus PIN', !(await as(A, `select set_access('open')`)).error && (await pa())?.pin === false && (await pa())?.mode === 'open')
await db.exec('delete from access_settings; delete from access_attempts')

// ---- Obrolan umum (tamu) ----
let curIp = '0.0.0.0'
const ip = (v) => { curIp = v; return db.query(`select set_config('request.headers', '${JSON.stringify({ 'x-forwarded-for': v })}', false)`) }
// Nama kini hanya dari server. Uji lama memasang nama langsung di tabel tawaran (setara "sudah dipilih"); aturan nama diuji di bagian khusus.
const seedName = (dev, n) => db.query(`insert into public_chat_offers (device_hash, name, options) values (md5('d:' || $1::text), $2::text, array[$2::text]) on conflict (device_hash) do update set name = $2::text, options = array[$2::text]`, [dev, n])
const S = async (n, b, dev, reply = null) => { await seedName(dev, n); return as('', `select public_chat_send('${b}', '${dev}', ${reply ?? 'null'}) id`, 'anon') }
const send = async (n, b, dev = `ipdev-${curIp.replace(/\./g, '-')}`) => S(n, b, dev)
const list = async (after = 0) => (await as('', `select public_chat_list(${after}) s`, 'anon')).rows[0]?.s
await ip('10.0.0.1')
check('obrolan: pesan sah terkirim', !(await send('Kunang', 'Halo semua')).error)
check('obrolan: daftar memuat pesan dan nama', (await list()).messages.length === 1 && (await list()).messages[0].name === 'Kunang' && (await list()).messages[0].mine === false)
check('obrolan: IP/hash tidak ikut ke tamu', !JSON.stringify(await list()).includes('ip_hash') && !/[0-9a-f]{32}/.test(JSON.stringify(await list())))
const fast = await send('Kunang', 'Cepat sekali')
check('obrolan: 1 pesan per 5 detik per pengunjung', /terlalu-cepat:\d+/.test(fast.error ?? ''), fast.error)
await db.exec(`update public_chat set created_at = now() - interval '10 seconds'`)
check('obrolan: pesan sama berturut-turut ditolak', /pesan-sama/.test((await send('Kunang', 'halo semua')).error ?? ''))
await ip('10.0.0.2')
check('obrolan: pengunjung lain tidak terkena batas orang pertama', !(await send('Bintang', 'Salam kenal')).error)
check('obrolan: tanpa kode perangkat tidak ada pesan bertanda mine', (await list()).messages.filter((m) => m.mine).length === 0)
for (const [n, b, re, label] of [
  ['Budi', '', /pesan-tidak-valid/, 'pesan kosong'],
  ['Budi', 'x'.repeat(301), /pesan-tidak-valid/, 'pesan 301 huruf'],
  ['Budi', 'cek https://situs.xyz', /tautan-dilarang/, 'tautan http'],
  ['Budi', 'kunjungi www.situs', /tautan-dilarang/, 'tautan www'],
  ['Budi', 'beli di toko.com sekarang', /tautan-dilarang/, 'nama situs .com'],
  ['Budi', 'wa.me/628123', /tautan-dilarang/, 'tautan wa.me'],
]) {
  await ip('10.9.9.' + Math.floor(Math.random() * 200))
  check(`obrolan: ${label} ditolak`, re.test((await send(n, b)).error ?? ''), (await send(n, b)).error)
}
await ip('10.0.0.3')
check('obrolan: tanda kutip dan karakter aneh aman (tanpa injeksi)', !(await send("O''Brien", "it''s; drop table x;--")).error && (await list()).messages.at(-1).body.includes('drop table'))
await db.exec(`insert into public_chat_blocked (word) values ('terlarangx')`)
await ip('10.0.0.4')
check('obrolan: kata terlarang ditolak', /kata-terlarang/.test((await send('Budi', 'ini TerlarangX ya')).error ?? ''))
// batas per pengunjung: 30 per 10 menit
await ip('10.0.1.1')
for (let k = 0; k < 30; k++) await db.exec(`insert into public_chat (name, body, ip_hash, device_hash) values ('Spam', 'p${k}', md5('duospace:10.0.1.1'), md5('d:ipdev-10-0-1-1'))`)
await db.exec(`update public_chat set created_at = now() - interval '30 seconds' where name = 'Spam'`)
check('obrolan: 30 pesan per 10 menit per pengunjung', /terlalu-cepat:120/.test((await send('Spam', 'ke tiga puluh satu')).error ?? ''))
// batas global
await db.exec(`insert into public_chat (name, body, ip_hash) select 'Ramai', 'r' || g, 'x' || g from generate_series(1, 40) g`)
await ip('10.0.2.2')
check('obrolan: 40 pesan per menit untuk seluruh obrolan', /ramai/.test((await send('Budi', 'terlalu ramai')).error ?? ''))
await db.exec(`delete from public_chat where id > 0`)
// laporan
await ip('10.0.3.1'); const rid = (await send('Nakal', 'pesan buruk')).rows[0].id
const rep = async (v) => { await ip(v); return as('', `select public_chat_report(${rid})`, 'anon') }
await rep('10.1.1.1'); await rep('10.1.1.1')
check('obrolan: laporan ganda dari pengunjung sama dihitung sekali', (await db.query('select reports r from public_chat')).rows[0].r === 1)
await rep('10.1.1.2'); await rep('10.1.1.3')
check('obrolan: 3 laporan berbeda menyembunyikan pesan', (await list()).messages.length === 0)
check('obrolan: lapor pesan yang tidak ada tidak galat', !(await as('', 'select public_chat_report(999999)', 'anon')).error)
// pembersihan 24 jam
await db.exec(`insert into public_chat (name, body, ip_hash, created_at) values ('Lama', 'kemarin', 'z', now() - interval '25 hours')`)
check('obrolan: pesan lebih dari 24 jam tidak tampil', (await list()).messages.every((m) => m.body !== 'kemarin'))
await ip('10.0.4.1'); await send('Baru', 'memicu bersih')
check('obrolan: pesan lama dihapus saat ada pesan baru (DELETE ber-WHERE)', (await db.query(`select count(*) c from public_chat where body = 'kemarin'`)).rows[0].c == 0)
// tabel tertutup dan fungsi anggota
check('obrolan: tabel tertutup untuk tamu dan anggota', !!(await as('', 'select * from public_chat', 'anon')).error && !!(await as(A, 'select * from public_chat')).error && !!(await as('', 'insert into public_chat (name,body,ip_hash) values (\'ab\',\'x\',\'y\')', 'anon')).error && !!(await as(A, 'select * from public_chat_blocked')).error)
check('obrolan: tamu dan orang luar tidak memakai fungsi kelola', !!(await as('', 'select chat_manage_get()', 'anon')).error && !!(await as(X, 'select chat_manage_get()')).error && !!(await as(X, 'select chat_manage_delete(1)')).error && !!(await as(X, 'select chat_manage_set_enabled(false)')).error && !!(await as(X, 'select chat_manage_clear()')).error)
check('obrolan: anggota melihat status', (await as(A, 'select chat_manage_get() s')).rows[0]?.s?.enabled === true)
const delId = (await db.query('select id from public_chat limit 1')).rows[0].id
check('obrolan: anggota menghapus satu pesan', !(await as(B, `select chat_manage_delete(${delId})`)).error && (await db.query(`select count(*) c from public_chat where id = ${delId}`)).rows[0].c == 0)
check('obrolan: anggota mematikan obrolan, tamu tak bisa kirim dan daftar kosong', !(await as(A, 'select chat_manage_set_enabled(false)')).error && /obrolan-mati/.test((await send('Budi', 'masih bisa?')).error ?? '') && (await list()).enabled === false && (await list()).messages.length === 0)
const on = await as(A, 'select chat_manage_set_enabled(true)'); await ip('10.0.5.5'); const afterOn = await send('Budi', 'sudah nyala'); check('obrolan: anggota menyalakan lagi: ' + on.error + ' / ' + afterOn.error, !on.error && !afterOn.error)
check('obrolan: anggota menghapus semua', !(await as(A, 'select chat_manage_clear()')).error && (await db.query('select count(*) c from public_chat')).rows[0].c == 0)
await db.exec(`select set_config('request.headers', '', false)`)
const tip1 = await send('Tanpa Ip Satu', 'tanpa ip', 'perangkat-tanpa-ip-1'), tip2 = await send('Dewi Tanpa', 'tanpa ip lagi', 'perangkat-tanpa-ip-2'); check('obrolan: tanpa header IP tetap jalan (batas global saja): ' + tip1.error + ' / ' + tip2.error, !tip1.error && !tip2.error)

// ---- Obrolan per perangkat, kunci nama 24 jam, kata terlarang dari website ----
await db.exec(`delete from public_chat where id > 0; delete from public_chat_devices where set_at is not null;`)
const D1 = 'perangkat-satu-aaaa1111', D2 = 'perangkat-dua-bbbb2222'
const sendD = (n, b, d) => S(n, b, d)
const listD = async (d, after = 0) => (await as('', `select public_chat_list(${after}, '${d}') s`, 'anon')).rows[0]?.s
const age = (secs) => db.exec(`update public_chat set created_at = created_at - interval '${secs} seconds'; update public_chat_devices set set_at = set_at - interval '${secs} seconds'`)
await ip('192.168.0.1')
check('perangkat: dua perangkat satu IP bisa kirim bersamaan (batas per perangkat)', !(await sendD('Kunang', 'dari satu', D1)).error && !(await sendD('Bintang', 'dari dua', D2)).error)
const l1 = await listD(D1), l2 = await listD(D2)
check('perangkat: pesan sendiri mine=true, pesan perangkat lain mine=false (walau IP sama)', l1.messages.find((m) => m.body === 'dari satu').mine === true && l1.messages.find((m) => m.body === 'dari dua').mine === false && l2.messages.find((m) => m.body === 'dari dua').mine === true && l2.messages.find((m) => m.body === 'dari satu').mine === false)
check('perangkat: tanpa kode perangkat tidak ada pesan mine', (await list()).messages.every((m) => m.mine === false))
check('perangkat: hash perangkat tidak bocor ke tamu', !JSON.stringify(l1).includes('device') && !/[0-9a-f]{32}/.test(JSON.stringify(l1)))
check('perangkat: me memuat nama dan sisa kunci sekitar 24 jam', l1.me?.name === 'Kunang' && l1.me.locked_seconds > 86300 && l1.me.locked_seconds <= 86400, JSON.stringify(l1.me))
check('perangkat: perangkat lain punya nama dan kunci sendiri', l2.me?.name === 'Bintang')
await age(10)
const rollRes = (d) => as('', `select public_chat_name_roll('${d}') r`, 'anon')
const pickRes = (d, n) => as('', `select public_chat_name_pick('${d}', '${n}') r`, 'anon')
check('nama: mengacak saat terkunci ditolak (nama-terkunci)', /nama-terkunci:\d+/.test((await rollRes(D1)).error ?? ''), (await rollRes(D1)).error)
check('nama: memilih saat terkunci ditolak (nama-terkunci)', /nama-terkunci:\d+/.test((await pickRes(D1, 'Senja Teduh')).error ?? ''))
await sendD('Nama Baru', 'dicoba ganti lewat tabel', D1)
check('nama: pesan memakai nama terkunci (server mengabaikan nama lain)', (await db.query(`select name from public_chat where body = 'dicoba ganti lewat tabel'`)).rows[0]?.name === 'Kunang')
await age(6)
check('nama: nama yang sama tetap boleh', !(await sendD('Kunang', 'masih nama sama', D1)).error)
const r1 = await sendD('Bintang', 'perangkat dua lagi', D2); await age(6)
check('nama: kunci terpisah per perangkat (perangkat dua juga terkunci): ' + r1.error, !r1.error && /nama-terkunci/.test((await rollRes(D2)).error ?? ''))
await age(86400)
check('nama: setelah 24 jam kunci lepas (locked_seconds 0, nama tetap)', (await listD(D1)).me?.locked_seconds === 0 && (await listD(D1)).me?.name === 'Kunang', JSON.stringify((await listD(D1)).me))
await ip('192.168.0.9')
const rolled = (await rollRes(D1)).rows[0]?.r
const okName = (o) => /^[A-Z][a-z]+ [A-Z][a-z]+$/.test(o) && o.length <= 24
check('nama: setelah 24 jam server menawarkan 3 nama acak berbeda', rolled?.options?.length === 3 && new Set(rolled.options).size === 3 && rolled.options.every(okName), JSON.stringify(rolled))
check('nama: mengacak tidak mengganti nama sebelum dipilih', (await listD(D1)).me?.name === 'Kunang')
const rolled2 = (await rollRes(D1)).rows[0]?.r
const stale = rolled.options.find((o) => !rolled2.options.includes(o))
check('nama: nama dari tawaran lama (sebelum diacak ulang) ditolak', !stale || /nama-tidak-valid/.test((await pickRes(D1, stale)).error ?? ''))
check('nama: nama yang diketik sendiri ditolak (nama-tidak-valid)', /nama-tidak-valid/.test((await pickRes(D1, 'Budi Ketik')).error ?? '') && /nama-tidak-valid/.test((await pickRes(D1, '')).error ?? ''))
const choice = rolled2.options[1]
check('nama: memilih salah satu tawaran berhasil', !(await pickRes(D1, choice)).error && (await listD(D1)).me?.name === choice && (await listD(D1)).me.locked_seconds === 0)
const sent = await as('', `select public_chat_send('sudah ganti nama', '${D1}') id`, 'anon')
check('nama: pesan pertama sesudah ganti memakai nama pilihan dan mengunci 24 jam lagi', !sent.error && (await db.query(`select name from public_chat where body = 'sudah ganti nama'`)).rows[0]?.name === choice && (await listD(D1)).me.locked_seconds > 86300, sent.error)
await ip('192.168.0.50')
check('perangkat: kode perangkat pendek/tak sah ditolak (perangkat-tidak-sah)', /perangkat-tidak-sah/.test((await as('', `select public_chat_send('tanpa kode sah', 'x')`, 'anon')).error ?? '') && /perangkat-tidak-sah/.test((await as('', `select public_chat_send('tanpa kode')`, 'anon')).error ?? '') && /perangkat-tidak-sah/.test((await as('', `select public_chat_name_roll('x')`, 'anon')).error ?? ''))
check('perangkat: batas 1 pesan per 5 detik per perangkat', /terlalu-cepat/.test((await sendD('Nama Baru', 'terlalu cepat sekali', D1)).error ?? ''))
// batas per IP 90 per 10 menit
await ip('172.16.0.1')
await db.exec(`insert into public_chat (name, body, ip_hash, device_hash, created_at) select 'Wifi', 'w' || g, md5('duospace:172.16.0.1'), md5('x' || g), now() - interval '5 minutes' from generate_series(1, 90) g`)
check('perangkat: batas 90 pesan per 10 menit per IP (Wi-Fi bersama)', /terlalu-cepat:120/.test((await sendD('Baru', 'ke sembilan puluh satu', 'perangkat-tiga-cccc3333')).error ?? ''))
await db.exec(`delete from public_chat where id > 0`)
// ---- Nama samaran dibuat server ----
await db.exec(`delete from public_chat where id > 0; delete from public_chat_devices where set_at is not null; delete from public_chat_offers where updated_at is not null;`)
await ip('10.55.0.1')
const N1 = 'perangkat-nama-satu-1111', N2 = 'perangkat-nama-dua-22222'
check('nama server: fungsi kirim tidak punya parameter nama (tidak bisa diketik)', (await db.query(`select count(*)::int n from pg_proc where proname = 'public_chat_send' and 'p_name' = any(proargnames)`)).rows[0].n === 0 && (await db.query(`select count(*)::int n from pg_proc where proname = 'public_chat_send'`)).rows[0].n === 1)
check('nama server: perangkat baru belum punya nama (me kosong)', (await listD(N1)).me === null)
const noName = await as('', `select public_chat_send('halo tanpa nama', '${N1}') id`, 'anon')
check('nama server: kirim sebelum ada nama ditolak (nama-belum-ada)', /nama-belum-ada/.test(noName.error ?? ''), noName.error)
const first = (await rollRes(N1)).rows[0]?.r
check('nama server: acak pertama langsung memberi nama (= pilihan pertama) dan 3 tawaran', first?.name === first?.options?.[0] && first.options.length === 3 && first.options.every(okName), JSON.stringify(first))
check('nama server: me memuat nama pemberian server dengan locked_seconds 0', (await listD(N1)).me?.name === first.name && (await listD(N1)).me.locked_seconds === 0)
const again = (await rollRes(N1)).rows[0]?.r
check('nama server: acak ulang memberi tawaran baru tanpa mengganti nama sampai dipilih', again.name === first.name && again.options.length === 3)
check('nama server: memilih tawaran mengganti nama', !(await pickRes(N1, again.options[2])).error && (await listD(N1)).me?.name === again.options[2])
check('nama server: pesan pertama memakai nama pilihan lalu terkunci', !(await as('', `select public_chat_send('pesan pertama saya', '${N1}') id`, 'anon')).error && (await db.query(`select name from public_chat where body = 'pesan pertama saya'`)).rows[0].name === again.options[2] && (await listD(N1)).me.locked_seconds > 86300)
check('nama server: tamu tidak bisa membaca/menulis tabel tawaran', !!(await as('', 'select * from public_chat_offers', 'anon')).error && !!(await as(A, 'select * from public_chat_offers')).error && !!(await as('', 'select chat_random_name()', 'anon')).error)
// batas mengacak: 20 per 10 menit per perangkat
let limited = null
for (let k = 0; k < 22 && !limited; k++) { const r = await rollRes(N2); if (r.error) limited = r.error }
check('nama server: mengacak dibatasi 20 kali per 10 menit (terlalu-cepat)', /terlalu-cepat:\d+/.test(limited ?? ''), limited)
await db.exec(`update public_chat_offers set rolls_at = now() - interval '11 minutes'`)
check('nama server: batas mengacak pulih setelah 10 menit', !(await rollRes(N2)).error)
// nama unik: nama yang sedang dikunci perangkat lain tidak bisa dipilih
const lockedName = (await listD(N1)).me.name
await db.exec(`insert into public_chat_offers (device_hash, name, options) values (md5('d:perangkat-nama-tiga-333'), 'Awan Biru', array['Awan Biru', '${lockedName}'])`)
check('nama server: nama yang sedang dikunci perangkat lain ditolak (nama-dipakai)', /nama-dipakai/.test((await pickRes('perangkat-nama-tiga-333', lockedName)).error ?? ''))
let leak = false
for (let k = 0; k < 15; k++) { const r = (await rollRes('perangkat-nama-tiga-333')).rows[0]?.r; if (r?.options.includes(lockedName)) leak = true }
check('nama server: tawaran tidak pernah memuat nama yang sedang dikunci perangkat lain', !leak)
const pool = new Set((await db.query(`select chat_random_name() n from generate_series(1, 400)`)).rows.map((r) => r.n))
check('nama server: semua nama acak 2-24 huruf, dua kata, tidak berisi angka/tautan', [...pool].every((n) => okName(n) && !/[0-9]/.test(n)) && pool.size > 150, String(pool.size))
await db.exec(`delete from public_chat where id > 0; delete from public_chat_devices where set_at is not null; delete from public_chat_offers where updated_at is not null;`)
// kata terlarang dari website
const W = (sql, uid = A) => as(uid, sql)
check('kata: tamu dan orang luar tidak mengelola kata terlarang', !!(await as('', `select chat_manage_words()`, 'anon')).error && !!(await W(`select chat_manage_words()`, X)).error && !!(await W(`select chat_manage_word_add('abc')`, X)).error && !!(await W(`select chat_manage_word_remove('abc')`, X)).error)
check('kata: anggota menambah (huruf kecil otomatis, spasi dipangkas)', !(await W(`select chat_manage_word_add('  KataKasar  ')`)).error)
check('kata: daftar memuat kata', (await W(`select chat_manage_words() w`)).rows[0]?.w.includes('katakasar'))
check('kata: menambah dua kali tidak galat (tanpa duplikat)', !(await W(`select chat_manage_word_add('katakasar')`)).error && (await db.query(`select count(*) c from public_chat_blocked where word = 'katakasar'`)).rows[0].c == 1)
check('kata: terlalu pendek ditolak', !!(await W(`select chat_manage_word_add('a')`)).error && !!(await W(`select chat_manage_word_add('   ')`)).error)
await ip('10.7.7.7')
check('kata: kata yang ditambahkan dari website langsung dipakai', /kata-terlarang/.test((await sendD('Budi', 'ini ada KATAKASAR didalamnya', 'perangkat-empat-dddd4444')).error ?? ''))
check('kata: pasangan (anggota lain) bisa menghapus', !(await W(`select chat_manage_word_remove('KataKasar')`, B)).error && (await db.query(`select count(*) c from public_chat_blocked where word = 'katakasar'`)).rows[0].c == 0)
await ip('10.7.7.8')
check('kata: setelah dihapus pesan lolos lagi', !(await sendD('Budi', 'ini katakasar lagi', 'perangkat-empat-dddd4444')).error)

// ---- Balasan dan pengingat terjadwal ----
{
await db.exec(`delete from public_chat where id > 0; delete from public_chat_devices where set_at is not null; delete from public_chat_reminders where id is not null;`)
let ipn = 100
const fresh = async () => { await ip(`10.20.0.${++ipn}`); return `perangkat-balas-${ipn}-zzzz` }
const orig = async (name, body) => (await db.query(`insert into public_chat (name, body, ip_hash, device_hash) values ($1, $2, md5('o'), md5('p')) returning id`, [name, body])).rows[0].id
const o1 = await orig('Asal', 'Pesan yang akan dibalas')
const d1 = await fresh()
const rr = await S('Pembalas2', 'Aku membalas', d1, o1)
check('balas: kirim balasan ke pesan yang ada', !rr.error && rr.rows[0]?.id > 0, rr.error)
const lr = await listD(d1)
const re = lr.messages.find((m) => m.body === 'Aku membalas')
check('balas: daftar memuat kutipan (id, nama, isi)', re?.reply?.id === o1 && re.reply.name === 'Asal' && re.reply.body === 'Pesan yang akan dibalas', JSON.stringify(re))
check('balas: pesan biasa tanpa balasan -> reply null', lr.messages.find((m) => m.body === 'Pesan yang akan dibalas').reply === null)
const long = await orig('Panjang', 'x'.repeat(250))
await S('Pembalas3', 'balas panjang', await fresh(), long)
check('balas: kutipan dipotong 80 karakter', (await listD(d1)).messages.find((m) => m.body === 'balas panjang').reply.body.length === 80)
const miss = await S('Budi', 'balas hantu', await fresh(), 999999)
check('balas: ke pesan yang tidak ada ditolak (balasan-hilang)', /balasan-hilang/.test(miss.error ?? ''), miss.error)
const hid = await orig('Dilaporkan', 'pesan tersembunyi'); await db.exec(`update public_chat set reports = 3 where id = ${hid}`)
check('balas: ke pesan yang tersembunyi (3 laporan) ditolak', /balasan-hilang/.test((await S('Budi', 'balas tersembunyi', await fresh(), hid)).error ?? ''))
const old = await orig('Lama', 'terlalu lama'); await db.exec(`update public_chat set created_at = now() - interval '25 hours' where id = ${old}`)
check('balas: ke pesan > 24 jam ditolak', /balasan-hilang/.test((await S('Budi', 'balas lama', await fresh(), old)).error ?? ''))
await db.exec(`update public_chat set reports = 3 where id = ${o1}`)
check('balas: kutipan pesan yang kemudian tersembunyi tidak bocor (nama/isi kosong)', (await listD(d1)).messages.find((m) => m.body === 'Aku membalas').reply.name === null && (await listD(d1)).messages.find((m) => m.body === 'Aku membalas').reply.body === null)
await db.exec(`update public_chat set reports = 0 where id = ${o1}; delete from public_chat where id = ${o1}`)
check('balas: setelah pesan asli dihapus, balasan tetap ada dan kutipannya kosong', (await listD(d1)).messages.find((m) => m.body === 'Aku membalas')?.reply?.name === null)
check('balas: kolom reply_to tidak bocor di luar objek reply', !('reply_to' in ((await listD(d1)).messages[0] ?? {})))

const Rm = (sql, uid = A) => as(uid, sql)
check('pengingat: tamu dan orang luar tidak bisa mengelola', !!(await as('', `select chat_manage_reminders()`, 'anon')).error && !!(await Rm(`select chat_manage_reminders()`, X)).error
  && !!(await Rm(`select chat_manage_reminder_save(null::uuid, 'x', 1, 0, true)`, X)).error && !!(await as('', `select chat_manage_reminder_save(null::uuid, 'x', 1, 0, true)`, 'anon')).error
  && !!(await Rm(`select chat_manage_reminder_delete(gen_random_uuid())`, X)).error && !!(await as('', `select chat_reminder_slots()`, 'anon')).error)
check('pengingat: daftar awal kosong', (await Rm(`select chat_manage_reminders() r`)).rows[0]?.r.length === 0)
const bodyBad = ["''", `'${'a'.repeat(201)}'`, `E'ab\\x01c'`]
for (const b of bodyBad) check(`pengingat: isi tidak sah ditolak (${b.slice(0, 12)})`, !!(await Rm(`select chat_manage_reminder_save(null::uuid, ${b}, 1, 0, true)`)).error)
check('pengingat: pengulangan tak dikenal / jam mulai di luar 0-23 ditolak', !!(await Rm(`select chat_manage_reminder_save(null::uuid, 'x', 5, 0, true)`)).error && !!(await Rm(`select chat_manage_reminder_save(null::uuid, 'x', 1, 24, true)`)).error && !!(await Rm(`select chat_manage_reminder_save(null::uuid, 'x', 1, -1, true)`)).error)
const sv = await Rm(`select chat_manage_reminder_save(null::uuid, '  Jangan lupa   minum air  ', 1, 0, true) id`)
check('pengingat: anggota menambah (spasi dirapikan)', !sv.error && (await Rm(`select chat_manage_reminders() r`)).rows[0].r[0].body === 'Jangan lupa minum air')
const rid = sv.rows[0].id
// Hasilkan data uji deterministik: dibuat 30 jam lalu agar jadwal 24 jam penuh.
await db.exec(`update public_chat_reminders set created_at = now() - interval '30 hours'`)
const slots = async () => (await as('', `select public_chat_list(0) s`, 'anon')).rows[0].s.reminders
check('pengingat: tiap jam = 24 kemunculan dalam 24 jam, urut lama -> baru', (await slots()).length === 24 && (await slots()).every((x, i, a) => i === 0 || a[i - 1].at < x.at))
check('pengingat: kemunculan memuat kunci unik, teks, dan waktu', new Set((await slots()).map((x) => x.key)).size === 24 && (await slots())[0].text === 'Jangan lupa minum air' && !Number.isNaN(Date.parse((await slots())[0].at)))
check('pengingat: semua pada jam bulat dan <= sekarang', (await slots()).every((x) => new Date(x.at).getUTCMinutes() === 0 && Date.parse(x.at) <= Date.now() + 1000))
const wib = (x) => (new Date(x.at).getUTCHours() + 7) % 24
await Rm(`select chat_manage_reminder_save('${rid}', 'Jangan lupa minum air', 2, 0, true)`)
check('pengingat: tiap 2 jam mulai 00.00 WIB = 12 kemunculan di jam genap WIB', (await slots()).length === 12 && (await slots()).every((x) => wib(x) % 2 === 0))
await Rm(`select chat_manage_reminder_save('${rid}', 'Jangan lupa minum air', 3, 7, true)`)
check('pengingat: tiap 3 jam mulai 07.00 WIB = jam 07,10,13,16,19,22,01,04 WIB (8 kali)', (await slots()).length === 8 && (await slots()).every((x) => [7, 10, 13, 16, 19, 22, 1, 4].includes(wib(x))))
await Rm(`select chat_manage_reminder_save('${rid}', 'Cek harian', 24, 20, true)`)
check('pengingat: sekali sehari pukul 20.00 WIB = tepat 1 kemunculan', (await slots()).length === 1 && wib((await slots())[0]) === 20)
await Rm(`select chat_manage_reminder_save('${rid}', 'Cek harian', 1, 0, false)`)
check('pengingat: dimatikan = tidak muncul', (await slots()).length === 0)
await Rm(`select chat_manage_reminder_save('${rid}', 'Cek harian', 1, 0, true)`)
await db.exec(`update public_chat_reminders set created_at = now()`)
check('pengingat: baru dibuat tidak memunculkan 24 jam ke belakang (hanya jam ini)', (await slots()).length === 1)
await db.exec(`update public_chat_reminders set created_at = now() - interval '30 hours'`)
const inc = (await as('', `select public_chat_list(5) s`, 'anon')).rows[0].s
check('pengingat: polling tambahan (p_after > 0) tidak membawa pengingat', inc.reminders === null)
const two = (await Rm(`select chat_manage_reminder_save(null::uuid, 'Kedua', 12, 8, true) id`)).rows[0].id
check('pengingat: pasangan (anggota lain) bisa mengubah dan menghapus', !(await Rm(`select chat_manage_reminder_save('${two}', 'Kedua diubah', 12, 8, true)`, B)).error && (await Rm(`select chat_manage_reminders() r`, B)).rows[0].r.some((r) => r.body === 'Kedua diubah') && !(await Rm(`select chat_manage_reminder_delete('${two}')`, B)).error)
check('pengingat: mengubah id yang tak ada ditolak', !!(await Rm(`select chat_manage_reminder_save(gen_random_uuid(), 'x', 1, 0, true)`)).error)
for (let i = 0; i < 9; i++) await Rm(`select chat_manage_reminder_save(null::uuid, 'p${i}', 1, 0, true)`)
check('pengingat: maksimal 10', (await db.query('select count(*)::int n from public_chat_reminders')).rows[0].n === 10 && !!(await Rm(`select chat_manage_reminder_save(null::uuid, 'kesebelas', 1, 0, true)`)).error)
check('pengingat: tabel tertutup untuk semua pemakai', !!(await as('', 'select * from public_chat_reminders', 'anon')).error && !!(await Rm('select * from public_chat_reminders')).error)
await Rm(`select chat_manage_set_enabled(false)`)
check('pengingat: obrolan dimatikan -> pengingat tidak ikut dikirim', (await as('', `select public_chat_list(0) s`, 'anon')).rows[0].s.reminders === null)
await Rm(`select chat_manage_set_enabled(true)`)
check('pengingat: anggota menghapus', !(await Rm(`select chat_manage_reminder_delete('${rid}')`)).error && !(await Rm(`select chat_manage_reminders() r`)).rows[0].r.some((r) => r.id === rid))
check('pengingat: pengingat terhapus hilang dari daftar tamu', !(await slots()).some((x) => x.key.startsWith(rid)))
await db.exec(`delete from public_chat_reminders where id is not null; delete from public_chat where id > 0`)
}

// ---- Nama unik + celah pembatas (023) ----
const hdr = (o) => db.query(`select set_config('request.headers', '${JSON.stringify(o)}', false)`)
const vis = async () => (await db.query('select chat_visitor() v')).rows[0].v
const h5 = (x) => db.query(`select md5('duospace:' || $1::text) h`, [x]).then((r) => r.rows[0].h)
await hdr({ 'x-forwarded-for': 'palsu-1, 1.2.3.4' }); const v1 = await vis()
await hdr({ 'x-forwarded-for': 'palsu-lain, 1.2.3.4' }); const v2 = await vis()
check('IP: entri palsu di depan X-Forwarded-For tidak mengubah identitas (dipakai entri terakhir)', v1 === v2 && v1 === (await h5('1.2.3.4')))
await hdr({ 'cf-connecting-ip': '9.9.9.9', 'x-forwarded-for': 'palsu, 1.2.3.4' })
check('IP: cf-connecting-ip diutamakan', (await vis()) === (await h5('9.9.9.9')))
await hdr({}); check('IP: tanpa header hasilnya ?', (await vis()) === '?')
await hdr({ 'x-forwarded-for': '7.7.7.7' }); check('IP: satu entri XFF tetap dipakai', (await vis()) === (await h5('7.7.7.7')))

await db.exec(`delete from public_chat where id > 0; delete from public_chat_devices where set_at is not null; delete from public_chat_offers where updated_at is not null;`)
await hdr({ 'x-forwarded-for': '10.77.0.1' })
const U1 = 'perangkat-unik-satu-1111', U2 = 'perangkat-unik-dua-22222', U3 = 'perangkat-unik-tiga-3333'
const U = async (d, n) => { await seedName(d, n); return as('', `select public_chat_send('pesan ${d.slice(-5)}', '${d}') id`, 'anon') }
check('unik: perangkat pertama memakai nama dan terkunci', !(await U(U1, 'Senja Teduh')).error)
await age(6)
const dup = await U(U2, 'Senja Teduh')
check('unik: perangkat kedua dengan nama sama (huruf kecil/besar diabaikan) ditolak (nama-dipakai)', /nama-dipakai/.test(dup.error ?? '') && /nama-dipakai/.test((await U(U2, 'SENJA teduh')).error ?? ''), dup.error)
await rollRes(U2)
check('unik: memilih nama yang dikunci perangkat lain ditolak', /nama-dipakai/.test((await db.query(`update public_chat_offers set options = array['Senja Teduh'] where device_hash = md5('d:' || '${U2}') returning 1`).then(() => pickRes(U2, 'Senja Teduh'))).error ?? ''))
let bocor = false
for (let i = 0; i < 40; i++) { const o = (await rollRes(U3 + i % 1)).rows[0]?.r; if (o?.options?.includes('Senja Teduh')) bocor = true; await db.exec(`update public_chat_offers set rolls = 0 where updated_at is not null`) }
check('unik: server tidak pernah menawarkan nama yang sedang dikunci perangkat lain', !bocor)
check('unik: indeks unik menolak dua perangkat dengan nama kembar di tabel kunci', !!(await as('', `select 1`, 'anon')) && /duplicate|unique/i.test((await db.query(`insert into public_chat_devices (device_hash, name) values (md5('z1'), 'Kembar Nama'), (md5('z2'), 'kembar nama')`).then(() => '', (e) => String(e.message))) || ''))
await db.exec(`delete from public_chat_devices where name ilike 'kembar nama'`)
// Kunci habis tetapi pesan masih tampil: nama tetap dianggap terpakai.
await db.exec(`delete from public_chat_devices where set_at is not null`)
await seedName(U2, 'Senja Teduh')
check('unik: kunci sudah lepas tetapi pesannya masih tampil -> nama tetap dianggap terpakai', /nama-dipakai/.test((await as('', `select public_chat_send('coba lagi', '${U2}') id`, 'anon')).error ?? ''))
await db.exec(`delete from public_chat where id > 0`)
check('unik: pesan lama sudah hilang -> nama bebas dipakai', !(await as('', `select public_chat_send('boleh sekarang', '${U2}') id`, 'anon')).error)
await db.exec(`delete from public_chat where id > 0; delete from public_chat_devices where set_at is not null; delete from public_chat_offers where updated_at is not null;`)

// Perangkat baru dibatasi per IP (mengosongkan data browser / mengarang kode perangkat).
let okBaru = 0, blok = null
for (let i = 1; i <= 9; i++) {
  await hdr({ 'x-forwarded-for': `palsu-${i}, 203.0.113.7` })
  const r = await rollRes(`perangkat-baru-ke-${i}-aaaa`)
  if (r.error) blok = r.error; else okBaru++
}
check('perangkat baru: maks. 8 per jam per IP walau X-Forwarded-For depan dipalsukan (ke-9 ditolak)', okBaru === 8 && /perangkat-baru-dibatasi:\d+/.test(blok ?? ''), `${okBaru} ${blok}`)
await hdr({ 'x-forwarded-for': '203.0.113.7' })
check('perangkat baru: perangkat yang sudah ada tetap bisa mengacak', !(await rollRes('perangkat-baru-ke-1-aaaa')).error)
await hdr({ 'x-forwarded-for': '203.0.113.99' })
check('perangkat baru: IP lain tidak terpengaruh', !(await rollRes('perangkat-baru-lain-bbbb')).error)
await db.exec(`update public_chat_offers set created_at = created_at - interval '2 hours' where ip_hash is not null`)
await hdr({ 'x-forwarded-for': '203.0.113.7' })
check('perangkat baru: setelah 1 jam batas terbuka lagi', !(await rollRes('perangkat-baru-ke-10-aaaa')).error)
await hdr({}); check('perangkat baru: tanpa header IP tidak dibatasi (hanya batas lain)', !(await rollRes('perangkat-tanpa-ip-cccc')).error)
await db.exec(`delete from public_chat where id > 0; delete from public_chat_devices where set_at is not null; delete from public_chat_offers where updated_at is not null;`)

// ---- Cek kesehatan (024) ----
const HC = async (who = A) => { const r = await as(who, 'select health_check() h'); return r.error ? { error: r.error, by: {} } : { at: r.rows[0].h.at, by: Object.fromEntries(r.rows[0].h.checks.map((c) => [c.id, c])) } }
check('kesehatan: tamu tidak bisa memanggil', !!(await as('', 'select health_check()', 'anon')).error)
check('kesehatan: orang luar (bukan anggota) ditolak', !!(await as(X, 'select health_check()')).error)
check('kesehatan: pembentuk baris tidak bisa dipanggil pemakai', !!(await as(A, `select health_row('a','b','c','ok','d')`)).error)
const h0 = await HC()
check('kesehatan: anggota mendapat daftar pemeriksaan: ' + h0.error, !h0.error && Object.keys(h0.by).length >= 15 && !!h0.at)
check('kesehatan: semua migrasi terdeteksi terpasang', ['mig-inti', 'mig-030', 'mig-016', 'mig-017', 'mig-019', 'mig-021', 'mig-022', 'mig-023', 'mig-025', 'mig-026', 'mig-027', 'mig-028'].every((k) => h0.by[k]?.status === 'ok'), JSON.stringify(['mig-inti', 'mig-030', 'mig-016', 'mig-017', 'mig-019', 'mig-021', 'mig-022', 'mig-023', 'mig-025', 'mig-026', 'mig-027', 'mig-028'].map((k) => h0.by[k]?.status)))
check('kesehatan: keamanan tamu semua baik pada skema bersih', ['sec-rls', 'sec-anon-tabel', 'sec-anon-fungsi'].every((k) => h0.by[k]?.status === 'ok'), JSON.stringify(['sec-rls', 'sec-anon-tabel', 'sec-anon-fungsi'].map((k) => h0.by[k]?.detail)))
check('kesehatan: tanpa pg_cron/pg_net dilaporkan bermasalah, bukan galat', h0.by['push-ext']?.status === 'bad' && h0.by['push-jadwal']?.status === 'bad' && !h0.by['push-error'])
check('kesehatan: perangkat terdaftar dihitung', h0.by['push-perangkat']?.status === 'warn' && /0 perangkat/.test(h0.by['push-perangkat'].detail))
// Pelanggaran keamanan harus terdeteksi.
await db.exec(`grant select on public.public_chat_blocked to anon`)
check('kesehatan: hak baca tamu pada tabel terdeteksi', (await HC()).by['sec-anon-tabel']?.status === 'bad' && /public_chat_blocked/.test((await HC()).by['sec-anon-tabel'].detail))
await db.exec(`revoke all on public.public_chat_blocked from anon`)
await db.exec(`grant execute on function public.chat_visitor() to anon`)
check('kesehatan: fungsi bocor ke tamu terdeteksi', (await HC()).by['sec-anon-fungsi']?.status === 'bad' && /chat_visitor/.test((await HC()).by['sec-anon-fungsi'].detail))
await db.exec(`revoke execute on function public.chat_visitor() from anon`)
await db.exec(`create table public.tanpa_rls_uji (id int)`)
check('kesehatan: tabel tanpa RLS terdeteksi', (await HC()).by['sec-rls']?.status === 'bad' && /tanpa_rls_uji/.test((await HC()).by['sec-rls'].detail))
await db.exec(`drop table public.tanpa_rls_uji`)
check('kesehatan: setelah dibereskan kembali baik', ['sec-rls', 'sec-anon-tabel', 'sec-anon-fungsi'].every((k) => h0.by[k] && true) && (await HC()).by['sec-rls']?.status === 'ok' && (await HC()).by['sec-anon-tabel']?.status === 'ok' && (await HC()).by['sec-anon-fungsi']?.status === 'ok')
// Jalur notifikasi dengan pg_cron/pg_net tiruan.
await db.exec(`create extension if not exists pgcrypto; create schema cron; create schema net;
  create table cron.job (jobid serial, jobname text, active boolean default true, command text);
  create table net._http_response (id serial, status_code int, content text, created timestamptz default now());`)
const setJob = (cmd, active = true) => db.exec(`delete from cron.job where jobid > 0; insert into cron.job (jobname, active, command) values ('duospace-notifikasi', ${active}, '${cmd}')`)
const setResp = (code, ago = '10 seconds') => db.exec(`delete from net._http_response where id > 0; insert into net._http_response (status_code, created) values (${code}, now() - interval '${ago}')`)
check('kesehatan: jadwal belum dibuat terdeteksi', (await HC()).by['push-jadwal']?.status === 'bad' && /belum dibuat/.test((await HC()).by['push-jadwal'].detail))
await setJob(`select net.http_post(url := ''https://GANTI_PROJECT_REF.supabase.co/functions/v1/kirim-notifikasi'')`)
check('kesehatan: templat 016b belum diisi (GANTI_) terdeteksi', (await HC()).by['push-jadwal']?.status === 'bad' && /GANTI_/.test((await HC()).by['push-jadwal'].detail))
await setJob(`select net.http_post(url := ''https://abc.supabase.co'', headers := ''{"x-cron-secret":"RAHASIA-SANGAT-PENTING"}'')`)
check('kesehatan: alamat tanpa /functions/v1/kirim-notifikasi terdeteksi (penyebab 404 sungguhan)', (await HC()).by['push-jadwal']?.status === 'bad' && /404/.test((await HC()).by['push-jadwal'].detail))
await setJob(`select net.http_post(url := ''https://abc.supabase.co/functions/v1/kirim-notifikasi'', headers := ''{"x-cron-secret":"RAHASIA-SANGAT-PENTING"}'')`, false)
check('kesehatan: jadwal nonaktif diberi peringatan', (await HC()).by['push-jadwal']?.status === 'warn')
await setJob(`select net.http_post(url := ''https://abc.supabase.co/functions/v1/kirim-notifikasi'', headers := ''{"x-cron-secret":"RAHASIA-SANGAT-PENTING"}'')`)
const hOk = await HC()
check('kesehatan: jadwal benar dinilai baik', hOk.by['push-jadwal']?.status === 'ok')
const raw = JSON.stringify((await as(A, 'select health_check() h')).rows[0].h)
check('kesehatan: isi perintah jadwal (rahasia) tidak pernah ikut ke hasil', !raw.includes('RAHASIA-SANGAT-PENTING') && !raw.includes('x-cron-secret'))
for (const [code, st, re] of [[200, 'ok', /200/], [404, 'bad', /404/], [401, 'bad', /Verify JWT/], [403, 'bad', /CRON_SECRET/], [500, 'bad', /VAPID/], [418, 'bad', /418/]]) {
  await setResp(code)
  const r = (await HC()).by['push-balasan']
  check(`kesehatan: balasan Edge Function ${code} -> ${st}`, r?.status === st && re.test(r.detail), JSON.stringify(r))
}
await setResp(200, '30 minutes')
check('kesehatan: balasan sudah lama -> peringatan jadwal berhenti', (await HC()).by['push-balasan']?.status === 'warn')
await db.exec(`delete from net._http_response where id > 0`)
check('kesehatan: belum ada balasan -> peringatan', (await HC()).by['push-balasan']?.status === 'warn')
await db.exec(`drop schema cron cascade; drop schema net cascade`)
// Obrolan: nama ganda dan ruang nama.
await db.exec(`delete from public_chat where id > 0; delete from public_chat_devices where set_at is not null`)
await db.exec(`alter table public_chat_devices disable trigger all`)
await db.exec(`drop index public_chat_devices_name_uq`)
await db.exec(`insert into public_chat_devices (device_hash, name) values (md5('g1'), 'Ganda Nama'), (md5('g2'), 'ganda nama')`)
check('kesehatan: nama ganda aktif dilaporkan', (await HC()).by['chat-ganda']?.status === 'warn' && /1 nama/.test((await HC()).by['chat-ganda'].detail))
await db.exec(`delete from public_chat_devices where set_at is not null; create unique index public_chat_devices_name_uq on public_chat_devices (lower(name)); alter table public_chat_devices enable trigger all`)
check('kesehatan: tanpa nama ganda -> baik, ruang nama terhitung', (await HC()).by['chat-ganda']?.status === 'ok' && (await HC()).by['chat-nama']?.status === 'ok' && /dari 900/.test((await HC()).by['chat-nama'].detail))
check('kesehatan: hanya membaca (tidak mengubah baris mana pun)', (await db.query(`select count(*)::int n from public_chat_devices`)).rows[0].n === 0)

// ---- Pengunjung online (025) ----
const onl = (d) => as('', `select public_chat_online(${d === null ? 'null' : `'${d}'`}) n`, 'anon').then((r) => (r.error ? r : r.rows[0].n))
await db.exec(`delete from public_chat_online where seen_at is not null`)
await hdr({ 'cf-connecting-ip': '9.9.9.1' })
check('online: perangkat pertama terhitung 1', (await onl('online-dev-0001')) === 1)
check('online: panggilan ulang perangkat sama tetap 1', (await onl('online-dev-0001')) === 1)
await hdr({ 'cf-connecting-ip': '9.9.9.2' })
check('online: perangkat lain dari jaringan lain jadi 2', (await onl('online-dev-0002')) === 2)
check('online: kode perangkat tidak sah tidak dihitung', (await onl('x')) === 2 && (await onl(null)) === 2)
await db.exec(`update public_chat_online set seen_at = now() - interval '2 minutes' where device_hash = md5('d:online-dev-0002')`)
check('online: perangkat diam lebih dari 35 detik hilang dari hitungan', (await onl(null)) === 1)
await hdr({ 'cf-connecting-ip': '9.9.9.3' })
for (let i = 1; i <= 8; i++) await onl('online-spam-000' + i)
check('online: satu jaringan dihitung paling banyak 5 perangkat', (await onl(null)) === 6, String(await onl(null)))
check('online: perangkat yang sudah tercatat tetap bisa memperbarui saat jaringan penuh', (await onl('online-spam-0001')) === 6)
await hdr({})
check('online: tabel tidak bisa dibaca atau ditulis tamu', !!(await as('', 'select * from public_chat_online', 'anon')).error && !!(await as('', `insert into public_chat_online (device_hash) values ('a')`, 'anon')).error)
await db.exec(`update public_chat_online set seen_at = now() - interval '3 hours' where seen_at is not null`)
for (let i = 0; i < 300; i++) await onl('online-dev-0001')
check('online: baris basi (lebih dari 1 jam) dibersihkan', (await db.query(`select count(*)::int n from public_chat_online where seen_at < now() - interval '1 hour'`)).rows[0].n === 0)
await db.exec(`delete from public_chat_online where seen_at is not null`)

// ---- Batas login (026) ----
const LS = (e) => as('', `select login_gate_status('${e}') n`, 'anon').then((r) => (r.error ? r : r.rows[0].n))
const LF = (e) => as('', `select login_gate_fail('${e}') n`, 'anon').then((r) => (r.error ? r : r.rows[0].n))
await db.exec(`delete from login_attempts where id > 0`)
check('login: awal tidak terkunci', (await LS('u0@x.id')) === 0)
check('login: salah ke-1 dan ke-2 belum mengunci', (await LF('u0@x.id')) === 0 && (await LF('u0@x.id')) === 0 && (await LS('u0@x.id')) === 0)
const lk = await LF('u0@x.id')
check('login: salah ke-3 mengunci sekitar 5 jam: ' + lk, lk > 17990 && lk <= 18000 && (await LS('u0@x.id')) > 17990)
check('login: huruf besar/kecil dan spasi dianggap email yang sama', (await LS('  U0@X.ID ')) > 17990)
check('login: email lain tidak ikut terkunci', (await LS('u1@x.id')) === 0)
await LF('u0@x.id'); await LF('u0@x.id')
check('login: percobaan saat terkunci tidak memperpanjang kunci', (await db.query(`select count(*)::int n from login_attempts`)).rows[0].n === 3)
await db.exec(`update login_attempts set at = now() - interval '4 hours 59 minutes'`)
const left = await LS('u0@x.id')
check('login: kunci habis sampai 5 jam setelah salah terakhir: ' + left, left > 0 && left <= 60)
await db.exec(`update login_attempts set at = now() - interval '5 hours 1 minute'`)
check('login: lewat 5 jam terbuka lagi', (await LS('u0@x.id')) === 0)
check('login: email tak terdaftar dihitung sama (tidak membocorkan)', (await LF('tidak-ada@x.id')) === 0 && (await LF('tidak-ada@x.id')) === 0 && (await LF('tidak-ada@x.id')) > 17990)
check('login: email kosong atau aneh diabaikan, tanpa galat', (await LF('')) === 0 && (await LS('a')) === 0)
check('login: tamu tidak bisa membaca atau menulis tabel hitungan', !!(await as('', 'select * from login_attempts', 'anon')).error && !!(await as('', `insert into login_attempts (key) values ('a')`, 'anon')).error)
check('login: tamu tidak bisa memanggil reset atau hook', !!(await as('', 'select login_gate_reset()', 'anon')).error && !!(await as('', `select hook_password_verification('{}'::jsonb)`, 'anon')).error && !!(await as(A, `select hook_password_verification('{}'::jsonb)`)).error)
await db.exec(`delete from login_attempts where id > 0`)
await LF('u1@x.id'); await LF('u1@x.id')
await as(B, 'select login_gate_reset()')
check('login: reset dari akun yang sudah masuk menghapus hitungannya', (await LS('u1@x.id')) === 0 && (await db.query(`select count(*)::int n from login_attempts`)).rows[0].n === 0)
await LF('u1@x.id'); await LF('u1@x.id')
await as(A, 'select login_gate_reset()')
check('login: reset hanya menghapus milik akun sendiri', (await db.query(`select count(*)::int n from login_attempts`)).rows[0].n === 2)
await as(B, 'select login_gate_reset()')
// Hook verifikasi kata sandi (peran supabase_auth_admin).
const HK = async (uid, valid) => { await db.exec('set role supabase_auth_admin'); try { return (await db.query(`select hook_password_verification($1::jsonb) r`, [JSON.stringify({ user_id: uid, valid })])).rows[0].r } catch (e) { return { error: e.message } } finally { await db.exec('reset role') } }
await db.exec(`delete from login_attempts where id > 0`)
check('hook: peran Auth boleh memanggil, hasil continue pada salah ke-1 dan ke-2', (await HK(A, false)).decision === 'continue' && (await HK(A, false)).decision === 'continue')
check('hook: salah ke-3 tetap continue (ditolak Auth sendiri), lalu terkunci', (await HK(A, false)).decision === 'continue' && (await LS('u0@x.id')) > 17990)
const rej = await HK(A, true)
check('hook: saat terkunci, kata sandi benar pun ditolak dengan pesan: ' + rej.message, rej.decision === 'reject' && /5 jam/.test(rej.message))
await db.exec(`delete from login_attempts where id > 0`)
await HK(A, false)
check('hook: laporan aplikasi tidak menghitung dua kali percobaan yang sama', (await LF('u0@x.id')) === 0 && (await db.query(`select count(*)::int n from login_attempts`)).rows[0].n === 1)
await HK(A, true)
check('hook: kata sandi benar saat tidak terkunci menghapus hitungan', (await db.query(`select count(*)::int n from login_attempts`)).rows[0].n === 0)
check('hook: user_id tidak dikenal tidak membuat galat', (await HK('00000000-0000-0000-0000-0000000000ff', false)).decision === 'continue')
await db.exec(`delete from login_attempts where id > 0`)

// ---- Persyaratan sebelum membuka website ----
{
  const pt = async () => (await as('', 'select public_terms() s', 'anon')).rows[0]?.s
  const save = (uid, en, title, body, agree, freq, reask = false) =>
    as(uid, `select terms_save(${en}, $q$${title}$q$, $q$${body}$q$, $q$${agree}$q$, '${freq}', ${reask}) v`)
  await db.exec(`delete from site_terms where workspace_id is not null`)
  const d0 = await pt()
  check('persyaratan: tanpa simpanan memakai teks bawaan yang aktif (versi 1, tiap 5 jam)', d0?.enabled === true && d0.version === 1 && d0.frequency === 'every5h' && d0.title === 'Sebelum melanjutkan' && d0.body.length > 50 && d0.agree_label.length > 10)
  check('persyaratan: bawaan tidak membocorkan workspace_id', Object.keys(d0).sort().join() === 'agree_label,body,enabled,frequency,title,version')
  check('persyaratan: tabel tertutup untuk tamu, anggota, orang luar', !!(await as('', 'select * from site_terms', 'anon')).error && !!(await as(A, 'select * from site_terms')).error && !!(await as(X, 'select * from site_terms')).error)
  check('persyaratan: fungsi pengelola ditolak untuk tamu dan orang luar', !!(await as('', 'select terms_get()', 'anon')).error && !!(await as(X, 'select terms_get()')).error && !!(await save(X, true, 'J', 'B', 'S', 'once')).error && !!(await as('', `select terms_save(true,'J','B','S','once',false)`, 'anon')).error)
  check('persyaratan: tamu tidak bisa memanggil fungsi bawaan internal', !!(await as('', 'select site_terms_default()', 'anon')).error)
  check('persyaratan: anggota membaca bawaan lewat terms_get', (await as(A, 'select terms_get() s')).rows[0]?.s?.version === 1)
  const s1 = await save(A, true, 'Rahasia Kami', 'Jangan dibagikan.\r\n- Satu\r\n- Dua', 'Saya setuju.', 'once')
  check('persyaratan: simpan pertama = versi 1', !s1.error && s1.rows[0].v === 1, s1.error)
  const d1 = await pt()
  check('persyaratan: tamu menerima isi tersimpan (baris baru dinormalkan)', d1.title === 'Rahasia Kami' && d1.body === 'Jangan dibagikan.\n- Satu\n- Dua' && d1.agree_label === 'Saya setuju.' && d1.version === 1)
  check('persyaratan: menyimpan isi yang sama tidak menaikkan versi', (await save(B, true, 'Rahasia Kami', 'Jangan dibagikan.\n- Satu\n- Dua', 'Saya setuju.', 'session')).rows[0]?.v === 1 && (await pt()).frequency === 'session')
  check('persyaratan: mengubah frekuensi atau hidup/mati tidak menaikkan versi', (await save(A, false, 'Rahasia Kami', 'Jangan dibagikan.\n- Satu\n- Dua', 'Saya setuju.', 'once')).rows[0]?.v === 1 && (await pt()).enabled === false)
  check('persyaratan: mengubah isi menaikkan versi', (await save(A, true, 'Rahasia Kami', 'Isi baru.', 'Saya setuju.', 'once')).rows[0]?.v === 2 && (await pt()).version === 2)
  check('persyaratan: frekuensi every5h diterima dan tidak menaikkan versi', (await save(A, true, 'Rahasia Kami', 'Isi baru.', 'Saya setuju.', 'every5h')).rows[0]?.v === 2 && (await pt()).frequency === 'every5h')
  check('persyaratan: frekuensi di luar daftar ditolak', !!(await save(A, true, 'Rahasia Kami', 'Isi baru.', 'Saya setuju.', 'every1h')).error)
  check('persyaratan: mengubah judul menaikkan versi', (await save(A, true, 'Judul Baru', 'Isi baru.', 'Saya setuju.', 'once')).rows[0]?.v === 3)
  check('persyaratan: mengubah kalimat kotak centang menaikkan versi', (await save(A, true, 'Judul Baru', 'Isi baru.', 'Saya paham.', 'once')).rows[0]?.v === 4)
  check('persyaratan: "minta setuju lagi" menaikkan versi walau isi sama', (await save(A, true, 'Judul Baru', 'Isi baru.', 'Saya paham.', 'once', true)).rows[0]?.v === 5 && (await pt()).version === 5)
  check('persyaratan: hanya ada satu baris per ruang', (await db.query('select count(*)::int n from site_terms')).rows[0].n === 1)
  const bad = [
    ['judul kosong', ['', 'B', 'S', 'once']], ['judul 81 huruf', ['j'.repeat(81), 'B', 'S', 'once']],
    ['isi kosong', ['J', '   ', 'S', 'once']], ['isi 3001 huruf', ['J', 'b'.repeat(3001), 'S', 'once']],
    ['kalimat kosong', ['J', 'B', '', 'once']], ['kalimat 201 huruf', ['J', 'B', 's'.repeat(201), 'once']],
    ['frekuensi tak dikenal', ['J', 'B', 'S', 'tiap-jam']],
  ]
  for (const [label, a] of bad) check(`persyaratan: ${label} ditolak`, !!(await save(A, true, ...a)).error)
  check('persyaratan: karakter kontrol di judul ditolak', !!(await as(A, `select terms_save(true, E'ab\\x01c', 'B', 'S', 'once', false)`)).error)
  check('persyaratan: karakter kontrol di isi ditolak', !!(await as(A, `select terms_save(true, 'J', E'ab\\x07c', 'S', 'once', false)`)).error)
  check('persyaratan: isi 3000 huruf diterima', !(await save(A, true, 'J', 'b'.repeat(3000), 'S', 'once')).error)
  check('persyaratan: gagal simpan tidak mengubah yang tersimpan', (await pt()).body === 'b'.repeat(3000))
  check('persyaratan: HTML disimpan apa adanya sebagai teks', (await save(A, true, 'J', '<script>x</script>', 'S', 'once')).rows[0] && (await pt()).body === '<script>x</script>')
  await db.exec(`delete from site_terms where workspace_id is not null`)
}

// ---- Spinner aktivitas (029) ----
await as(A, `delete from activity_options where id is not null`)
const ins = (u, w, title) => as(u, `insert into activity_options (workspace_id,title) values ('${w}','${title}')`)
check('spinner: anggota menambah aktivitas', !(await ins(A, ws, 'Nonton film')).error)
check('spinner: pasangan ikut membaca daftar', (await as(B, 'select * from activity_options')).rows.length === 1)
check('spinner: nama sama (beda huruf) ditolak', !!(await ins(B, ws, ' nonton FILM ')).error)
check('spinner: judul kosong ditolak', !!(await ins(A, ws, '   ')).error)
check('spinner: judul lebih dari 60 karakter ditolak', !!(await ins(A, ws, 'x'.repeat(61))).error)
check('spinner: orang luar tidak bisa menambah ke ruang ini', !!(await ins(X, ws, 'Curang')).error)
check('spinner: orang luar tidak melihat daftar', (await as(X, 'select * from activity_options')).rows.length === 0)
check('spinner: pasangan boleh mematikan aktivitas', !(await as(B, `update activity_options set enabled = false where title = 'Nonton film'`)).error && (await as(A, `select enabled from activity_options`)).rows[0].enabled === false)
check('spinner: pembuat tidak bisa diubah lewat update', !!(await as(B, `update activity_options set created_by = '${B}' where id is not null`)).error)
for (let i = 2; i <= 20; i++) await ins(A, ws, 'Aktivitas ' + i)
check('spinner: tepat 20 aktivitas tersimpan', (await as(A, 'select * from activity_options')).rows.length === 20)
check('spinner: aktivitas ke-21 ditolak', !!(await ins(A, ws, 'Terlalu banyak')).error)
check('spinner: pasangan boleh menghapus', !(await as(B, `delete from activity_options where title = 'Aktivitas 2'`)).error && (await as(A, 'select * from activity_options')).rows.length === 19)
check('spinner: orang luar tidak bisa menghapus', ((await as(X, `delete from activity_options where id is not null`)).rowCount ?? 0) === 0 && (await as(A, 'select * from activity_options')).rows.length === 19)
check('spinner: anon ditolak', !!(await as('', 'select * from activity_options', 'anon')).error)
await as(A, `delete from activity_options where id is not null`)


// ---- Catur online (030) ----
const T1 = '11111111-1111-4111-8111-111111111111', T2 = '22222222-2222-4222-8222-222222222222', T3 = '33333333-3333-4333-8333-333333333333'
const cr = async (fn, args) => { const r = await as('', `select ${fn}(${args}) j`, 'anon'); return r.error ? { sqlerror: r.error } : r.rows[0].j }
await db.exec(`select set_config('request.headers', '', false); delete from chess_rooms where code is not null`)
const room = await cr('chess_room_create', `'${T1}'`)
check('catur: tamu membuat room, kode 6 karakter, pembuat putih', /^[A-Z2-9]{6}$/.test(room.code) && room.color === 'w' && room.joined === false && room.moves.length === 0)
const C = room.code
check('catur: tabel room tertutup untuk tamu dan anggota', !!(await as('', 'select * from chess_rooms', 'anon')).error && !!(await as(A, 'select * from chess_rooms')).error)
check('catur: jalan sebelum lawan masuk ditolak', (await cr('chess_room_move', `'${C}','${T1}','e4',0`)).error === 'waiting')
check('catur: orang asing tidak bisa melihat room (token salah)', (await cr('chess_room_state', `'${C}','${T3}',null`)).error === 'not_found')
const j2 = await cr('chess_room_join', `' ${C.toLowerCase()} ','${T2}'`)
check('catur: lawan bergabung dengan kode (huruf kecil dan spasi diterima), jadi hitam', j2.color === 'b' && j2.joined === true)
check('catur: orang ketiga ditolak, room penuh', (await cr('chess_room_join', `'${C}','${T3}'`)).error === 'full')
check('catur: masuk lagi dengan token yang sama diterima', (await cr('chess_room_join', `'${C}','${T2}'`)).color === 'b' && (await cr('chess_room_join', `'${C}','${T1}'`)).color === 'w')
check('catur: kode tidak ada atau bentuk salah', (await cr('chess_room_join', `'ZZZZZZ','${T3}'`)).error === 'not_found' && (await cr('chess_room_join', `'ab; drop','${T3}'`)).error === 'not_found' && (await cr('chess_room_join', `null,'${T3}'`)).error === 'not_found')
check('catur: hitam tidak bisa membuka (bukan gilirannya)', (await cr('chess_room_move', `'${C}','${T2}','e5',0`)).error === 'not_your_turn')
const m1 = await cr('chess_room_move', `'${C}','${T1}','e4',0`)
check('catur: putih jalan, versi naik', m1.moves.length === 1 && m1.moves[0] === 'e4' && m1.ver > j2.ver)
check('catur: putih tidak bisa jalan dua kali', (await cr('chess_room_move', `'${C}','${T1}','d4',1`)).error === 'not_your_turn')
check('catur: langkah basi (jumlah langkah tidak cocok) ditolak', (await cr('chess_room_move', `'${C}','${T2}','e5',0`)).error === 'stale')
check('catur: orang asing tidak bisa jalan', (await cr('chess_room_move', `'${C}','${T3}','e5',1`)).error === 'not_found')
for (const bad of ['x', "e4'; drop table chess_rooms;--", 'a'.repeat(11), '', 'e 5']) {
  check(`catur: bentuk langkah buruk ditolak (${bad.slice(0, 12)})`, (await cr('chess_room_move', `'${C}','${T2}','${bad.replace(/'/g, "''")}',1`)).error === 'bad_move')
}
const m2 = await cr('chess_room_move', `'${C}','${T2}','e5',1`)
check('catur: hitam membalas', m2.moves.join() === 'e4,e5')
const st = await cr('chess_room_state', `'${C}','${T1}',null`)
check('catur: status memberi daftar langkah ke pemilik room', st.moves.join() === 'e4,e5' && st.color === 'w')
check('catur: versi sama mengembalikan unchanged', (await cr('chess_room_state', `'${C}','${T1}',${st.ver}`)).unchanged === true)
check('catur: versi lama mengembalikan data penuh', (await cr('chess_room_state', `'${C}','${T1}',${st.ver - 1}`)).moves.length === 2)
const rs = await cr('chess_room_resign', `'${C}','${T2}'`)
check('catur: menyerah mencatat pemenang dan menutup room', rs.result === 'resigned_b' && (await cr('chess_room_move', `'${C}','${T1}','Nf3',2`)).error === 'ended')
check('catur: orang asing tidak bisa menyerahkan room', (await cr('chess_room_resign', `'${C}','${T3}'`)).error === 'not_found')
check('catur: menyerah dua kali tidak mengubah hasil', (await cr('chess_room_resign', `'${C}','${T1}'`)).result === 'resigned_b')
// Batas: 5 room per jaringan, bersih-bersih 24 jam.
await db.exec(`delete from chess_rooms where code is not null; select set_config('request.headers', '{"x-forwarded-for":"9.9.9.9"}', false)`)
const made = []
for (let i = 0; i < 6; i++) made.push(await cr('chess_room_create', `'${T1}'`))
check('catur: satu jaringan paling banyak 5 room aktif', made.slice(0, 5).every((r) => r.code) && made[5].error === 'too_many')
await db.query(`select set_config('request.headers', '{"x-forwarded-for":"8.8.8.8"}', false)`)
check('catur: jaringan lain tetap bisa membuat', !!(await cr('chess_room_create', `'${T1}'`)).code)
await db.exec(`update chess_rooms set updated_at = now() - interval '25 hours' where code is not null`)
check('catur: room basi (lebih dari 24 jam) tidak bisa dimasuki', (await cr('chess_room_join', `'${made[0].code}','${T2}'`)).error === 'not_found')
await cr('chess_room_create', `'${T1}'`)
check('catur: room basi dibersihkan saat ada pembuatan baru', (await db.query(`select count(*)::int n from chess_rooms`)).rows[0].n === 1)
check('catur: token kosong ditolak', (await cr('chess_room_create', 'null')).error === 'bad_request')
await db.exec(`select set_config('request.headers', '', false); delete from chess_rooms where code is not null`)

const unsafeDelete = readdirSync('supabase').filter((f) => f.endsWith('.sql') && !/cek_keamanan/.test(f)).flatMap((f) => (readFileSync(`supabase/${f}`, 'utf8').match(/^\s*delete from [\w.]+\s*;/gim) ?? []).map((m) => `${f}: ${m.trim()}`))
check(`tidak ada DELETE tanpa WHERE di migrasi (ditolak pg-safeupdate Supabase): ${unsafeDelete}`, unsafeDelete.length === 0)

// Lobi turnamen (033)
{
  const T = '11111111-1111-1111-1111-111111111111', U = '22222222-2222-2222-2222-222222222222'
  const call = async (uid, sql, role) => { const r = await as(uid, `select ${sql} r`, role); return r.error ? r : r.rows[0].r }
  const tc = (await call(A, `tournament('create')`)).code
  await call('', `tournament('join','${tc}','${T}','Ani')`, 'anon')
  const L = (action, token, arg) => call('', `tournament_lobby('${action}','${tc}','${token}',${arg ? `'${arg}'` : 'null'})`, 'anon')
  check('lobi: orang asing ditolak', (await L('state', U)).error === 'not_found')
  const r = await L('roll', T)
  check('lobi: lempar dadu tercatat', r.scores?.['0']?.rolls === 1 && r.scores['0'].total >= 2 && r.scores['0'].total <= 12)
  check('lobi: dadu diberi jeda', (await L('roll', T)).error === 'slow')
  check('lobi: emoji di luar daftar ditolak', (await L('react', T, 'x')).error === 'emoji')
  check('lobi: emoji masuk', (await L('react', T, '🔥')).feed?.at(-1)?.emoji === '🔥')
  check('lobi: admin melihat', (await call(A, `tournament_lobby('state','${tc}')`)).feed?.length === 2)
  for (let i = 0; i < 25; i++) {
    await db.query(`update tournaments set lobby = jsonb_set(lobby, '{last}', '{}') where code = '${tc}'`)
    await L('react', T, '👋')
  }
  check('lobi: riwayat dibatasi 20', (await L('state', T)).feed.length === 20)

  // Keluar turnamen (034)
  const V = '33333333-3333-3333-3333-333333333333'
  const join = (token, nama) => call('', `tournament('join','${tc}','${token}','${nama}')`, 'anon')
  const leave = (uid, token, idx, role) => call(uid, `tournament_leave('${tc}',${token ? `'${token}'` : 'null'},${idx ?? 'null'})`, role)
  await join(U, 'Budi'); await join(V, 'Cici'); await L('roll', V)
  check('keluar: tamu tidak bisa mengeluarkan orang lain', (await leave('', T, 1, 'anon')).error === 'admin')
  check('keluar: token asing ditolak', (await leave('', '44444444-4444-4444-4444-444444444444', null, 'anon')).error === 'not_found')
  check('keluar: pemain keluar sendiri', (await leave('', T, null, 'anon')).ok)
  const after = await call(A, `tournament('state','${tc}')`)
  check('keluar: hilang dari daftar', after.data.players.join() === 'Budi,Cici')
  const lb = await L('state', V)
  check('keluar: skor ikut bergeser', lb.scores['1']?.rolls === 1 && !lb.scores['0'] && !lb.scores['2'])
  await db.query(`update tournaments set lobby = jsonb_set(lobby, '{seen,0}', '1') where code = '${tc}'`)
  check('hadir: pemain diam ditandai', (await L('state', V)).away.includes(0))
  check('kunci: tamu ditolak', (await call('', `tournament_lock('${tc}',true)`, 'anon')).error)
  check('kunci: admin mengunci', (await call(A, `tournament_lock('${tc}',true)`)).ok)
  check('kunci: pemain baru ditolak', (await join(T, 'Ani')).error === 'locked')
  check('kunci: pemain lama tetap bisa melihat', (await call('', `tournament('state','${tc}','${U}')`, 'anon')).data?.locked === true)
  await call(A, `tournament_lock('${tc}',false)`)
  check('maks: di bawah jumlah pemain ditolak', (await call(A, `tournament_max('${tc}',1)`)).error === 'max')
  await call(A, `tournament_max('${tc}',2)`)
  check('maks: penuh menolak pemain baru', (await join(T, 'Ani')).error === 'full')
  await call(A, `tournament_max('${tc}',8)`)
  await join(T, 'Ani'); await call(A, `tournament('next','${tc}')`)
  check('gabung setelah mulai ditolak', (await join('55555555-5555-5555-5555-555555555555', 'Dodo')).error === 'full')
  const live = (await call(A, `tournament('state','${tc}')`)).rooms
  const sisa = Object.values(live)[0].deadline - Date.now() / 1000
  check('waktu: sesi dibatasi 25 menit', sisa > 1480 && sisa <= 1501)
  await leave('', T, null, 'anon'); await leave(A, null, 1)
  const end = await call(A, `tournament('state','${tc}')`)
  check('keluar saat berjalan: sisa satu jadi juara', end.data.status === 'done' && end.data.players[end.data.champion] === 'Budi')
}

// Waktu habis (036)
{
  const call = async (sql) => (await as(A, `select ${sql} r`)).rows[0].r
  const tc = (await call(`tournament('create')`)).code
  for (const n of [6, 7]) await as('', `select tournament('join','${tc}','${String(n).repeat(8)}-0000-0000-0000-000000000000','P${n}')`, 'anon')
  await call(`tournament('next','${tc}')`)
  await db.exec(`alter table monopoly_rooms disable trigger monopoly_deadline; update monopoly_rooms set state = jsonb_set(state, '{deadline}', '1') where state ? 'deadline'; alter table monopoly_rooms enable trigger monopoly_deadline`)
  const v = await call(`tournament('state','${tc}')`)
  check('waktu habis: ada juara otomatis', v.data.status === 'done' && v.data.champion !== undefined)
}

// Lama sesi diatur admin (037)
{
  const call = async (sql) => (await as(A, `select ${sql} r`)).rows[0].r
  for (const [minutes, label] of [[10, '10 menit'], [0, 'bebas']]) {
    const tc = (await call(`tournament('create')`)).code
    for (const n of [8, 9]) await as('', `select tournament('join','${tc}','${String(n).repeat(8)}-0000-0000-0000-00000000000${minutes % 9}','P${n}')`, 'anon')
    check('menit: di luar rentang ditolak', (await call(`tournament_minutes('${tc}',181)`)).error === 'minutes')
    check('menit: tamu ditolak', (await as('', `select tournament_minutes('${tc}',5)`, 'anon')).error)
    await call(`tournament_minutes('${tc}',${minutes})`)
    const room = Object.values((await call(`tournament('next','${tc}')`)).rooms)[0]
    const sisa = room.deadline - Date.now() / 1000
    check(`menit: sesi ${label}`, minutes ? sisa > 580 && sisa <= 601 : room.deadline === null)
  }
}

// Jeda dan batal (038)
{
  const call = async (sql) => (await as(A, `select ${sql} r`)).rows[0].r
  const tc = (await call(`tournament('create')`)).code
  const tok = ['a', 'b'].map((c) => `${c.repeat(8)}-0000-0000-0000-000000000000`)
  for (const t of tok) await as('', `select tournament('join','${tc}','${t}','P${t[0]}')`, 'anon')
  const code = Object.keys((await call(`tournament('next','${tc}')`)).rooms)[0]
  const state = async () => (await db.query(`select state from monopoly_rooms where code='${code}'`)).rows[0].state
  const roll = async () => { for (const t of tok) await as('', `select monopoly('roll','${t}','${code}')`, 'anon') }
  check('jeda: tamu ditolak', (await as('', `select tournament_control('${tc}','pause')`, 'anon')).error)
  await call(`tournament_control('${tc}','pause')`)
  const frozen = await state(); await roll()
  check('jeda: tidak ada gerakan', frozen.paused && JSON.stringify(await state()) === JSON.stringify(frozen))
  await db.exec(`update monopoly_rooms set state = state || jsonb_build_object('paused', (state->>'paused')::bigint - 100) where code='${code}'`)
  await call(`tournament_control('${tc}','resume')`)
  const lanjut = await state()
  check('jeda: waktu digeser', !lanjut.paused && lanjut.deadline - frozen.deadline >= 100)
  await call(`tournament_control('${tc}','cancel','ada bug')`)
  const v = await call(`tournament('state','${tc}')`), end = await state()
  check('batal: tanpa juara', v.data.status === 'cancelled' && v.data.champion === undefined && v.data.reason === 'ada bug' && end.phase === 'end' && end.winner === null && end.cancelled)
  check('batal: tidak bisa dilanjutkan', (await call(`tournament('next','${tc}')`)).error === 'players')
}

// Uang awal (039)
{
  const call = async (sql) => (await as(A, `select ${sql} r`)).rows[0].r
  for (const [atur, hasil] of [[null, 1500], [5000, 5000]]) {
    const tc = (await call(`tournament('create')`)).code
    for (const c of ['c', 'd']) await as('', `select tournament('join','${tc}','${c.repeat(8)}-0000-0000-0000-00000000000${atur ? 1 : 0}','P${c}')`, 'anon')
    check('uang: di luar rentang ditolak', (await call(`tournament_money('${tc}',499)`)).error === 'money')
    check('uang: tamu ditolak', (await as('', `select tournament_money('${tc}',9000)`, 'anon')).error)
    if (atur) await call(`tournament_money('${tc}',${atur})`)
    const room = Object.values((await call(`tournament('next','${tc}')`)).rooms)[0]
    check(`uang: tiap pemain mulai dengan ${hasil}`, room.players.every((p) => p.money === hasil))
  }
}

// Perlindungan sesi turnamen (040)
{
  const call = async (sql) => (await as(A, `select ${sql} r`)).rows[0].r
  const tc = (await call(`tournament('create')`)).code
  const tok = ['e', 'f'].map((c) => `${c.repeat(8)}-0000-0000-0000-000000000000`)
  for (const t of tok) await as('', `select tournament('join','${tc}','${t}','P${t[0]}')`, 'anon')
  const code = Object.keys((await call(`tournament('next','${tc}')`)).rooms)[0]
  const room = async (action, t) => (await as('', `select monopoly('${action}','${t}','${code}') r`, 'anon')).rows[0].r
  check('turnamen: pemain tidak bisa mengakhiri sesi', (await room('finish', tok[0])).error === 'cannot' && (await room('finish', tok[1])).error === 'cannot')
  await db.exec(`update monopoly_rooms set updated_at = now() - interval '2 hours' where code='${code}'`)
  await as('', `select monopoly('create','99999999-0000-0000-0000-000000000000',null,'Baru')`, 'anon')
  check('turnamen: room diam tidak dihapus', (await db.query(`select 1 from monopoly_rooms where code='${code}'`)).rows.length === 1)
  await call(`tournament('end','${tc}',null,'${code}')`)
  check('turnamen: main lagi ditolak', (await room('rematch', tok[0])).error === 'cannot')
}

// Turnamen catur (044)
{
  const call = async (sql) => (await as(A, `select ${sql} r`)).rows[0].r
  const guest = async (sql) => (await as('', `select ${sql} r`, 'anon')).rows[0].r
  const tok = ['1a', '2b', '3c'].map((c) => `${c.repeat(4)}-0000-0000-0000-000000000000`)
  const baru = async (n) => {
    const tc = (await call(`tournament('create')`)).code
    await call(`tournament_game('${tc}','catur')`)
    for (let i = 0; i < n; i++) await guest(`tournament('join','${tc}','${tok[i]}','P${i}')`)
    return tc
  }
  const state = (tc) => call(`tournament('state','${tc}')`)
  const main = async (tc) => (await state(tc)).data.matches.find((m) => m.room && m.winner === null)

  let tc = await baru(3)
  check('turnamen catur: tamu tidak bisa memilih game', (await as('', `select tournament_game('${tc}','monopoli')`, 'anon')).error)
  check('turnamen catur: game tak dikenal ditolak', (await call(`tournament_game('${tc}','ludo')`)).error === 'cannot')
  let v = await call(`tournament('next','${tc}')`)
  check('turnamen catur: 3 pemain = 1 pertandingan dan 1 lolos otomatis', v.data.matches.length === 2 && v.data.matches[1].room === null && v.data.matches[1].winner === v.data.matches[1].ids[0] && Object.keys(v.rooms).length === 1)
  check('turnamen catur: game terkunci setelah mulai', (await call(`tournament_game('${tc}','monopoli')`)).error === 'cannot')
  let m = v.data.matches[0]
  const [putih, hitam] = m.ids.map((i) => tok[i])
  check('turnamen catur: warna sesuai urutan', (await guest(`chess_room_join('${m.room}','${putih}')`)).color === 'w' && (await guest(`chess_room_join('${m.room}','${hitam}')`)).color === 'b')
  await call(`tournament_control('${tc}','pause')`)
  check('turnamen catur: jeda menahan langkah dan menyerah', (await guest(`chess_room_move('${m.room}','${putih}','e4',0)`)).error === 'paused' && (await guest(`chess_room_resign('${m.room}','${hitam}')`)).error === 'paused')
  await call(`tournament_control('${tc}','resume')`)
  check('turnamen catur: setelah lanjut bisa jalan', (await guest(`chess_room_move('${m.room}','${putih}','e4',0)`)).ver > 1)
  await guest(`chess_room_resign('${m.room}','${hitam}')`)
  check('turnamen catur: yang kalah menyerah, lawan tercatat menang', (await state(tc)).data.matches[0].winner === m.ids[0])
  await call(`tournament('next','${tc}')`)
  m = await main(tc)
  v = await call(`tournament('win','${tc}',null,'0:${m.ids[1]}')`)
  check('turnamen catur: admin menetapkan juara, room ditutup', v.data.status === 'done' && v.data.champion === m.ids[1] && v.rooms[m.room].result === 'resigned_w')

  tc = await baru(2)
  await call(`tournament('next','${tc}')`); m = await main(tc)
  await guest(`tournament_leave('${tc}','${tok[m.ids[0]]}')`)
  check('turnamen catur: keluar saat berjalan = lawan menang', (await state(tc)).data.champion === m.ids[1])

  tc = await baru(2)
  await call(`tournament('next','${tc}')`); m = await main(tc)
  await call(`tournament_control('${tc}','cancel')`)
  check('turnamen catur: batal menutup room tanpa pemenang', (await guest(`chess_room_move('${m.room}','${tok[m.ids[0]]}','e4',0)`)).error === 'ended' && (await state(tc)).data.champion === undefined)
}

// Ambil alih petak (041)
{
  const tok = ['aaaa1111', 'bbbb1111'].map((c) => `${c}-0000-0000-0000-000000000000`)
  const call = async (sql) => (await as('', `select ${sql} r`, 'anon')).rows[0].r
  const code = (await call(`monopoly('create','${tok[0]}',null,'Ani')`)).code
  await call(`monopoly('join','${tok[1]}','${code}','Budi')`)
  // semua petak kota milik Budi level 2; lempar sampai Ani berhenti di salah satunya
  const kota = [...Array(40).keys()].filter((i) => ![0, 4, 7, 10, 17, 20, 24, 27, 30, 35, 39].includes(i))
  const owner = JSON.stringify(Object.fromEntries(kota.map((i) => [i, 1]))), level = JSON.stringify(Object.fromEntries(kota.map((i) => [i, 2])))
  const lempar = async (uang) => {
    for (let n = 0; n < 60; n++) {
      await db.exec(`update monopoly_rooms set state = state || jsonb_build_object('phase','roll','turn',0,'owner','${owner}'::jsonb,'level','${level}'::jsonb,
        'players', jsonb_build_array(state->'players'->0 || '{"pos":0,"jail":false,"money":${uang}}', state->'players'->1 || '{"money":1000}')) where code='${code}'`)
      const s = (await call(`monopoly('roll','${tok[0]}','${code}')`)).state
      const p = s.players[0].pos
      if (kota.includes(p)) return { s, p }
    }
  }
  const kaya = await lempar(10000)
  const sewa = Math.floor((60 + kaya.p * 10) / 4) * 2 * 2, harga = 2 * (60 + kaya.p * 10) * 2
  check('ambil alih: ditawarkan bila uang cukup', kaya.s.phase === 'buy' && kaya.s.players[0].money === 10000 - sewa)
  const b = (await call(`monopoly('buy','${tok[0]}','${code}')`)).state
  check('ambil alih: petak pindah, uang ke pemilik lama, level tetap',
    b.owner[kaya.p] === 0 && b.level[kaya.p] === 2 && b.players[0].money === 10000 - sewa - harga && b.players[1].money === 1000 + sewa + harga)
  const miskin = await lempar(130)
  check('ambil alih: uang kurang tidak ditawarkan', miskin.s.phase !== 'buy')
}

// Bonus wilayah dan reaksi (042)
{
  const tok = ['aaaa2222', 'bbbb2222'].map((c) => `${c}-0000-0000-0000-000000000000`)
  const call = async (sql) => (await as('', `select ${sql} r`, 'anon')).rows[0].r
  const code = (await call(`monopoly('create','${tok[0]}',null,'Ani')`)).code
  await call(`monopoly('join','${tok[1]}','${code}','Budi')`)
  const kota = [...Array(40).keys()].filter((i) => ![0, 4, 7, 10, 17, 20, 24, 27, 30, 35, 39].includes(i))
  const owner = JSON.stringify(Object.fromEntries(kota.map((i) => [i, 1])))
  // cukup satu warna: hanya 1,2,3 dimiliki; di luar itu tidak ada bonus
  let hit
  for (let n = 0; n < 60 && !hit; n++) {
    await db.exec(`update monopoly_rooms set state = state || jsonb_build_object('phase','roll','turn',0,'owner','${owner}'::jsonb,'level','{}'::jsonb,
      'players', jsonb_build_array(state->'players'->0 || '{"pos":0,"jail":false,"money":1000}', state->'players'->1 || '{"money":1000}')) where code='${code}'`)
    const s = (await call(`monopoly('roll','${tok[0]}','${code}')`)).state
    if (kota.includes(s.players[0].pos)) hit = s
  }
  const sewa = Math.floor((60 + hit.players[0].pos * 10) / 4) * 2
  check('wilayah: sewa 2x', hit.players[0].money === 1000 - sewa && hit.players[1].money === 1000 + sewa && hit.msg.includes('wilayah lengkap'))
  const jam = async () => (await db.query(`select updated_at::text t from monopoly_rooms where code='${code}'`)).rows[0].t
  const sebelum = await jam()
  check('reaksi: terkirim ke semua', (await call(`monopoly_react('${tok[0]}','${code}','🔥')`)).feed?.length === 1 && (await call(`monopoly_react('${tok[1]}','${code}')`)).feed[0].emoji === '🔥')
  check('reaksi: diberi jeda', (await call(`monopoly_react('${tok[0]}','${code}','🔥')`)).error === 'slow')
  check('reaksi: orang luar ditolak', (await call(`monopoly_react('cccc2222-0000-0000-0000-000000000000','${code}','🔥')`)).error === 'not_found')
  check('reaksi: jam room tidak berubah', (await jam()) === sebelum)
}

// Wilayah 3-4 kota (043)
{
  const tok = ['aaaa3333', 'bbbb3333'].map((c) => `${c}-0000-0000-0000-000000000000`)
  const call = async (sql) => (await as('', `select ${sql} r`, 'anon')).rows[0].r
  const code = (await call(`monopoly('create','${tok[0]}',null,'Ani')`)).code
  await call(`monopoly('join','${tok[1]}','${code}','Budi')`)
  const coba = async (milik) => {
    const owner = JSON.stringify(Object.fromEntries(milik.map((i) => [i, 1])))
    for (let n = 0; n < 500; n++) {
      // pos awal 34: berhenti di petak 1, 2, atau 3 dengan dadu 6 sampai 8
      await db.exec(`update monopoly_rooms set state = state || jsonb_build_object('phase','roll','turn',0,'owner','${owner}'::jsonb,'level','{}'::jsonb,
        'players', jsonb_build_array(state->'players'->0 || '{"pos":34,"jail":false,"money":100}', state->'players'->1 || '{"money":1000}')) where code='${code}'`)
      const s = (await call(`monopoly('roll','${tok[0]}','${code}')`)).state
      if (milik.includes(s.players[0].pos) && s.players[0].pos <= 3) return s
    }
  }
  check('wilayah kecil: 3 kota cukup', (await coba([1, 2, 3])).msg.includes('wilayah lengkap'))
  check('wilayah kecil: kurang satu tidak dapat bonus', !(await coba([1, 2])).msg.includes('wilayah lengkap'))
}

// Anti dobel (045)
{
  const admin = async (sql) => (await as(A, `select ${sql} r`)).rows[0].r
  const tc = (await admin(`tournament('create')`)).code
  const join = async (n, nama) => { const res = await as('', `select tournament('join','${tc}','${String(n).repeat(8)}-4500-0000-0000-000000000000','${nama}') r`, 'anon'); return res.rows[0]?.r ?? res }
  await join(1, 'Ani'); await join(2, 'Budi')
  check('045: nama kembar ditolak', String((await join(3, ' ani ')).error).includes('NAMA_DIPAKAI'))
  check('045: keluarkan berdasarkan nama', (await admin(`tournament_kick('${tc}','Budi')`)).ok)
  check('045: yang tersisa benar', String((await admin(`tournament('state','${tc}')`)).data.players) === 'Ani')
}

// Pengumuman turnamen (046)
{
  const admin = async (sql) => (await as(A, `select ${sql} r`)).rows[0].r
  const tc = (await admin(`tournament('create')`)).code
  check('046: tamu ditolak', (await as('', `select tournament_announce('${tc}','x')`, 'anon')).error)
  check('046: terlalu panjang ditolak', (await admin(`tournament_announce('${tc}','${'x'.repeat(91)}')`)).error === 'cannot')
  await admin(`tournament_announce('${tc}','Halo')`)
  const lihat = async () => (await as('', `select tournament('join','${tc}','99999999-4600-0000-0000-000000000000','Cici') r`, 'anon')).rows[0].r.data.notice
  check('046: pemain menerima', (await lihat())?.text === 'Halo')
  await admin(`tournament_announce('${tc}','')`)
  check('046: ditarik', (await admin(`tournament('state','${tc}')`)).data.notice === undefined)
}

// Ular Tangga (047)
{
  const tok = [1, 2, 3, 4, 5].map((i) => `4700000${i}-0000-0000-0000-000000000000`)
  const call = async (q) => (await as('', `select ${q} r`, 'anon')).rows[0].r
  const admin = async (q) => (await as(A, `select ${q} r`)).rows[0].r
  const code = (await call(`ladder('create','${tok[0]}',null,'Ani')`)).code
  check('ular: sendiri tidak bisa mulai', (await call(`ladder('start','${tok[0]}','${code}')`)).error === 'cannot')
  await call(`ladder('join','${tok[1]}','${code}','Budi')`)
  await call(`ladder('start','${tok[0]}','${code}')`)
  check('ular: bukan giliran ditolak', (await call(`ladder('roll','${tok[1]}','${code}')`)).error === 'not_your_turn')
  check('ular: orang luar ditolak', (await call(`ladder('state','${tok[4]}','${code}')`)).error === 'not_found')
  let s
  for (let i = 0; i < 1000 && s?.phase !== 'end'; i++) {
    const turn = s?.turn ?? 0
    s = (await call(`ladder('roll','${tok[turn]}','${code}')`)).state
  }
  check('ular: sampai ada pemenang', s.phase === 'end' && s.players[s.winner].pos === 100)
  // aturan pas di 100
  let pas = true
  for (let i = 0; i < 40; i++) {
    await db.exec(`update ladder_rooms set state = jsonb_set(state || '{"phase":"roll","turn":0}', '{players,0,pos}', '97') where code = '${code}'`)
    const x = (await call(`ladder('roll','${tok[0]}','${code}')`)).state
    const harap = 97 + x.dice === 100 ? 100 : 97 + x.dice < 100 ? 97 + x.dice : 200 - 97 - x.dice
    const tujuan = harap === 98 ? 79 : harap // 98 adalah kepala ular
    pas &&= x.players[0].pos === tujuan && (x.phase === 'end') === (x.dice === 3)
  }
  check('ular: kelebihan dari 100 mundur, menang hanya jika pas', pas)
  await db.exec(`update ladder_rooms set state = state || '{"phase":"end","winner":0}' where code = '${code}'`)
  check('ular: main lagi', (await call(`ladder('rematch','${tok[0]}','${code}')`)).state.phase === 'wait')
  check('ular: tabel tertutup', (await as('', 'select * from ladder_rooms', 'anon')).error)

  // lawan komputer: komputer keluar dulu, lalu pemain, room terhapus
  const solo = (await call(`ladder('create','${tok[2]}',null,'Kamu')`)).code
  await call(`ladder('join','${tok[3]}','${solo}','Komputer 1')`)
  await call(`ladder('start','${tok[2]}','${solo}')`)
  await call(`ladder('leave','${tok[3]}','${solo}')`)
  await call(`ladder('leave','${tok[2]}','${solo}')`)
  check('ular: room lawan komputer terhapus', (await db.query(`select 1 from ladder_rooms where code = '${solo}'`)).rows.length === 0)

  const done = (await call(`ladder('create','${tok[2]}',null,'Kamu')`)).code
  await call(`ladder('join','${tok[3]}','${done}','Komputer 1')`)
  await db.exec(`update ladder_rooms set state = state || '{"phase":"end","winner":0}' where code = '${done}'`)
  await call(`ladder('leave','${tok[3]}','${done}')`)
  await call(`ladder('leave','${tok[2]}','${done}')`)
  check('ular: room selesai juga terhapus', (await db.query(`select 1 from ladder_rooms where code = '${done}'`)).rows.length === 0)

  const tc = (await admin(`tournament('create')`)).code
  check('ular: admin memilih game', (await admin(`tournament_game('${tc}','ular')`)).ok)
  for (let i = 0; i < 5; i++) await call(`tournament('join','${tc}','${tok[i]}','P${i}')`)
  let v = await admin(`tournament('next','${tc}')`)
  check('ular: 5 pemain jadi 2 sesi', v.data.matches.length === 2 && Object.keys(v.rooms).length === 2)
  const m = v.data.matches[0]
  await admin(`tournament_control('${tc}','pause')`)
  check('ular: status jeda terkirim', (await call(`ladder('state','${tok[m.ids[0]]}','${m.room}')`)).block === 'paused')
  check('ular: dijeda', (await call(`ladder('roll','${tok[m.ids[0]]}','${m.room}')`)).error === 'paused')
  await admin(`tournament_control('${tc}','resume')`)
  await call(`ladder('leave','${tok[m.ids[0]]}','${m.room}')`)
  if (m.ids.length === 3) await call(`ladder('leave','${tok[m.ids[1]]}','${m.room}')`)
  v = await admin(`tournament('state','${tc}')`)
  check('ular: sisa satu pemain menang', v.data.matches[0].winner === m.ids[m.ids.length - 1])
  v = await admin(`tournament('end','${tc}',null,'${v.data.matches[1].room}')`)
  check('ular: akhiri sesi oleh admin', v.data.matches[1].winner !== null)
  v = await admin(`tournament('next','${tc}')`)
  v = await admin(`tournament('win','${tc}',null,'0:${v.data.matches[0].ids[1]}')`)
  const tb = (await admin(`tournament('create')`)).code
  await admin(`tournament_game('${tb}','ular')`)
  for (let i = 0; i < 2; i++) await call(`tournament('join','${tb}','${tok[i]}','P${i}')`)
  const vb = await admin(`tournament('next','${tb}')`)
  await admin(`tournament_control('${tb}','cancel','uji')`)
  check('ular: batal terkirim', (await call(`ladder('state','${tok[0]}','${vb.data.matches[0].room}')`)).block === 'ended')
  check('ular: juara tercatat', v.data.status === 'done' && v.data.champion === v.data.matches[0].winner)
}

// Hotel (048): level 5-8, sewa x3
{
  const call = async (q) => (await as('', `select ${q} r`, 'anon')).rows[0].r
  const t = [1, 2].map((i) => `4900000${i}-0000-0000-0000-000000000000`)
  const c = (await call(`monopoly('create','${t[0]}',null,'A')`)).code
  await call(`monopoly('join','${t[1]}','${c}','B')`)
  await call(`monopoly('start','${t[0]}','${c}')`)
  const coba = async (pemilik, level) => {
    for (let i = 0; i < 60; i++) {
      const owner = {}, lv = {}
      for (let k = 1; k < 39; k++) if (![4, 7, 10, 17, 20, 24, 27, 30, 35].includes(k)) { owner[k] = pemilik; lv[k] = level }
      await db.query(`update monopoly_rooms set state = state || $1::jsonb || jsonb_build_object('players', jsonb_build_array(
        (state->'players'->0) || '{"pos":0,"money":100000,"jail":false}', (state->'players'->1) || '{"money":100000}')) where code = '${c}'`,
        [JSON.stringify({ phase: 'roll', turn: 0, owner, level: lv })])
      const s = (await call(`monopoly('roll','${t[0]}','${c}')`)).state
      const pos = s.players[0].pos
      if (owner[pos] !== undefined) return { s, pos }
    }
  }
  let r = await coba(0, 4)
  check('hotel: level 4 naik jadi hotel', r.s.level[r.pos] === 5 && r.s.msg.includes('rumah diganti hotel'))
  r = await coba(0, 8)
  check('kota: level 8 naik jadi kota', r.s.level[r.pos] === 9 && r.s.msg.includes('hotel diganti kota'))
  r = await coba(0, 9)
  check('kota: bertambah', r.s.level[r.pos] === 10 && r.s.msg.includes('kota bertambah jadi 2'))
  r = await coba(0, 12)
  check('kota: maksimal level 12', r.s.level[r.pos] === 12)
  r = await coba(1, 9)
  check('kota: sewa tetap 3500, wilayah lengkap tidak menggandakan', r.s.msg.endsWith('bayar sewa 3500') && !r.s.msg.includes('wilayah'))
  r = await coba(1, 12)
  check('kota: sewa level 12 = 5000', r.s.msg.endsWith('bayar sewa 5000'))
  r = await coba(1, 5)
  const dasar = Math.floor((60 + r.pos * 10) / 4)
  check('hotel: sewa dikali 3', r.s.msg.includes(`bayar sewa ${dasar * 5 * 3 * 2}`))
  r = await coba(1, 4)
  check('hotel: sewa rumah tidak dikali 3', r.s.msg.includes(`bayar sewa ${Math.floor((60 + r.pos * 10) / 4) * 4 * 2}`))
}

// Klaim hadiah juara (050)
{
  const call = async (q) => (await as(A, `select ${q} r`)).rows[0].r
  const guest = async (q) => (await as('', `select ${q} r`, 'anon')).rows[0].r
  const tok = ['7a', '8b'].map((c) => `${c.repeat(4)}-0000-0000-0000-000000000000`)
  const baru = async () => {
    const tc = (await call(`tournament('create')`)).code
    for (const [i, t] of tok.entries()) await guest(`tournament('join','${tc}','${t}','Juara${i}')`)
    return tc
  }
  let tc = await baru()
  check('hadiah: tamu tidak bisa mengatur', !!(await as('', `select tournament_prize('${tc}',100,'x',24)`, 'anon')).error)
  check('hadiah: nilai salah ditolak', (await call(`tournament_prize('${tc}',-5,'x',24)`)).error === 'prize')
  await call(`tournament_prize('${tc}',100,'satu akun',24)`)
  await call(`tournament('next','${tc}')`)
  check('klaim: belum ada sebelum juara', (await guest(`prize_claim('${tc}','${tok[0]}')`)).error === 'none')
  await call(`tournament('win','${tc}',null,'0:0')`)
  let c = await guest(`prize_claim('${tc}','${tok[0]}')`)
  check('klaim: juara melihat hadiahnya', c.robux === 100 && c.roblox === null && c.claim_code.length === 6)
  check('klaim: yang kalah tidak dapat', (await guest(`prize_claim('${tc}','${tok[1]}','Budi123',true)`)).error === 'none')
  check('klaim: wajib setuju', (await guest(`prize_claim('${tc}','${tok[0]}','Budi123',false)`)).error === 'agree')
  check('klaim: username salah ditolak', (await guest(`prize_claim('${tc}','${tok[0]}','a b',true)`)).error === 'username' && (await guest(`prize_claim('${tc}','${tok[0]}','_abc',true)`)).error === 'username')
  check('klaim: username tersimpan', (await guest(`prize_claim('${tc}','${tok[0]}','Budi_123',true)`)).roblox === 'Budi_123')
  check('hadiah: terkunci setelah diisi', (await call(`tournament_prize('${tc}',5,'x',24)`)).error === 'cannot')
  let row = (await call('prize_list()')).find((x) => x.code === tc)
  check('klaim: admin melihat username', row.roblox === 'Budi_123' && row.player === 'Juara0')
  check('klaim: tamu tidak bisa membaca daftar atau tabel', !!(await as('', 'select prize_list()', 'anon')).error && !!(await as('', 'select * from prize_claims', 'anon')).error)
  check('klaim: akun lain tidak melihat', (await as(B, 'select prize_list() r')).rows[0].r.every((x) => x.code !== tc))
  await db.exec(`delete from tournaments where code = '${tc}'`)
  check('klaim: tetap ada setelah turnamen dihapus', (await guest(`prize_claim('${tc}','${tok[0]}')`)).roblox === 'Budi_123')
  await call(`prize_mark('${row.id}', true)`)
  check('klaim: setelah dikirim tidak bisa diganti', (await guest(`prize_claim('${tc}','${tok[0]}','Lain99',true)`)).error === 'sent')

  tc = await baru()
  await call(`tournament('next','${tc}')`); await call(`tournament('win','${tc}',null,'0:1')`)
  await call(`tournament_prize('${tc}',50,'',1)`)
  check('klaim: hadiah diatur sesudah juara', (await guest(`prize_claim('${tc}','${tok[1]}')`)).robux === 50)
  await db.exec(`update prize_claims set deadline = now() - interval '1 minute' where tour_code = '${tc}'`)
  check('klaim: lewat batas ditolak', (await guest(`prize_claim('${tc}','${tok[1]}','Budi123',true)`)).error === 'expired')
  await call(`tournament_control('${tc}','cancel')`)
  check('klaim: turnamen dibatalkan menghapus klaim', (await guest(`prize_claim('${tc}','${tok[1]}')`)).error === 'none')
}

// Simulasi juara (051)
{
  const sim = async (args) => (await as(A, `select tournament_simulate(${args}) r`)).rows[0].r
  check('simulasi: tamu ditolak', !!(await as('', 'select tournament_simulate(1)', 'anon')).error)
  check('simulasi: robux salah ditolak', (await sim('0')).error === 'prize')
  const r = await sim('5')
  const c = (await as('', `select prize_claim('${r.code}','${r.token}','Uji_123',true) r`, 'anon')).rows[0].r
  check('simulasi: juara bisa klaim', c.roblox === 'Uji_123' && c.robux === 5)
  await sim('1, true')
  check('simulasi: terhapus bersih', (await db.query(`select 1 from prize_claims where player = 'SIMULASI Juara' union all select 1 from tournaments where data ? 'sim'`)).rows.length === 0)
}

// Acara Kota (052)
{
  const ev = async (s, pos) => (await db.query(`select monopoly_event('${s}'::jsonb, ${pos}) r`)).rows[0].r
  const st = '{"round":3,"event":{"type":"banjir","cells":[1,2,3],"from":3,"to":4}}'
  check('acara: berlaku di wilayah', (await ev(st, 2)) === 'banjir')
  check('acara: tidak berlaku di luar wilayah/putaran', (await ev(st, 5)) === null && (await ev(st.replace('"round":3', '"round":5'), 2)) === null)
  check('acara: tamu ditolak', !!(await as('', "select tournament_event('AAAAAA','banjir',0,1)", 'anon')).error)
  await db.query(`insert into monopoly_rooms (code, tokens, state) values ('EVTEST', array[gen_random_uuid()], '{"round":2,"phase":"roll"}')`)
  await db.query(`insert into tournaments (code, owner, tokens, data) values ('EVTOUR', '${A}', '{}', '{"status":"run","matches":[{"room":"EVTEST","winner":null}]}')`)
  const r = (await as(A, "select tournament_event('EVTOUR','festival',0,3) r")).rows[0].r
  const e = (await db.query(`select state->'event' e from monopoly_rooms where code='EVTEST'`)).rows[0].e
  check('acara: admin mengirim ke sesi berjalan', r.rooms === 1 && e.from === 3 && e.to === 5)
  await db.query(`delete from monopoly_rooms where code='EVTEST'`); await db.query(`delete from tournaments where code='EVTOUR'`)
}

// Lelang (053)
{
  const tok = '11111111-1111-1111-1111-111111111111'
  await db.query(`insert into monopoly_rooms (code, tokens, state) values ('LELANG', array['${tok}'::uuid, gen_random_uuid()], '{"round":1,"turn":0,"phase":"roll","owner":{},"players":[{"name":"A","money":500,"out":false,"pos":0,"jail":false},{"name":"B","money":500,"out":false,"pos":0,"jail":false}]}')`)
  await db.query(`insert into tournaments (code, owner, tokens, data) values ('LLTOUR', '${A}', '{}', '{"status":"run","matches":[{"room":"LELANG","winner":null}]}')`)
  const r = (await as(A, "select tournament_auction('LLTOUR',0,10,50,true) r")).rows[0].r
  const get = async () => (await db.query(`select state from monopoly_rooms where code='LELANG'`)).rows[0].state
  const bid = async (x) => (await as('', `select monopoly_auction('LELANG','${tok}'${x}) r`, 'anon')).rows[0].r
  check('lelang: kejutan dibuka', r.rooms === 1 && (await get()).phase === 'auction')
  check('lelang: tawar masuk', (await bid(',0')).ok === true && (await get()).auction.by === 0)
  check('lelang: belum bisa ditutup', (await bid('')).error === 'wait')
  const { pos, bid: harga } = (await get()).auction
  await db.query(`update monopoly_rooms set state = jsonb_set(state,'{auction,until}','0') where code='LELANG'`)
  await bid('')
  const s = await get()
  check('lelang: pemenang membayar dan giliran tetap', s.owner[pos] === 0 && s.players[0].money === 500 - harga && s.phase === 'roll' && s.turn === 0)
  await as(A, "select tournament_auction('LLTOUR',3,20,100)")
  await db.query(`update monopoly_rooms set state = state || '{"phase":"roll"}' where code='LELANG'`)
  await as(A, "select tournament_auction('LLTOUR',0,10,10,true)")
  const cfg = (await as(A, "select tournament_auction('LLTOUR',null,15,50) r")).rows[0].r.cfg
  check('lelang: kejutan tidak menimpa pengaturan', cfg.every === 3 && cfg.secs === 20 && cfg.pct === 100)
  await db.query(`update monopoly_rooms set state = jsonb_set(state,'{auction,until}','0') || '{"paused":1}' where code='LELANG'`)
  await db.query(`update monopoly_rooms set state = state - 'paused' where code='LELANG'`)
  check('lelang: masih bisa ditawar setelah jeda', (await bid(',0')).ok === true)
  // lewati pembelian -> lelang -> selesai -> giliran pindah
  await db.query(`update monopoly_rooms set state = (state - 'auction') || '{"phase":"buy","turn":0,"owner":{}}' || jsonb_build_object('players', jsonb_set(state->'players','{0,pos}','1')) where code='LELANG'`)
  const sk = (await as('', `select monopoly('skip','${tok}','LELANG') r`, 'anon')).rows[0].r
  check('lelang: Lewati tidak lagi membuka lelang', sk.state?.phase === 'roll' && sk.state.turn === 1)
  await db.query(`delete from monopoly_rooms where code='LELANG'`); await db.query(`delete from tournaments where code='LLTOUR'`)
}

// Jual otomatis dan perbaikan lelang (054)
{
  const tok = '22222222-2222-2222-2222-222222222222'
  const state = async () => (await db.query(`select state from monopoly_rooms where code='JUALAA'`)).rows[0].state
  await db.query(`insert into monopoly_rooms (code, tokens, state, updated_at) values ('JUALAA', array['${tok}'::uuid, gen_random_uuid()], '{"round":1,"turn":0,"phase":"sell","msg":"x","owner":{"1":0,"3":0,"9":0},"players":[{"name":"A","money":-50,"out":false,"pos":9,"jail":false},{"name":"B","money":500,"out":false,"pos":0,"jail":false}]}', now())`)
  const auto = () => as('', `select monopoly('auto','${tok}','JUALAA')`, 'anon')
  await auto()
  check('jual otomatis: belum 20 detik', (await state()).phase === 'sell')
  await db.query(`update monopoly_rooms set updated_at = now() - interval '21 seconds' where code='JUALAA'`)
  await auto()
  const s = await state()
  check('jual otomatis: termurah sampai lunas, giliran lanjut', s.players[0].money === -50 + 35 + 45 && !s.owner['1'] && !s.owner['3'] && s.owner['9'] === 0 && s.turn === 1)
  await db.query(`update monopoly_rooms set state = state || '{"phase":"auction","paused":1,"auction":{"secs":10,"until":0}}' where code='JUALAA'`)
  await db.query(`update monopoly_rooms set state = state - 'paused' where code='JUALAA'`)
  check('lelang: waktu penuh lagi setelah jeda', (await state()).auction.until > Date.now() / 1000 + 5)
  await db.query(`insert into tournaments (code, owner, tokens, data) values ('CFGTOU', '${A}', '{}', '{"status":"run","matches":[]}')`)
  const cfg = async (x) => (await as(A, `select tournament_auction('CFGTOU',${x}) r`)).rows[0].r
  await cfg('3,10,50'); await cfg('0,15,50,true')
  check('lelang: kejutan tidak mematikan lelang otomatis', (await cfg('null,15,50')).cfg.every === 3)
  await db.query(`delete from monopoly_rooms where code='JUALAA'`); await db.query(`delete from tournaments where code='CFGTOU'`)
}

// Lelang berkala (055)
{
  const get = async () => (await db.query(`select state from monopoly_rooms where code='BERKAL'`)).rows[0].state
  await db.query(`insert into monopoly_rooms (code, tokens, state) values ('BERKAL', array[gen_random_uuid()], '{"turn":0,"phase":"roll","owner":{},"msg":"m"}')`)
  await db.query(`insert into tournaments (code, owner, tokens, data) values ('BKTOUR', '${A}', '{}', '{"status":"run","auction":{"every":2,"secs":10,"pct":50,"since":0},"matches":[{"room":"BERKAL","winner":null}]}')`)
  const next = (turn) => db.query(`update monopoly_rooms set state = state || '{"turn":${turn},"phase":"roll"}' where code='BERKAL'`)
  await next(1)
  check('berkala: lelang dibuka setelah jeda lewat', (await get()).phase === 'auction' && (await get()).msg === 'm')
  await next(2)
  check('berkala: tidak muncul lagi sebelum waktunya', (await get()).phase === 'roll')
  await db.query(`delete from monopoly_rooms where code='BERKAL'`); await db.query(`delete from tournaments where code='BKTOUR'`)
}

// Sembunyikan cerita dan favorit (056)
{
  const guest = async (fn) => (await as('', `select ${fn}() r`, 'anon')).rows[0].r
  check('sembunyi: tamu tidak bisa mengatur', !!(await as('', 'select front_visibility(true, true)', 'anon')).error)
  await as(A, 'select front_visibility(true, true)')
  const s = await guest('public_story')
  check('sembunyi: cerita tidak dikirim ke tamu', s.hidden === true && !s.settings && !s.chapters)
  check('sembunyi: favorit kosong untuk tamu', (await guest('public_favorites')).photos.length === 0)
  check('sembunyi: anggota tetap menerima cerita', Array.isArray((await as(A, 'select public_story() r')).rows[0].r.chapters))
  await as(A, 'select front_visibility(false, false)')
  check('sembunyi: tampil lagi', (await guest('public_story')).hidden === false)
}

// Menu /game (057)
{
  const get = async () => (await as('', 'select game_menu() r', 'anon')).rows[0].r
  check('menu: bawaan tampil', (await get()).hide_tour === false)
  check('menu: tamu tidak bisa mengubah', (await as('', 'select game_menu(true) r', 'anon')).rows[0].r.error === 'admin')
  await as(A, 'select game_menu(true)')
  check('menu: admin menyembunyikan', (await get()).hide_tour === true)
  await as(A, 'select game_menu(false)')
}

// Jackpot dan catatan sewa (058)
{
  const get = async () => (await db.query(`select state from monopoly_rooms where code='JACKPT'`)).rows[0].state
  const pl = (n, pos, money) => ({ name: n, pos, money, out: false, jail: false })
  const put = (ps) => db.query(`update monopoly_rooms set state = jsonb_set(state, '{players}', '${JSON.stringify(ps)}') where code='JACKPT'`)
  await db.query(`insert into monopoly_rooms (code, tokens, state) values ('JACKPT', array[gen_random_uuid()], '${JSON.stringify({ turn: 0, phase: 'done', msg: 'm', owner: { 3: 1 }, players: [pl('A', 0, 500), pl('B', 0, 500)] })}')`)
  await db.query(`insert into tournaments (code, owner, tokens, data) values ('JPTOUR', '${A}', '{}', '{"status":"run","matches":[{"room":"JACKPT","winner":null}]}')`)
  check('jackpot: tamu ditolak', !!(await as('', "select tournament_jackpot('JPTOUR', true)", 'anon')).error)
  await as(A, "select tournament_jackpot('JPTOUR', true)")
  await put([pl('A', 4, 400), pl('B', 0, 500)])
  check('jackpot: pajak masuk', (await get()).jackpot === 100)
  await put([pl('A', 20, 400), pl('B', 0, 500)])
  check('jackpot: diambil di Warung', (await get()).players[0].money === 500 && (await get()).jackpot === 0)
  await put([pl('A', 3, 480), pl('B', 0, 520)])
  const st = (await get()).stats
  check('sewa tercatat', st.paid['0'] === 20 && st.got['1'] === 20)
  await db.query(`delete from monopoly_rooms where code='JACKPT'`); await db.query(`delete from tournaments where code='JPTOUR'`)
}

// Jawaban lempar harus sama dengan keadaan tersimpan saat jackpot dimenangkan (059)
{
  const t1 = '11111111-1111-1111-1111-111111111111', t2 = '22222222-2222-2222-2222-222222222222'
  const call = async (a, t, c, n) => (await as('', `select monopoly('${a}','${t}',${c ? `'${c}'` : 'null'},${n ? `'${n}'` : 'null'}) r`, 'anon')).rows[0].r
  const room = (await call('create', t1, null, 'A')).code
  await call('join', t2, room, 'B'); await call('start', t1, room)
  await db.query(`insert into tournaments (code, owner, tokens, data) values ('JPRESP', '${A}', '{}', '${JSON.stringify({ status: 'run', jackpot: true, matches: [{ room, winner: null }] })}')`)
  let same = false, won = false
  for (let i = 0; i < 2000 && !won; i++) {
    await db.query(`update monopoly_rooms set state = state || jsonb_build_object('phase','roll','turn',0,'msg','x${i}') where code='${room}'`)
    await db.query(`update monopoly_rooms set state = jsonb_set(state,'{players,0,pos}','13') where code='${room}'`)
    await db.query(`update monopoly_rooms set state = state || '{"jackpot":300}' where code='${room}'`)
    const res = await call('roll', t1, room)
    if (res.state.players[0].pos !== 20) continue
    won = true
    const poll = await call('state', t1, room)
    same = res.state.msg === poll.state.msg && res.state.players[0].money === poll.state.players[0].money && res.state.msg.includes('menang jackpot')
  }
  check('jackpot: jawaban lempar sama dengan polling', won && same)
  await db.exec(readFileSync('supabase/059_jawaban_jackpot.sql', 'utf8'))
  check('059 aman diulang', true)
  await db.query(`delete from monopoly_rooms where code='${room}'`); await db.query(`delete from tournaments where code='JPRESP'`)
}

// Foto LOVE BLAST (060)
{
  const pick = async (who, id, on) => (await as(who, `select love_photo_pick(${id ? `'${id}'` : 'null'}, ${on}) r`, who ? undefined : 'anon'))
  const photos = async (who) => (await as(who, 'select love_photos() r', who ? undefined : 'anon')).rows[0].r
  const { workspace_id: ws } = (await db.query(`select workspace_id from workspace_members where user_id='${A}'`)).rows[0]
  const jpg = (t) => `data:image/jpeg;base64,${t}`
  const add = async (table, cols, vals) => (await db.query(`insert into ${table} (workspace_id, ${cols}) values ('${ws}', ${vals}) returning id`)).rows[0].id
  await db.query(`delete from favorites where workspace_id = '${ws}'`)
  const fav = []
  for (let i = 0; i < 9; i++) fav.push(await add('favorites', 'thumb, image', `'${jpg('t')}', '${jpg('F' + i)}'`))
  const bab = await add('story_chapters', 'chapter_date, title, image', `'2025-01-01', 'bab foto', '${jpg('BAB')}'`)
  check('love: tamu tidak bisa memilih', !!(await pick('', bab, true)).error)
  await pick(A, bab, true)
  for (const id of fav.slice(0, 7)) await pick(A, id, true)
  check('love: maksimal 8', (await pick(A, fav[7], true)).rows[0].r.error === 'full')
  check('love: tamu menerima 8 foto pilihan', (await photos('')).length === 8)
  await as(A, 'select front_visibility(true, false)')
  check('love: cerita tersembunyi tidak dikirim ke tamu', (await photos('')).length === 7 && !(await photos('')).includes(jpg('BAB')))
  check('love: anggota tetap melihat', (await photos(A)).length === 8)
  await as(A, 'select front_visibility(false, false)')
  await pick(A, fav[0], false)
  check('love: hapus centang', (await photos('')).length === 7)
  await db.query(`delete from story_chapters where id='${bab}'`)
  check('love: bab dihapus, pilihan ikut hilang', (await photos('')).length === 6)
  await db.query(`delete from favorites where id in (${fav.map((i) => `'${i}'`)})`)
  check('love: kosong', (await photos('')).length === 0)
  await db.exec(readFileSync('supabase/060_foto_love_blast.sql', 'utf8'))
  check('060 aman diulang', true)
}

// Foto mobil promosi (061)
{
  const pick = async (who, id, on) => (await as(who, `select promo_photo_pick(${id ? `'${id}'` : 'null'}, ${on}) r`, who ? undefined : 'anon'))
  const photos = async (who) => (await as(who, 'select promo_photos() r', who ? undefined : 'anon')).rows[0].r
  const { workspace_id: ws } = (await db.query(`select workspace_id from workspace_members where user_id='${A}'`)).rows[0]
  const jpg = (t) => `data:image/jpeg;base64,${t}`
  const add = async (table, cols, vals) => (await db.query(`insert into ${table} (workspace_id, ${cols}) values ('${ws}', ${vals}) returning id`)).rows[0].id
  await db.query(`delete from favorites where workspace_id = '${ws}'`)
  const fav = []
  for (let i = 0; i < 5; i++) fav.push(await add('favorites', 'thumb, image', `'${jpg('t')}', '${jpg('F' + i)}'`))
  const bab = await add('story_chapters', 'chapter_date, title, image', `'2025-01-01', 'bab foto', '${jpg('BAB')}'`)
  check('promo: tamu tidak bisa memilih', !!(await pick('', bab, true)).error)
  await pick(A, bab, true)
  for (const id of fav.slice(0, 3)) await pick(A, id, true)
  check('promo: maksimal 4', (await pick(A, fav[3], true)).rows[0].r.error === 'full')
  check('promo: tamu menerima 4 foto pilihan', (await photos('')).length === 4)
  await as(A, 'select front_visibility(true, false)')
  check('promo: cerita tersembunyi tidak dikirim ke tamu', (await photos('')).length === 3 && !(await photos('')).includes(jpg('BAB')))
  check('promo: anggota tetap melihat', (await photos(A)).length === 4)
  await as(A, 'select front_visibility(false, false)')
  await pick(A, fav[0], false)
  check('promo: hapus centang', (await photos('')).length === 3)
  await db.query(`delete from story_chapters where id='${bab}'`)
  check('promo: bab dihapus, pilihan ikut hilang', (await photos('')).length === 2)
  await db.query(`delete from favorites where id in (${fav.map((i) => `'${i}'`)})`)
  check('promo: kosong', (await photos('')).length === 0)
  await db.exec(readFileSync('supabase/061_foto_mobil_promosi.sql', 'utf8'))
  check('061 aman diulang', true)
}

const bad = await db.query(`select proname from pg_proc p where pronamespace='public'::regnamespace and proname not in ('love_photos', 'promo_photos','public_story','public_favorites','public_favorite_image', 'public_access', 'check_access_pin', 'public_chat_list', 'public_chat_send', 'public_chat_report', 'public_chat_name_roll', 'public_chat_name_pick', 'public_chat_online', 'login_gate_status', 'login_gate_fail', 'public_terms', 'chess_room_create', 'chess_room_join', 'chess_room_state', 'chess_room_move', 'chess_room_resign', 'monopoly', 'tournament', 'tournament_lobby', 'tournament_leave', 'monopoly_react', 'ladder', 'prize_claim', 'monopoly_auction', 'game_menu', 'roulette', 'roulette_menu')
  and (has_function_privilege('anon', p.oid, 'execute') or (prosecdef and proconfig is null))`)
check(`fungsi terbuka: ${bad.rows.map((r) => r.proname)}`, bad.rows.length === 0)

console.log(`RLS audit: ${pass} lulus, ${fail} gagal`)
process.exit(fail ? 1 : 0)
