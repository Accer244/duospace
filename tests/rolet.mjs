// Uji putaran rolet bersama di PGlite (auth tiruan).
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('uji.uid', true), '')::uuid $$;
create table public.workspace_members (user_id uuid);
insert into public.workspace_members values ('00000000-0000-0000-0000-000000000001');`)
for (const f of ['062_rolet', '063_rolet_putaran_admin', '064_rolet_menu', '065_rolet_kode_baru']) await db.exec(readFileSync(`supabase/${f}.sql`, 'utf8'))
const panggil = async (admin, aksi, code, token, arg) => {
  await db.query(`select set_config('uji.uid', $1, false)`, [admin ? '00000000-0000-0000-0000-000000000001' : ''])
  return (await db.query('select public.roulette($1,$2,$3,$4) r', [aksi, code, token, arg ? JSON.stringify(arg) : null])).rows[0].r
}
const T = '00000000-0000-0000-0000-0000000000aa'
let { code } = await panggil(true, 'create')
const menu = async () => (await db.query('select public.roulette_menu() m')).rows[0].m
assert.equal(await menu(), false)
assert.equal((await panggil(true, 'spin', code)).error, 'closed')
const lama = code
code = (await panggil(true, 'open', code, null, { open: true })).code
assert.notEqual(code, lama)
assert.equal((await panggil(false, 'state', lama, T)).error, 'not_found')
assert.equal(await menu(), true)
await panggil(false, 'join', code, T, { name: 'Ray' })
assert.equal((await panggil(true, 'spin', code)).error, 'nobet')
assert.equal((await panggil(false, 'bet', code, T, { red: 100 })).ready, 1)
assert.equal((await panggil(false, 'spin', code, T)).error, 'admin')
const s = await panggil(true, 'spin', code)
assert.equal(s.round, 1)
const me = (await panggil(false, 'state', code, T)).me
assert.equal(me.chips, 900 + me.win)
assert.equal(me.bet, null)
assert.equal((await panggil(false, 'bet', code, T, { red: 10 })).error, 'spinning')
assert.equal((await panggil(true, 'spin', code)).error, 'spinning')
assert.equal((await panggil(true, 'open', code, null, { open: false })).error, 'spinning')
await db.exec('update public.roulette_tables set spun_at = null')
const tutup = await panggil(true, 'open', code, null, { open: false })
assert.notEqual(tutup.code, code)
assert.equal(tutup.players.length, 0)
assert.equal((await panggil(false, 'state', code, T)).error, 'not_found')
console.log('rolet: lulus')
