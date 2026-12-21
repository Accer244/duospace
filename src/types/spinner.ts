export interface ActivityOption {
  id: string
  title: string
  enabled: boolean
  created_by: string
  created_at: string
}

/** Batas jumlah aktivitas per ruang; sama dengan kebijakan di database (migrasi 029). */
export const MAX_ACTIVITIES = 20

export type SpinSpeed = 'fast' | 'normal' | 'slow'

/** Lama putaran (milidetik) dan jumlah putaran penuh minimum untuk tiap pilihan; putaran tambahan acak 0..extra-1. */
export const SPEEDS: Record<SpinSpeed, { label: string; ms: number; turns: number; extra: number }> = {
  fast: { label: 'Cepat', ms: 2500, turns: 3, extra: 2 },
  normal: { label: 'Sedang', ms: 5200, turns: 5, extra: 3 },
  slow: { label: 'Lama', ms: 9000, turns: 8, extra: 3 },
}
