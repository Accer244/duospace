import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import ts from 'typescript'
const src = readFileSync('src/components/loveblast/engine.ts', 'utf8')
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { place, spots, fits, deal } = await import('data:text/javascript,' + encodeURIComponent(js))
const empty = Array(64).fill(null)
assert.equal(spots(empty, '111', 6), null) // keluar papan
assert.equal(spots([1, ...empty.slice(1)], '1', 0), null) // tabrakan
const row = empty.map((v, i) => (i < 5 ? 0 : v))
const r = place(row, { shape: '111', photo: 7 }, 5, 0)
assert.deepEqual([r.lines, r.combo, r.gain], [1, 1, 13])
assert.ok(r.board.every((v) => v === null))
const col = empty.map((v, i) => (i % 8 === 0 && i < 56 ? 0 : v))
assert.equal(place(col, { shape: '1', photo: 0 }, 56, 1).combo, 2)
assert.equal(place(empty, { shape: '1', photo: 0 }, 0, 3).combo, 0)
assert.equal(fits(Array(64).fill(0), '1'), false) // game over
assert.equal(deal([5]).every((p) => p.photo === 5), true)
console.log('LOVE BLAST: 9 uji lulus')
