import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import ts from 'typescript'
const js = ts.transpileModule(readFileSync('src/components/onit/engine.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { W, link, findPair, shuffle, newBoard } = await import('data:text/javascript,' + encodeURIComponent(js))
const at = (cells) => Array.from({ length: 60 }, (_, i) => cells[i] ?? 0)
assert.ok(link(at({ 0: 1, 5: 1 }), 0, 5))
assert.ok(link(at({ 0: 1, 1: 2, 2: 1 }), 0, 2)) // memutar lewat luar papan
const full = Array(60).fill(2); full[W + 1] = 1; full[3 * W + 3] = 1
assert.equal(link(full, W + 1, 3 * W + 3), null)
for (let n = 0; n < 50; n++) {
  let b = newBoard(), steps = 0
  while (b.some(Boolean)) {
    const [i, j] = findPair(b)
    b[i] = b[j] = 0
    if (b.some(Boolean) && !findPair(b)) b = shuffle(b)
    assert.ok(++steps <= 30)
  }
}
console.log('onit ok')
