/*
 * Ketahanan di jaringan HP: sinyal putus-nyambung dan berkas halaman yang sudah diganti setelah deploy
 * (nama berkas berhash berubah, tab lama masih mencari berkas lama) tidak boleh membuat pengguna
 * menekan "muat ulang" sendiri.
 */

const RELOAD_KEY = 'duospace-chunk-reload'
const RELOAD_GAP_MS = 30_000

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Jalankan ulang aksi yang gagal karena jaringan, dengan jeda yang makin panjang. */
export async function retry<T>(run: () => Promise<T>, tries = 3, baseMs = 500): Promise<T> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      return await run()
    } catch (e) {
      last = e
      if (i < tries - 1) await wait(baseMs * (i + 1))
    }
  }
  throw last
}

/**
 * Muat ulang halaman satu kali bila berkas kode tidak bisa diambil (biasanya versi baru baru saja dipasang).
 * Dibatasi sekali per 30 detik agar tidak berputar terus bila penyebabnya memang jaringan mati.
 * Mengembalikan true bila muat ulang dimulai.
 */
export function reloadOnceForNewVersion(now = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (now - last < RELOAD_GAP_MS) return false
    sessionStorage.setItem(RELOAD_KEY, String(now))
  } catch {
    return false
  }
  window.location.reload()
  return true
}
