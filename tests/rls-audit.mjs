// Audit RLS lokal: jalankan semua migrasi di PGlite dengan skema auth tiruan.
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'

const db = new PGlite()
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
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

const bad = await db.query(`select proname from pg_proc p where pronamespace='public'::regnamespace
  and (has_function_privilege('anon', p.oid, 'execute') or (prosecdef and proconfig is null))`)
check(`fungsi terbuka: ${bad.rows.map((r) => r.proname)}`, bad.rows.length === 0)

console.log(`RLS audit: ${pass} lulus, ${fail} gagal`)
process.exit(fail ? 1 : 0)
