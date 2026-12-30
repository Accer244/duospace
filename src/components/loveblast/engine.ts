export const N = 8
export type Cell = number | null // null = kosong, angka = id foto (0 = tanpa foto)
export type Piece = { shape: string; photo: number }
// Mode santai: tanpa balok raksasa, balok kecil lebih sering keluar.
const SMALL = ['1', '11', '111', '1/1', '1/1/1', '11/11', '11/10', '11/01', '10/11', '01/11']
const SHAPES = [...SMALL, ...SMALL, '1111', '1/1/1/1', '111/010', '010/111', '111/111']

export const cellsOf = (shape: string) => shape.split('/').flatMap((row, r) => [...row].flatMap((v, c) => (v === '1' ? [[r, c] as const] : [])))

/** Petak yang akan terisi bila sudut kiri atas bentuk ditaruh di `at`; null bila keluar papan atau bertabrakan. */
export function spots(board: Cell[], shape: string, at: number): number[] | null {
  if (at < 0) return null
  const out = cellsOf(shape).map(([r, c]) => [Math.floor(at / N) + r, (at % N) + c] as const)
  return out.every(([r, c]) => r < N && c < N && board[r * N + c] === null) ? out.map(([r, c]) => r * N + c) : null
}
export const fits = (board: Cell[], shape: string) => board.some((_, i) => spots(board, shape, i) !== null)

export function place(board: Cell[], piece: Piece, at: number, combo: number) {
  const put = spots(board, piece.shape, at)
  if (!put) return null
  const next = board.map((v, i) => (put.includes(i) ? piece.photo : v))
  const all = [...Array(N).keys()]
  const lines = all.flatMap((a) => [all.map((b) => a * N + b), all.map((b) => b * N + a)]).filter((l) => l.every((i) => next[i] !== null))
  lines.flat().forEach((i) => { next[i] = null })
  const chain = lines.length ? combo + 1 : 0
  return { board: next, combo: chain, lines: lines.length, gain: put.length * 100 + lines.length * lines.length * 1000 * Math.max(1, chain) }
}

const any = <T,>(list: readonly T[], rnd: () => number) => list[Math.floor(rnd() * list.length)]!
/** true bila bentuk ini bisa ditaruh di suatu tempat sampai menghapus baris atau kolom. */
export const clears = (board: Cell[], shape: string) => board.some((_, i) => (place(board, { shape, photo: 0 }, i, 0)?.lines ?? 0) > 0)

/** Tiga balok yang semuanya muat di papan; balok pertama bisa menghapus baris bila memungkinkan. */
export function deal(photos: number[], board: Cell[] = Array<Cell>(N * N).fill(null), rnd = Math.random): (Piece | null)[] {
  const fit = SHAPES.filter((s) => fits(board, s))
  const clear = fit.filter((s) => clears(board, s))
  return [0, 1, 2].map((i) => ({ shape: any(i === 0 && clear.length ? clear : fit.length ? fit : SHAPES, rnd), photo: photos.length ? any(photos, rnd) : 0 }))
}

/** Isi ulang tangan dari "Next": balok yang tidak muat diganti, dan diusahakan ada satu yang bisa menghapus baris. */
export function refill(next: (Piece | null)[], photos: number[], board: Cell[], rnd = Math.random) {
  const spare = deal(photos, board, rnd)
  const hand = next.map((p, i) => (p && fits(board, p.shape) ? p : spare[i]!))
  if (!hand.some((p) => clears(board, p!.shape)) && clears(board, spare[0]!.shape)) hand[0] = spare[0]!
  return hand
}
