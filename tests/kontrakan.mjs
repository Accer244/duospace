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
assert.equal(K.taruh(u, 0, 'meja', 25), u)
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

// Calon menunggu di pos, melihat-lihat, memilih petak yang cocok, lalu diterima.
u = K.maju(u, K.JEDA_CALON, acak)
assert.ok(u.calon)
assert.equal(K.terima(u), u)
u = K.selesaiLihat(K.persilakan(u))
assert.equal(u.calon.pilih, 0)
u = K.terima(u)
assert.equal(u.petak[0].penghuni.jenis, 'mahasiswa')
assert.equal(u.calon, null)
const modal = u.uang
u = K.maju(u, K.HARI * 2, acak)
assert.equal(u.petak[0].penghuni.tagihan, 0)
u = K.maju(u, K.HARI, acak)
assert.equal(u.uang, modal)
assert.equal(u.petak[0].penghuni.tagihan, K.sewa(u.petak[0]))
assert.equal(K.tagih(u, 0).uang, modal + K.sewa(u.petak[0]))
assert.equal(K.tolak(K.maju(u, K.JEDA_CALON, acak)).calon, null)

// Petak tanpa satu pun keinginan: calon pulang.
const pulang = K.selesaiLihat(K.persilakan(K.maju(K.awal(), K.JEDA_CALON, acak)))
assert.equal(pulang.calon, null)
assert.equal(pulang.kabar.length, 1)

// Betah tinggi: menikah lalu punya anak; sewa naik.
const lajang = K.sewa(u.petak[0])
let n = K.maju(u, K.HARI, acak)
assert.ok(K.menikah(n.petak[0].penghuni))
assert.equal(K.sewa(n.petak[0]), lajang + 100_000)
n = K.maju(n, K.HARI * 4, acak)
assert.notEqual(n.petak[0].penghuni.hamil, undefined)
n = K.maju(n, K.HARI * 3, acak)
assert.equal(n.petak[0].penghuni.anak, true)
// jodoh selalu lawan jenis
for (const p of Object.values(K.PENYEWA).slice(0, 3))
  for (const nama of p.nama)
    for (let i = 0; i < 6; i++) assert.equal(K.perempuan(K.jodohUntuk(nama, i)) || K.JODOH_WANITA.includes(K.jodohUntuk(nama, i)), !K.perempuan(nama))

// Keinginan tidak terpenuhi: betah habis lalu pindah.
let v = { ...K.awal() }
v.petak = v.petak.map((p, i) => (i === 1 ? { ...p, penghuni: { jenis: 'ojol', nama: 'Bang Udin', betah: 70, lama: 0, tagihan: 0 } } : p))
v = K.maju(v, K.HARI * 10, acak)
assert.equal(v.petak[1].penghuni, null)

// Simpanan 4x4 lama dipindah ke 5x5.
const lama = { ...K.awal(), petak: K.awal().petak.map(() => ({ isi: Array.from({ length: 16 }, (_, i) => (i === 5 ? 'kasur' : null)), penghuni: null })) }
assert.equal(K.baca(JSON.stringify(lama)).petak[0].isi.indexOf('kasur'), 6)

// Buka petak sampai maksimal 9.
let w = { ...K.awal(), uang: 100_000_000 }
for (let i = 0; i < 20; i++) w = K.bukaPetak(w)
assert.equal(w.petak.length, 12)
assert.equal(K.bukaPetak(K.awal()).petak.length, 4)
assert.equal(K.bukaPetak({ ...K.awal(), uang: 0 }).petak.length, 3)

// Simpanan: utuh dibaca, rusak kembali ke awal.
assert.deepEqual(K.baca(JSON.stringify(u)), u)
for (const rusak of [null, '', 'xx', '{}', '{"uang":"1"}', JSON.stringify({ ...u, petak: [{}] }), JSON.stringify({ ...u, petak: [null, null, null] })])
  assert.deepEqual(K.baca(rusak), K.awal())
// Orang berjalan: calon datang dari jalan, masuk saat diterima, pergi saat keluar.
const jl = ts.transpileModule(readFileSync('src/components/kontrakan/denah.ts', 'utf8') + readFileSync('src/components/kontrakan/jalan.ts', 'utf8').replace(/^import .*denah'$/m, ''), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const J = await import('data:text/javascript,' + encodeURIComponent(jl))
let s = K.maju(K.taruh(K.awal(), 1, 'kasur', 0), K.JEDA_CALON, acak)
const wg = J.kosongWarga(s)
let t = 0
let selesai = false
const jalankan = (keadaan) => { for (let i = 0; i < 600; i++) selesai = J.gerakkan(wg, keadaan, (t += 0.1), () => 0.5) }
J.gerakkan(wg, s, t, acak)
assert.ok(wg.calon.x < 0)
jalankan(s)
assert.deepEqual([wg.calon.x, wg.calon.y], [10.4, 32.4])
s = K.persilakan(s)
J.gerakkan(wg, s, (t += 0.1), acak)
assert.ok(wg.calon.rute.some(([x, y]) => x === 9.5 && y === 26.9))
jalankan(s)
assert.equal(selesai, true)
s = K.selesaiLihat(s)
assert.equal(s.calon.pilih, 1)
jalankan(s)
assert.deepEqual([wg.calon.x, wg.calon.y], [9.5, 26.9])
const masuk = { ...K.terima(s), detik: 0 }
jalankan(masuk)
assert.equal(wg.calon, null)
const o = wg.keluarga[1][0]
assert.ok(o.x > 7 && o.x < 12 && o.y > 21 && o.y < 26)
// malam: tidur di kasur (petak uji punya kasur), pagi bangun
jalankan({ ...masuk, detik: 110 })
assert.equal(o.tidur, true)
jalankan({ ...masuk, detik: 12 })
assert.equal(o.tidur, false)
// jam kerja: keluar lalu pulang
jalankan({ ...masuk, detik: 30 })
assert.ok(J.diLuar(o))
jalankan({ ...masuk, detik: 100 })
assert.ok(!J.diLuar(o) && o.y < 26)
J.gerakkan(wg, K.awal(), (t += 0.1), acak)
assert.equal(wg.pergi.length, 1)
jalankan(K.awal())
assert.equal(wg.pergi.length, 0)
// Kerusakan: muncul acak, menurunkan betah, hilang setelah diperbaiki.
const isiSatu = () => {
  let z = K.taruh(K.awal(), 0, 'kasur', 0)
  z.petak = z.petak.map((p, i) => (i ? p : { ...p, penghuni: { jenis: 'ojol', nama: 'Bang Udin', betah: 70, lama: 0, tagihan: 0 } }))
  return z
}
let r5 = K.maju(isiSatu(), K.HARI, () => 0.95)
assert.equal(r5.petak[0].rusak, 'air')
const betah = r5.petak[0].penghuni.betah
assert.equal(K.maju(r5, K.HARI, () => 0).petak[0].penghuni.betah, betah - 18)
assert.equal(K.perbaiki({ ...r5, uang: 0 }, 0).petak[0].rusak, 'air')
const beres = K.perbaiki(r5, 0)
assert.equal(beres.uang, r5.uang - 80_000)
assert.equal(beres.petak[0].rusak, undefined)

// Listrik: datang tiap 4 hari, dibayar manual; lewat tenggang = diputus dan betah turun.
let l = K.maju(isiSatu(), K.HARI * 4, () => 0)
assert.equal(l.listrik, 30_000)
assert.equal(K.diputus(l), false)
assert.equal(K.diputus(K.maju(l, K.HARI * 3, () => 0)), true)
assert.equal(K.bayarListrik({ ...l, uang: 10 }).listrik, 30_000)
assert.equal(K.bayarListrik(l).uang, l.uang - 30_000)
assert.equal(K.bayarListrik(l).listrik, 0)
assert.deepEqual(K.baca(JSON.stringify(r5)).petak[0].rusak, 'air')

// Warung: dibeli sekali, kas terkumpul tiap hari, diambil manual.
let wr = K.bukaWarung({ ...isiSatu(), uang: 3_000_000 })
assert.equal(wr.uang, 1_000_000)
assert.equal(K.bukaWarung(wr), wr)
wr = K.maju(wr, K.HARI, () => 0)
assert.equal(wr.kas, 15_000)
assert.equal(K.ambilKas(wr).uang, wr.uang + 15_000)

// Sembako sekali sehari; permintaan yang dipenuhi memberi tip.
const sb = K.sembako(isiSatu(), 0)
assert.equal(sb.petak[0].penghuni.betah, 78)
assert.equal(K.sembako(sb, 0), sb)
const minta = isiSatu()
minta.petak[0].penghuni.minta = 'tv'
const dapat = K.taruh(minta, 0, 'tv', 3)
assert.equal(dapat.uang, minta.uang - 500_000 + 100_000)
assert.equal(dapat.petak[0].penghuni.minta, undefined)

// Kejadian kampung dan kode cadangan.
assert.deepEqual([5, 10, 15, 16].map(K.kejadian), ['arisan', 'lomba', 'banjir', null])
assert.deepEqual(K.dariKode(K.keKode(wr)), JSON.parse(JSON.stringify(wr)))
for (const rusak of ['', 'bukan kode', btoa('{}')]) assert.equal(K.dariKode(rusak), null)

// Bug: penghuni yang pindah saat tidur harus terlihat berjalan pergi (dalam keadaan bangun).
const t1 = { ...K.awal() }
t1.petak = t1.petak.map((p, i) => (i ? p : { ...K.taruh(K.awal(), 0, 'kasur', 0).petak[0], penghuni: { jenis: 'ojol', nama: 'Bang Udin', betah: 70, lama: 0, tagihan: 0 } }))
const w1 = J.kosongWarga(t1)
let t2 = 0
for (let i = 0; i < 300; i++) J.gerakkan(w1, { ...t1, detik: 110 }, (t2 += 0.1), () => 0.5)
assert.equal(w1.keluarga[0][0].tidur, true)
J.gerakkan(w1, K.awal(), (t2 += 0.1), () => 0.5)
assert.equal(w1.pergi[0].tidur, false)

// Bug: petak berperabot di urutan ke-5 atau lebih harus ikut dilihat calon.
let t3 = { ...K.awal(), uang: 20_000_000 }
for (let i = 0; i < 4; i++) t3 = K.bukaPetak(t3)
t3 = K.persilakan(K.maju(K.taruh(t3, 5, 'kasur', 0), K.JEDA_CALON, () => 0))
const w3 = J.kosongWarga(t3)
J.gerakkan(w3, t3, 1, () => 0.5)
assert.ok(w3.calon.rute.some(([x, y]) => x === 16.5 && y === 19.9))

// Banjir: air naik lalu surut; penghuni tidak berangkat dan tidak tidur.
assert.equal(K.tinggiAir({ ...t1, hari: 14, detik: 60 }), 0)
assert.equal(K.tinggiAir({ ...t1, hari: 15, detik: 60 }), 0.5)
assert.ok(K.tinggiAir({ ...t1, hari: 15, detik: 0 }) < 0.1 && K.tinggiAir({ ...t1, hari: 15, detik: 119 }) < 0.1)
for (const detik of [30, 110]) {
  const w4 = J.kosongWarga(t1)
  let t4 = 0
  for (let i = 0; i < 300; i++) J.gerakkan(w4, { ...t1, hari: 15, detik }, (t4 += 0.1), () => 0.5)
  assert.equal(w4.keluarga[0][0].keluar, false)
  assert.equal(w4.keluarga[0][0].tidur, false)
}

console.log('kontrakan: semua tes lulus')
