import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import ts from 'typescript'
const src = readFileSync('src/components/loveblast/engine.ts', 'utf8')
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { place, spots, fits, deal, refill, clears } = await import('data:text/javascript,' + encodeURIComponent(js))
const empty = Array(64).fill(null)
assert.equal(spots(empty, '111', 6), null) // keluar papan
assert.equal(spots([1, ...empty.slice(1)], '1', 0), null) // tabrakan
const row = empty.map((v, i) => (i < 5 ? 0 : v))
const r = place(row, { shape: '111', photo: 7 }, 5, 0)
assert.deepEqual([r.lines, r.combo, r.gain], [1, 1, 100])
assert.ok(r.board.every((v) => v === null))
const col = empty.map((v, i) => (i % 8 === 0 && i < 56 ? 0 : v))
assert.equal(place(col, { shape: '1', photo: 0 }, 56, 1).combo, 2)
assert.equal(place(empty, { shape: '1', photo: 0 }, 0, 3).combo, 0)
assert.equal(place(empty, { shape: "1", photo: 0 }, 0, 3).gain, 0) // hanya menaruh balok: tanpa poin
assert.equal(fits(Array(64).fill(0), '1'), false) // game over
assert.equal(deal([5]).every((p) => p.photo === 5), true)
// papan sempit: semua balok harus muat, yang pertama menghapus baris
const tight = Array(64).fill(1).map((v, i) => (i < 2 || i % 9 === 0 ? null : v))
for (let n = 0; n < 200; n++) {
  const hand = deal([], tight)
  assert.ok(hand.every((p) => fits(tight, p.shape)))
  assert.ok(clears(tight, hand[0].shape))
  assert.ok(refill(deal([]), [], tight).every((p) => fits(tight, p.shape)))
}
console.log('LOVE BLAST: semua uji lulus')
