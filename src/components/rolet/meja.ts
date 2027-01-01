// Urutan roda Eropa dan kotak taruhan. Kunci kotak harus sama dengan yang diperiksa supabase/062_rolet.sql.
export const RODA = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
const MERAH = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]
export const warna = (n: number) => (n === 0 ? '#12823f' : MERAH.includes(n) ? '#c5252c' : '#1c1c20')
