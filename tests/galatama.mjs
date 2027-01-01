import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import ts from 'typescript'
const js = ts.transpileModule(readFileSync('src/components/galatama/karakter.ts', 'utf8') + readFileSync('src/components/galatama/engine.ts', 'utf8').replace(/^import .*karakter'$/m, ''), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const G = await import('data:text/javascript,' + encodeURIComponent(js))
let seed = 5
const acak = () => (seed = (seed * 16807) % 2147483647) / 2147483647

// Tutup: tidak ada yang masuk.
// Awal: hanya lele kecil yang terbuka; sisanya harus dibuka berurutan dengan koin.
assert.equal(G.tebar(G.AWAL, 1), G.AWAL)
assert.equal(G.bukaKunci(G.AWAL), G.AWAL)
const kaya = G.bukaKunci({ ...G.AWAL, koin: 1200 })
assert.equal(kaya.terbuka, 2)
assert.equal(kaya.koin, 200)
let u = G.tebar(G.tebar({ ...G.AWAL, nama_baik: 90, koin: 2000, terbuka: 2 }, 0), 1)
assert.equal(G.total(u.stok), 10)
for (let i = 0; i < 200; i++) u = G.langkah(u, acak)
assert.equal(u.tamu.length, 0)

// Buka: datang, bayar tiket, mancing, timbang, bayar ikan.
u = G.saklar(u)
let maks = 0
for (let i = 0; i < 900; i++) {
  if (G.total(u.stok) < 10) u = G.tebar(u, 0)
  u = G.bayarTimbang(G.mulaiTimbang(G.layaniLoket(G.langkah(u, acak, { timbang: true }), acak)), acak)
  maks = Math.max(maks, u.tamu.length)
  assert.ok(u.koin >= 0 && G.total(u.stok) >= 0)
}
assert.ok(maks > 3, `ramai: ${maks}`)
// Antrean tidak menumpuk terus.
for (const ke of ['antre', 'antre_timbang']) assert.ok(u.tamu.filter((p) => p.ke === ke).length < 10)
assert.ok(u.omzetTiket > 0 && u.omzetIkan > 0, 'ada pemasukan')
for (const n of u.nota) assert.equal(n.bayar, Math.round(n.neto * n.harga))

// Tutup: tidak ada tamu baru, semua keluar, hari bertambah.
u = G.saklar(u)
const akhir = u.nomor
for (let i = 0; i < 300; i++) u = G.langkah(u, acak)
assert.equal(u.nomor, akhir)
assert.equal(u.tamu.length, 0)
assert.ok(u.hari > 1, 'hari berjalan mengikuti jam')
console.log('galatama ok', { maks, koin: u.koin, laporan: u.laporan })

// Koleksi: yang datang tercatat; rarity istimewa tidak dobel; nama mitos dari pemilik.
assert.ok(Object.keys(u.koleksi).length > 5)
assert.equal(Object.values(u.koleksi).reduce((a, b) => a + b, 0), u.nomor)
const mitos = G.KARAKTER.findIndex((k) => k.rarity === 4)
assert.equal(G.KARAKTER[G.undiKarakter([], () => 0.999)].rarity, 4)
assert.equal(G.KARAKTER[G.undiKarakter([mitos, mitos + 1], () => 0.999)].rarity, 0)
console.log('koleksi ok')

// Jam: empat waktu, ganti hari lewat tengah malam.
assert.deepEqual([360, 720, 960, 1200, 120].map(G.waktu), ['Pagi', 'Siang', 'Sore', 'Malam', 'Malam'])
assert.equal(G.jamTeks(485), '08:05')
assert.equal(G.langkah({ ...G.AWAL, menit: 1436 }, acak).hari, 2)
// Bu RT datang hari ke-3 jam 08.00, lalu tiap 2 hari.
let w = { ...G.AWAL, koin: 1000 }, datang = []
for (let i = 0; i < 360 * 7; i++) {
  w = G.langkah(w, acak)
  if (w.rt === 20) { datang.push([w.hari, w.menit]); w = G.izinkanRT(w) }
}
assert.deepEqual(datang, [[3, 480], [5, 480], [7, 480]])
assert.equal(w.koin, 512) // 1000 -> 800 -> 640 -> 512
// 19 detik masih menunggu, detik ke-20 kena 50%.
let x = G.langkah({ ...G.AWAL, koin: 1000, hari: 3, menit: 476 }, acak)
assert.equal(x.rt, 20)
for (let i = 0; i < 19; i++) x = G.langkah(x, acak)
assert.equal(x.rt, 1)
assert.equal(x.koin, 1000)
x = G.langkah(x, acak)
assert.deepEqual([x.rt, x.koin, x.iuran], [0, 500, 50])
assert.equal(G.izinkanRT(x), x)
// Belanja saat ia menunggu tidak mengurangi iuran.
assert.equal(G.izinkanRT({ ...G.AWAL, koin: 300, rt: 5, rtKoin: 1000 }).koin, 100)
console.log('jam dan Bu RT ok')

// 125 karakter: nama beda, tampilan beda, nomor lama tidak bergeser, tidak pernah hadir dobel.
assert.equal(G.KARAKTER.length, 125)
assert.equal(new Set(G.KARAKTER.map((k) => k.nama)).size, 125)
assert.equal(new Set(G.KARAKTER.map((_, i) => `${i % 12}-${i % 5}-${Math.floor(i / 60)}`)).size, 125)
assert.deepEqual([G.KARAKTER[0].nama, G.KARAKTER[25].nama, G.MITOS_AWAL, G.KARAKTER[30].rarity], ['Bang Jago', 'Mbah Pancing', 28, 3])
assert.deepEqual([0, 1, 2, 3, 4].map((r) => G.KARAKTER.filter((k) => k.rarity === r).length), [50, 35, 22, 16, 2])
let y = G.saklar({ ...G.AWAL, level: 15, nama_baik: 100, tiket: 10, koin: 5000, stok: [500, 0, 0, 0, 0, 0] })
for (let i = 0; i < 3000; i++) {
  y = G.langkah(y, acak)
  if (y.rt) y = G.izinkanRT(y)
  assert.equal(new Set(y.tamu.map((p) => p.kar)).size, y.tamu.length)
}
console.log('125 karakter ok, muncul:', Object.keys(y.koleksi).length)

// Rute gerbang: dari ujung trotoar masuk ke halaman dan keluar lagi tanpa menembus pagar.
const { lewatGerbang } = await import('data:text/javascript,' + encodeURIComponent(ts.transpileModule(readFileSync('src/components/galatama/rute.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText))
const PAGAR = 14
function susuri(p, x, z) {
  for (let i = 0; i < 2000 && Math.hypot(x - p.x, z - p.z) >= 0.08; i++) {
    const t = lewatGerbang(p, x, z, PAGAR), d = Math.hypot(t.x - p.x, t.z - p.z), s = Math.min(d, 0.2)
    if (d > 1e-4) p = { x: p.x + ((t.x - p.x) / d) * s, z: p.z + ((t.z - p.z) / d) * s }
    // Di sekitar garis pagar (termasuk semak dan trotoarnya) hanya boleh berada di bukaan gerbang.
    assert.ok(Math.abs(p.x) < 1.5 || p.z < PAGAR - 0.6 || p.z > PAGAR + 1.5, `tembus pagar di ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`)
  }
  assert.ok(Math.hypot(x - p.x, z - p.z) < 0.08, 'tidak sampai tujuan')
}
for (const jalur of [2.2, 2.8, 3.4]) for (const [x, z] of [[9, 8], [-11, 9], [0, 9], [3, 12], [-7, 12.5]]) {
  susuri({ x: -28, z: PAGAR + jalur }, x, z)
  susuri({ x, z }, 28, PAGAR + jalur)
}
console.log('rute gerbang ok')

// Waktu memengaruhi keramaian; malam memperbesar peluang karakter langka.
const datangPada = (menit, n = 4000) => {
  let jumlah = 0
  const dasar = { ...G.AWAL, buka: true, menit: menit - 4, tagih: 999, lombaHari: 999 }
  for (let i = 0; i < n; i++) jumlah += G.langkah(dasar, acak).tamu.length
  return jumlah / n
}
const [pg, sg, sr, ml] = [480, 720, 960, 1200].map((m) => datangPada(m))
assert.ok(sr > pg && pg > sg && sg > ml, `${pg} ${sg} ${sr} ${ml}`)
const langkaDari = (x) => Array.from({ length: 6000 }, () => G.KARAKTER[G.undiKarakter([], acak, x)].rarity).filter(Boolean).length
assert.ok(langkaDari(2) > langkaDari(1) * 1.3)
// Lomba: mulai 09.00 hari ke-2 bila buka, juara dapat hadiah dari tiket peserta, lalu 3 hari lagi.
let l = G.saklar({ ...G.AWAL, level: 5, nama_baik: 90, koin: 5000, hari: 2, menit: 536, tagih: 999, stok: [200, 0, 0, 0, 0, 0] })
l = G.langkah(l, acak)
assert.ok(l.lomba)
let pimpinan = l.lomba
while (l.lomba) { pimpinan = l.lomba; l = G.langkah(l, acak); if (l.lomba) l = G.layaniLoket(l, acak) }
assert.ok(pimpinan.kg > 0 && pimpinan.tiket > 0)
assert.equal(l.lombaHari, 5)
assert.match(l.laporan, /Juara lomba/)
assert.equal(G.langkah({ ...G.AWAL, hari: 2, menit: 600, tagih: 999 }, acak).lomba, null) // tutup: tidak ada lomba
console.log('waktu dan lomba ok', { pg, sg, sr, ml }, pimpinan)

// Tanpa penjaga: tidak ada uang masuk, pemancing menunggu lalu pulang.
let t = G.saklar({ ...G.AWAL, level: 3, nama_baik: 90, stok: [100, 0, 0, 0, 0, 0], tagih: 999, lombaHari: 999 })
for (let i = 0; i < 400; i++) t = G.langkah(t, acak)
assert.deepEqual([t.koin, t.omzetTiket, t.omzetIkan, t.stok[0]], [500, 0, 0, 100])
assert.ok(t.nomor > 0 && t.nama_baik < 90)
// Timbang harus di-acc: mulai, ikan naik hanya bila dijaga, baru bisa dibayar.
const pemancing = { id: 1, nama: 'A', ke: 'antre_timbang', t: 0, ikan: [1, 1, 1], jenis: [0, 0, 0], ditimbang: 0, hargaKg: 20, ucap: '', sudut: 0, jarak: 1, paket: 0 }
let v = G.mulaiTimbang({ ...G.AWAL, tamu: [pemancing], tagih: 999 })
assert.equal(G.bayarTimbang(v), v)
assert.equal(G.langkah(v, acak).tamu[0].ditimbang, 0)
for (let i = 0; i < 3; i++) v = G.langkah(v, acak, { timbang: true })
assert.equal(v.koin, 500)
v = G.bayarTimbang(v)
assert.deepEqual([v.koin, v.tamu[0].ke], [560, 'pulang'])
console.log('acc pemilik ok')

// Karyawan: lima tingkat, makin mahal makin cepat.
assert.equal(G.TINGKAT.length, 5)
for (let i = 1; i < 5; i++) assert.ok(G.TINGKAT[i].rekrut > G.TINGKAT[i - 1].rekrut && G.TINGKAT[i].gaji > G.TINGKAT[i - 1].gaji && G.TINGKAT[i].jeda < G.TINGKAT[i - 1].jeda)
assert.equal(G.rekrut(G.AWAL, 'loket', 4), G.AWAL)
const dasar = { ...G.AWAL, koin: 9000, stok: [500, 0, 0, 0, 0, 0], level: 15, nama_baik: 100, tagih: 999, lombaHari: 999, menit: 360 }
const hasilKerja = [0, 4].map((tk) => {
  let k = G.saklar(G.rekrut(G.rekrut(dasar, 'loket', tk), 'timbang', tk))
  for (let i = 0; i < 300; i++) k = G.langkah(k, acak)
  return k
})
assert.ok(hasilKerja[0].omzetTiket > 0 && hasilKerja[1].omzetTiket > hasilKerja[0].omzetTiket && hasilKerja[1].omzetIkan > 0)
// Bosan: semangat turun tiap hari, akhirnya keluar; bonus memulihkan.
const malam = (u) => G.langkah({ ...u, menit: 1436 }, () => 0.99)
let b = G.rekrut({ ...G.AWAL, koin: 9000, tagih: 999 }, 'loket', 0)
b = malam(b)
assert.equal(b.karyawan.loket.semangat, 65)
b = malam(b)
assert.equal(b.karyawan.loket.semangat, 30)
assert.match(b.laporan, /mulai bosan/)
assert.equal(G.bonus(b, 'loket').karyawan.loket.semangat, 100)
assert.equal(G.bonus(b, 'loket').koin, b.koin - 60)
b = malam(b)
assert.equal(b.karyawan.loket, null)
assert.match(b.laporan, /memilih keluar/)
const miskin = G.langkah({ ...G.AWAL, koin: 10, menit: 1436, karyawan: { loket: { tingkat: 0, semangat: 100 }, toko: null, timbang: null } }, acak)
assert.deepEqual([miskin.koin, miskin.karyawan.loket], [10, null])
console.log('karyawan ok')
// Karyawan toko: menebar saat kolam di bawah separuh, menyisakan uang gaji.
const toko = (lain) => G.langkah({ ...G.AWAL, koin: 1000, detik: 9, tagih: 999, karyawan: { loket: null, toko: { tingkat: 0, semangat: 100 }, timbang: null }, ...lain }, acak)
assert.deepEqual([toko({}).stok[0], toko({}).koin], [5, 965])
assert.equal(toko({ stok: [20, 0, 0, 0, 0, 0] }).stok[0], 20)
assert.equal(toko({ koin: 90 }).stok[0], 0)
assert.equal(toko({ terbuka: 2, tebarJenis: 1 }).stok[1], 5)
console.log('karyawan toko ok')
// Mitos: hanya Accer dan Razllna, tiketnya 3x.
assert.deepEqual(G.KARAKTER.filter((k) => k.rarity === 4).map((k) => k.nama), ['Accer', 'Razllna'])
assert.equal(G.KARAKTER[31].nama, 'Kang Ujang')
const antre = (kar) => G.layaniLoket({ ...G.AWAL, stok: [5, 0, 0, 0, 0, 0], tamu: [{ id: 1, nama: 'x', kar, ke: 'antre', t: 0, dompet: 500, ikan: [], jenis: [] }] }, () => 0.9)
assert.equal(antre(0).omzetTiket, 66)
assert.equal(antre(G.MITOS_AWAL + 1).omzetTiket, 198)
console.log('mitos ok')

// Warung: stok dibeli, pemancing memesan, uang masuk hanya setelah diantar.
let r = G.stokWarung({ ...G.AWAL, koin: 100 }, 0)
assert.deepEqual([r.koin, r.warung[0]], [70, 10])
const duduk = { id: 1, nama: 'x', kar: 0, ke: 'mancing', t: 50, paket: 0, jago: 1, ikan: [], jenis: [] }
r = G.langkah({ ...r, tagih: 999, tamu: [duduk] }, () => 0)
assert.deepEqual([r.tamu[0].pesan, r.tamu[0].ke, r.tamu[0].sisa, r.koin], [0, 'ke_warung', 49, 70])
assert.equal(G.antarPesanan(r), r) // belum sampai di stan
for (let i = 0; i < 8; i++) r = G.langkah(r, () => 0.99)
assert.equal(r.tamu[0].ke, 'antre_warung')
const antar = G.antarPesanan(r)
assert.deepEqual([antar.koin, antar.warung[0], antar.tamu[0].ke], [77, 9, 'ke_meja'])
assert.equal(G.antarPesanan(antar), antar)
let m = antar
for (let i = 0; i < 8; i++) m = G.langkah(m, () => 0.99)
assert.equal(m.tamu[0].ke, 'makan')
for (let i = 0; i < G.LAMA_MAKAN + 8; i++) m = G.langkah(m, () => 0.99)
assert.deepEqual([m.tamu[0].ke, m.tamu[0].t, m.tamu[0].pesan], ['mancing', 49, undefined])
let lama = r
for (let i = 0; i < G.SABAR_JAJAN; i++) lama = G.langkah(lama, () => 0.99)
assert.deepEqual([lama.tamu[0].ke, lama.warung[0]], ['ke_kursi', 10])
console.log('warung ok')
// Rawat kolam: menurun hanya saat ada kegiatan; pakan dan bersih-bersih memulihkan.
const isi = { ...G.AWAL, tagih: 999, stok: [40, 0, 0, 0, 0, 0] }
assert.deepEqual([G.langkah(isi, acak).air, G.langkah(isi, acak).kenyang], [100, 100])
let k = { ...isi, buka: true }
for (let i = 0; i < 500; i++) k = G.langkah(k, () => 0.99)
assert.ok(k.air < G.RAWAT.air && k.kenyang < G.RAWAT.kenyang)
assert.equal(G.lahap(k), 0.25)
k = G.bersihkanAir(G.beriPakan({ ...k, koin: 1000 }))
assert.deepEqual([k.air, k.kenyang, k.koin, G.lahap(k)], [100, 100, 1000 - 30 - 30, 1])
console.log('rawat kolam ok')
