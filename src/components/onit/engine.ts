/** Onit: dua gambar sama hilang bila bisa dihubungkan dengan paling banyak dua belokan. 0 = kosong. */
export const W = 6
export const H = 10
export type Point = [number, number] // [kolom, baris], -1 dan W/H = jalur di luar papan

export function link(b: number[], a: number, z: number): Point[] | null {
  if (a === z || !b[a] || b[a] !== b[z]) return null
  const free = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || !b[y * W + x]
  let paths: Point[][] = [[[a % W, Math.floor(a / W)]]]
  const seen = new Set<string>()
  for (let line = 0; line < 3; line++) {
    const next: Point[][] = []
    for (const p of paths) {
      const [x, y] = p[p.length - 1]!
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Point[]) {
        for (let i = x + dx, j = y + dy; i >= -1 && i <= W && j >= -1 && j <= H; i += dx, j += dy) {
          if (i >= 0 && i < W && j >= 0 && j * W + i === z) return [...p, [i, j]]
          if (!free(i, j)) break
          if (!seen.has(`${i},${j}`)) { seen.add(`${i},${j}`); next.push([...p, [i, j]]) }
        }
      }
    }
    paths = next
  }
  return null
}

export function findPair(b: number[]): [number, number] | null {
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (link(b, i, j)) return [i, j]
  return null
}

/** Acak isi kotak yang masih ada sampai minimal ada satu pasangan. */
export function shuffle(b: number[]): number[] {
  for (;;) {
    const v = b.filter(Boolean)
    for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[v[i], v[j]] = [v[j]!, v[i]!] }
    let k = 0
    const out = b.map((c) => (c ? v[k++]! : 0))
    if (!v.length || findPair(out)) return out
    // Posisi buntu (mis. dua pasang bersilang): tidak bisa selesai dengan menukar isi, jadi rapatkan.
    if (v.length <= 4) b = [...v, ...Array<number>(b.length - v.length).fill(0)]
  }
}

export const newBoard = () => shuffle(Array.from({ length: W * H }, (_, i) => (Math.floor(i / 2) % 8) + 1))
