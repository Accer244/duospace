/*
 * "Tiket masuk" ke halaman login. Diberikan setelah PIN benar (atau ketuk logo saat tombol Masuk
 * disembunyikan tanpa PIN) dan berlaku sementara di tab ini saja (sessionStorage).
 *
 * PENTING: ini penjaga tampilan di browser, bukan keamanan sungguhan. Yang melindungi data tetap
 * email + kata sandi Supabase dan RLS. Tiket sengaja tidak menyimpan rahasia apa pun.
 */
const KEY = 'duospace-login-pass'
export const PASS_MINUTES = 30

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function store(): Store | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function grantLoginPass(now = Date.now(), s: Store | null = store()): void {
  try {
    s?.setItem(KEY, String(now + PASS_MINUTES * 60_000))
  } catch {
    /* penyimpanan diblokir: tiket tidak tersimpan, pengguna akan diminta PIN lagi */
  }
}

export function hasLoginPass(now = Date.now(), s: Store | null = store()): boolean {
  try {
    const until = Number(s?.getItem(KEY))
    return Number.isFinite(until) && until > now
  } catch {
    return false
  }
}

export function clearLoginPass(s: Store | null = store()): void {
  try {
    s?.removeItem(KEY)
  } catch {
    /* abaikan */
  }
}
