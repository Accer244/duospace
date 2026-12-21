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
  fast: { label: 'Cepat', ms: 10000, turns: 9, extra: 2 },
  normal: { label: 'Sedang', ms: 25000, turns: 20, extra: 3 },
  slow: { label: 'Lama', ms: 50000, turns: 48, extra: 3 },
}
