/**
 * Titik antara di sekitar gerbang agar orang tidak menembus pagar depan (garis z = pagar).
 * Menyeberang hanya lurus di bukaan gerbang, dan berbelok baru setelah berada di jalur trotoar.
 */
export function lewatGerbang(p: { x: number; z: number }, x: number, z: number, pagar: number) {
  const TROTOAR = pagar + 2.2
  const diLuar = p.z > pagar + 0.05, keLuar = z > pagar + 0.05
  const diMulut = Math.abs(p.x) <= 0.9
  const sisi = 0.6 * Math.sign(p.x)
  if (diLuar && !keLuar) {
    if (diMulut) return { x: p.x, z: pagar - 1 }
    // Menjauh dulu dari pagar, baru menyusuri trotoar ke depan gerbang.
    return p.z < TROTOAR - 0.5 ? { x: p.x, z: TROTOAR } : { x: sisi, z: TROTOAR }
  }
  if (!diLuar && keLuar) return diMulut ? { x: p.x, z: TROTOAR } : { x: sisi, z: pagar - 0.8 }
  if (diLuar && p.z < TROTOAR - 0.5 && Math.abs(x - p.x) > 0.5) return { x: p.x, z: TROTOAR }
  // Baru masuk: menjauh dulu dari pagar sebelum berbelok.
  if (!diLuar && !keLuar && p.z > pagar - 0.7 && z < p.z && Math.abs(x - p.x) > 0.5) return { x: p.x, z: pagar - 1 }
  return { x, z }
}
