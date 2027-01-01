import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import ts from 'typescript'
const js = ts.transpileModule(readFileSync('src/components/kontrakan/engine.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const K = await import('data:text/javascript,' + encodeURIComponent(js))
const acak = () => 0

const a = K.awal()
assert.equal(a.uang, 1_500_000)
assert.equal(a.petak.length, 3)

// Taruh: uang berkurang; ubin terisi, di luar petak, atau uang kurang ditolak.
let u = K.taruh(a, 0, 'kasur', 0)
assert.equal(u.uang, 1_200_000)
assert.equal(K.taruh(u, 0, 'meja', 0), u)
assert.equal(K.taruh(u, 0, 'meja', 16), u)
assert.equal(K.taruh({ ...u, uang: 10 }, 0, 'meja', 1).uang, 10)
u = K.pindah(u, 0, 0, 5)
assert.equal(u.petak[0].isi[5], 'kasur')
assert.equal(K.jual(u, 0, 5).uang, 1_350_000)

// Putar: 4 arah, ikut pindah; simpanan lama tanpa arah tetap sah.
let r = K.taruh(a, 0, 'lemari', 0, 1)
assert.equal(K.arahUbin(r.petak[0], 0), 1)
for (let i = 0; i < 4; i++) r = K.putar(r, 0, 0)
assert.equal(K.arahUbin(r.petak[0], 0), 1)
assert.equal(K.arahUbin(K.pindah(r, 0, 0, 3).petak[0], 3), 1)
assert.equal(K.putar(a, 0, 0), a)
assert.equal(K.baca(JSON.stringify(a)).petak.length, 3)

// Kombinasi tercatat.
u = K.taruh(K.taruh(u, 0, 'meja', 1), 0, 'lampu', 2)
assert.deepEqual(K.kombinasi(u.petak[0]).map((k) => k.nama), ['Pojok Belajar'])
assert.deepEqual(u.temuan, ['Pojok Belajar'])

// Calon datang, diterima; sewa hanya masuk lewat tagih, tiap 5 hari.
u = K.maju(u, K.JEDA_CALON, acak)
assert.ok(u.calon)
u = K.terima(u, 0)
assert.equal(u.petak[0].penghuni.jenis, 'mahasiswa')
assert.equal(u.calon, null)
const modal = u.uang
u = K.maju(u, K.HARI * 4, acak)
assert.equal(u.petak[0].penghuni.tagihan, 0)
u = K.maju(u, K.HARI, acak)
assert.equal(u.uang, modal)
assert.equal(u.petak[0].penghuni.tagihan, K.sewa(u.petak[0]))
assert.equal(K.tagih(u, 0).uang, modal + K.sewa(u.petak[0]))

// Petak terisi tidak bisa ditempati lagi; tolak menghapus calon.
const c = K.maju(u, K.JEDA_CALON, acak)
assert.equal(K.terima(c, 0), c)
assert.equal(K.tolak(c).calon, null)

// Keinginan tidak terpenuhi: betah habis lalu pindah.
let v = K.terima(K.maju(K.awal(), K.JEDA_CALON, acak), 1)
v = K.maju(v, K.HARI * 10, acak)
assert.equal(v.petak[1].penghuni, null)

// Buka petak sampai maksimal 9.
let w = { ...K.awal(), uang: 100_000_000 }
for (let i = 0; i < 20; i++) w = K.bukaPetak(w)
assert.equal(w.petak.length, 9)
assert.equal(K.bukaPetak(K.awal()).petak.length, 4)
assert.equal(K.bukaPetak({ ...K.awal(), uang: 0 }).petak.length, 3)

// Simpanan: utuh dibaca, rusak kembali ke awal.
assert.deepEqual(K.baca(JSON.stringify(u)), u)
for (const rusak of [null, '', 'xx', '{}', '{"uang":"1"}', JSON.stringify({ ...u, petak: [{}] }), JSON.stringify({ ...u, petak: [null, null, null] })])
  assert.deepEqual(K.baca(rusak), K.awal())
// Orang berjalan: calon datang dari jalan, masuk saat diterima, pergi saat keluar.
const jl = ts.transpileModule(readFileSync('src/components/kontrakan/jalan.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const J = await import('data:text/javascript,' + encodeURIComponent(jl))
const s = K.maju(K.awal(), K.JEDA_CALON, acak)
const wg = J.kosongWarga(s)
let t = 0
const jalankan = (keadaan) => { for (let i = 0; i < 400; i++) J.gerakkan(wg, keadaan, (t += 0.1), () => 0.5) }
J.gerakkan(wg, s, t, acak)
assert.ok(wg.calon.x < 0)
jalankan(s)
assert.deepEqual([wg.calon.x, wg.calon.y], J.depanPetak(0))
const masuk = K.terima(s, 1)
jalankan(masuk)
assert.equal(wg.calon, null)
assert.ok(wg.penghuni[1].x > 5 && wg.penghuni[1].x < 9 && wg.penghuni[1].y < 4)
J.gerakkan(wg, K.awal(), (t += 0.1), acak)
assert.equal(wg.pergi.length, 1)
jalankan(K.awal())
assert.equal(wg.pergi.length, 0)
console.log('kontrakan: semua tes lulus')
