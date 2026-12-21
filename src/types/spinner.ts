export interface ActivityOption {
  id: string
  title: string
  enabled: boolean
  created_by: string
  created_at: string
}

/** Batas jumlah aktivitas per ruang; sama dengan kebijakan di database (migrasi 029). */
export const MAX_ACTIVITIES = 20
