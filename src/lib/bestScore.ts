// Skor terbaik disimpan di perangkat. Nilai tersimpan hanya boleh naik, supaya tab lama
// yang masih terbuka tidak menimpa rekor yang lebih tinggi.
export function readBest(key: string): number {
  try { return Number(localStorage.getItem(key)) || 0 } catch { return 0 }
}

export function saveBest(key: string, score: number): number {
  const best = Math.max(readBest(key), score)
  try {
    localStorage.setItem(key, String(best))
    // Minta browser tidak membuang data situs saat ruang perangkat menipis (boleh ditolak).
    void navigator.storage?.persist?.().catch(() => {})
  } catch { /* diblokir */ }
  return best
}
