export const N = 8
export type Cell = number | null // null = kosong, angka = id foto (0 = tanpa foto)
export type Piece = { shape: string; photo: number }
const SHAPES = ['1', '11', '111', '1111', '11111', '1/1', '1/1/1', '1/1/1/1', '11/11', '111/111', '111/111/111', '11/10', '11/01', '10/11', '01/11', '111/010', '010/111', '110/011', '011/110', '111/100/100', '111/001/001']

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
  return { board: next, combo: chain, lines: lines.length, gain: put.length + lines.length * 10 * lines.length * Math.max(1, chain) }
}

export const deal = (photos: number[], rnd = Math.random): (Piece | null)[] =>
  Array.from({ length: 3 }, () => ({ shape: SHAPES[Math.floor(rnd() * SHAPES.length)]!, photo: photos.length ? photos[Math.floor(rnd() * photos.length)]! : 0 }))
