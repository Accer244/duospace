// Uji logika tiket login: node tests/login-pass.mjs (memakai esbuild bawaan Vite untuk memuat .ts).
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const out = join(mkdtempSync(join(tmpdir(), 'lp-')), 'loginPass.mjs')
await build({ entryPoints: ['src/lib/loginPass.ts'], outfile: out, format: 'esm', logLevel: 'error' })
const { grantLoginPass, hasLoginPass, clearLoginPass, PASS_MINUTES } = await import(pathToFileURL(out).href)

let pass = 0, fail = 0
const ok = (c, n) => (c ? pass++ : (fail++, console.log('GAGAL:', n)))
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) } }

const s = mem(), t0 = 1_000_000
ok(!hasLoginPass(t0, s), 'tanpa tiket = tidak lolos')
grantLoginPass(t0, s)
ok(hasLoginPass(t0, s), 'setelah diberi = lolos')
ok(hasLoginPass(t0 + (PASS_MINUTES * 60_000 - 1), s), 'sebelum kedaluwarsa = lolos')
ok(!hasLoginPass(t0 + PASS_MINUTES * 60_000, s), 'tepat kedaluwarsa = tidak lolos')
clearLoginPass(s)
ok(!hasLoginPass(t0, s), 'setelah dihapus = tidak lolos')
s.setItem('duospace-login-pass', 'abc')
ok(!hasLoginPass(t0, s), 'isi rusak = tidak lolos')
s.setItem('duospace-login-pass', '')
ok(!hasLoginPass(t0, s), 'isi kosong = tidak lolos')
ok(!hasLoginPass(t0, null), 'penyimpanan tidak ada = tidak lolos')
const bad = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
ok(!hasLoginPass(t0, bad), 'penyimpanan diblokir (baca) = tidak lolos, tanpa error')
grantLoginPass(t0, bad); clearLoginPass(bad)
ok(true, 'penyimpanan diblokir (tulis/hapus) tidak melempar error')

console.log(`login-pass: ${pass}/${pass + fail}`)
process.exit(fail ? 1 : 0)
