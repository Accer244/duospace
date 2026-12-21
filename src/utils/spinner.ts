/** Bilangan bulat acak 0..n-1 dari crypto, tanpa bias modulo. */
export function randomIndex(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0]! >= limit)
  return buf[0]! % n
}

/** Pecahan acak 0..1 untuk goyangan kecil di dalam irisan pemenang. */
export function randomUnit(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! / 0x100000000
}

/**
 * Sudut putar akhir (derajat, searah jarum jam, selalu lebih besar dari `from`) agar irisan `index`
 * dari `count` irisan berhenti di bawah penunjuk di atas. Irisan pertama mulai dari penunjuk ke kanan.
 * `jitter` 0..1 menentukan titik berhenti di dalam irisan (0.5 = tengah) dan dijaga di tengah 80% irisan.
 */
export function targetRotation(from: number, index: number, count: number, turns: number, jitter: number): number {
  const slice = 360 / count
  const inside = (0.1 + 0.8 * jitter) * slice
  const wanted = (((-(index * slice + inside)) % 360) + 360) % 360
  const base = from - (((from % 360) + 360) % 360)
  let target = base + wanted
  while (target < from + turns * 360) target += 360
  return target
}

/** Irisan yang berada di bawah penunjuk untuk sudut putar tertentu. */
export function sliceAt(rotation: number, count: number): number {
  const slice = 360 / count
  const angle = (((-rotation) % 360) + 360) % 360
  return Math.min(count - 1, Math.floor(angle / slice))
}

export const QUICK_IDEAS = [
  'Nonton film',
  'Masak bareng',
  'Jalan sore',
  'Ngopi di kafe',
  'Main board game',
  'Piknik kecil',
  'Cari makanan baru',
  'Olahraga ringan',
  'Baca buku bareng',
  'Foto bareng',
  'Beres-beres bareng',
  'Dengar musik bareng',
]
