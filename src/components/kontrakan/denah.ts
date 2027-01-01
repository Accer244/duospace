// Tata letak lahan. Petak 0-2 paling dekat jalan raya.
export const SISI = 5 // ubin per sisi petak (sama dengan UBIN)
export const LANGKAH = 7 // petak + lorong
export const LEBAR = 21
export const DALAM = 28
export const JALAN_Y = 29.5
export const GERBANG_X = 6
export const POS: [number, number] = [10.4, 32.4] // tempat menunggu di samping pos ronda
export const asal = (i: number): [number, number] => [(i % 3) * LANGKAH, (3 - Math.floor(i / 3)) * LANGKAH]
export const pintu = (i: number): [number, number] => [asal(i)[0] + 2.5, asal(i)[1] + 5.9]
