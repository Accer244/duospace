/** Pesan error ramah pengguna; detail internal server tidak ditampilkan. */
const MESSAGES: [string, string][] = [
  ['DATA_BERUBAH', 'Data ini baru saja diubah. Tutup formulir atau muat ulang halaman, lalu ulangi perubahanmu.'],
  ['Invalid login credentials', 'Email atau kata sandi salah.'],
  ['Email not confirmed', 'Email akun ini belum dikonfirmasi di Supabase.'],
  ['New email address should be different', 'Email baru sama dengan email saat ini.'],
  ['already been registered', 'Email itu sudah dipakai akun lain.'],
  ['email_exists', 'Email itu sudah dipakai akun lain.'],
  ['Unable to validate email', 'Format email tidak valid.'],
  ['rate limit', 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.'],
  ['should be different', 'Kata sandi baru harus berbeda dari yang lama.'],
  ['Password should', 'Kata sandi terlalu lemah. Pakai minimal 8 karakter.'],
  ['INVALID_CODE', 'Kode undangan salah, sudah dipakai, atau kedaluwarsa.'],
  ['WORKSPACE_FULL', 'Ruang ini sudah berisi dua orang.'],
  ['WORKSPACE_EXISTS', 'Ruang sudah dibuat. Minta kode undangan dari pasanganmu.'],
  ['ALREADY_MEMBER', 'Akun ini sudah berada di dalam ruang.'],
  ['Failed to fetch', 'Tidak dapat terhubung ke server. Periksa koneksi internet.'],
  ['schema cache', 'Database belum disiapkan. Jalankan file SQL di folder supabase secara berurutan.'],
  ['does not exist', 'Database belum diperbarui. Jalankan file SQL terbaru di folder supabase.'],
]

export function authErrorMessage(error: unknown): string {
  const raw = (error as { message?: string } | null)?.message ?? ''
  return MESSAGES.find(([key]) => raw.includes(key))?.[1] ?? 'Terjadi kesalahan. Coba lagi.'
}
