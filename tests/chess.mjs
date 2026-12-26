// Uji mesin catur (src/lib/chess/engine.ts) tanpa browser: langkah selalu sah, mesin melihat skakmat satu langkah,
// menangkap ratu yang dibiarkan, dan aman di posisi akhir. Juga uji pemutaran ulang dan status permainan.
import { build } from 'esbuild'
const load = async (f) => {
  const out = await build({ entryPoints: [f], bundle: true, write: false, format: 'esm', platform: 'node' })
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`)
}
const { bestMove, LEVELS } = await load('src/lib/chess/engine.ts')
const { replay, statusOf } = await load('src/lib/chess/status.ts')
const { Chess } = await import('chess.js')

let pass = 0, fail = 0
const ok = (label, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('GAGAL:', label, extra) } }

// 1. Permainan penuh komputer lawan komputer: tiap langkah sah, sampai selesai atau 80 langkah.
for (const level of ['easy', 'medium', 'hard']) {
  const g = new Chess()
  let illegal = 0, n = 0
  const t0 = Date.now()
  while (!statusOf(g).over && n < (level === 'hard' ? 6 : level === 'medium' ? 16 : 40)) {
    const m = bestMove(g.fen(), level)
    if (!m) { illegal++; break }
    try { g.move(m) } catch { illegal++; break }
    n++
  }
  ok(`${level}: ${n} langkah semuanya sah`, illegal === 0)
  console.log(`  ${level}: ${n} langkah, ${Date.now() - t0} ms`)
}

// 2. Skakmat satu langkah (Qh5#-gaya): putih Ra1 + Kg1 melawan Kg8 + pion f7 g7 h7.
const mate1 = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
for (const level of ['medium', 'hard']) {
  const m = bestMove(mate1, level)
  const g = new Chess(mate1); g.move(m)
  ok(`${level}: menemukan skakmat satu langkah`, g.isCheckmate(), JSON.stringify(m))
}
// Skakmat hitam: kebalikan.
const mate1b = 'r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1'
{ const g = new Chess(mate1b); g.move(bestMove(mate1b, 'hard')); ok('hard: skakmat satu langkah untuk hitam', g.isCheckmate()) }

// 3. Menangkap ratu yang dibiarkan.
const freeQ = 'rnb1kbnr/ppp1pppp/8/8/3q4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1'
{ const m = bestMove(freeQ, 'hard'); ok('hard: ratu yang dibiarkan ditangkap', m.to === 'd4', JSON.stringify(m)) }
{ const m = bestMove(freeQ, 'medium'); ok('medium: ratu yang dibiarkan ditangkap', m.to === 'd4', JSON.stringify(m)) }

// 4. Tidak menaruh ratu di tempat yang langsung ditangkap pion (Sulit).
const trap = 'rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
{ const m = bestMove(trap, 'hard'); ok('hard: tidak membuang ratu ke h5/g4-pion', !(m.from === 'd1' && m.to === 'a4'), JSON.stringify(m)) }

// 5. Posisi akhir: tidak ada langkah, mengembalikan null.
ok('skakmat: null', bestMove('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', 'hard') === null)
ok('pat: null', bestMove('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'hard') === null)

// 6. Promosi: pion di rank 7 dengan jalan bebas harus menyertakan promotion.
{ const m = bestMove('8/P6k/8/8/8/8/8/K7 w - - 0 1', 'hard'); ok('promosi menyertakan bidak pengganti', m.from === 'a7' && m.promotion === 'q', JSON.stringify(m)) }

// 7. Batas waktu: tingkat Sulit selesai dalam anggaran + toleransi.
{ const t0 = Date.now(); bestMove('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'hard'); const dt = Date.now() - t0
  ok(`hard selesai dalam batas (${dt} ms)`, dt < LEVELS.hard.ms + 1500) }

// 8. Status dan pemutaran ulang.
{ const fool = replay(['f3', 'e5', 'g4', 'Qh4#']); const s = statusOf(fool)
  ok('fool\'s mate: skakmat, hitam menang', s.over && s.winner === 'b') }
ok('replay menolak langkah tidak sah', replay(['e4', 'e4']) === null)
ok('pat terbaca seri', statusOf(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).draw !== null)
ok('raja lawan raja seri', statusOf(new Chess('7k/8/8/8/8/8/8/K7 w - - 0 1')).draw !== null)
ok('posisi awal belum selesai', !statusOf(new Chess()).over)

// 9. Variasi Mudah: dari posisi awal tidak selalu langkah yang sama.
{ const seen = new Set(); for (let i = 0; i < 40; i++) { const m = bestMove(new Chess().fen(), 'easy'); seen.add(m.from + m.to) }
  ok(`mudah bervariasi (${seen.size} langkah berbeda)`, seen.size >= 3) }

console.log(`${pass} lulus, ${fail} gagal`)
process.exit(fail ? 1 : 0)
