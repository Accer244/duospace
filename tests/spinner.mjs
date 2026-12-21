// Uji hitungan roda spinner (src/utils/spinner.ts), tanpa browser: irisan yang berhenti di penunjuk harus
// persis irisan pemenang, untuk semua jumlah irisan, semua pemenang, dan berbagai sudut awal.
import { build } from 'esbuild'

const out = await build({ entryPoints: ['src/utils/spinner.ts'], bundle: true, write: false, format: 'esm', platform: 'node' })
const { randomIndex, targetRotation, sliceAt } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`)

let pass = 0, fail = 0
const ok = (label, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('GAGAL:', label, extra) } }

let wrong = 0, notAhead = 0, total = 0
for (let n = 2; n <= 20; n++) {
  for (let i = 0; i < n; i++) {
    for (const from of [0, 37.5, 360, 1234.56, 99999.9]) {
      for (const jitter of [0, 0.25, 0.5, 0.999, 1]) {
        const t = targetRotation(from, i, n, 5, jitter)
        total++
        if (sliceAt(t, n) !== i) wrong++
        if (t < from + 5 * 360) notAhead++
      }
    }
  }
}
ok(`irisan pemenang benar di ${total} kombinasi`, wrong === 0, `salah ${wrong}`)
ok('selalu memutar minimal 5 putaran penuh', notAhead === 0, `kurang ${notAhead}`)
ok('tanpa putaran (gerak dikurangi) tetap maju dan benar', sliceAt(targetRotation(100, 3, 7, 0, 0.5), 7) === 3 && targetRotation(100, 3, 7, 0, 0.5) >= 100)

// Keadilan: tiap irisan terpilih kira-kira sama sering (3 irisan, 30000 kali).
const counts = [0, 0, 0, 0, 0, 0, 0]
for (let k = 0; k < 70000; k++) counts[randomIndex(7)]++
ok('randomIndex merata di 7 irisan: ' + counts.join(','), counts.every((c) => c > 9300 && c < 10700))
ok('randomIndex(1) selalu 0', randomIndex(1) === 0)
ok('randomIndex tidak keluar batas', Array.from({ length: 5000 }, () => randomIndex(20)).every((v) => v >= 0 && v < 20))

console.log(`Uji spinner: ${pass} lulus, ${fail} gagal`)
process.exit(fail ? 1 : 0)
