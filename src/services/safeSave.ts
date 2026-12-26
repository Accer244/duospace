import { getSupabase } from '@/lib/supabase'
import { newId } from '@/utils/id'

const pending = new Map<string, { id: string; at: number }>()

/** Simpan data baru. Mengulang data yang sama setelah gagal (≤2 menit) memakai id yang sama, jadi tidak dobel. */
export async function insertOnce(table: string, row: object): Promise<void> {
  const key = table + JSON.stringify(row)
  const old = pending.get(key)
  const id = old && Date.now() - old.at < 120_000 ? old.id : newId()
  pending.set(key, { id, at: Date.now() })
  let { error } = await getSupabase().from(table).insert({ ...row, id })
  // 42501: supabase/045 belum dijalankan (kolom id belum boleh diisi).
  if (error?.code === '42501') ({ error } = await getSupabase().from(table).insert(row))
  // Id sudah ada: percobaan sebelumnya ternyata sudah tersimpan.
  if (error && !(error.code === '23505' && error.message.includes('_pkey'))) throw error
  pending.delete(key)
}

/** Menolak menyimpan bila data berubah sejak formulir dibuka. */
export async function assertUnchanged(table: string, column: string, value: string, original: object | null | undefined, input: object): Promise<void> {
  if (!original) return
  const before = original as Record<string, unknown>
  const columns = Object.keys(input).filter((k) => k in before)
  if (columns.length === 0) return
  const { data, error } = await getSupabase().from(table).select(columns.join(',')).eq(column, value).single()
  if (error) throw error
  const now = data as unknown as Record<string, unknown>
  if (columns.some((k) => (now[k] ?? null) !== (before[k] ?? null))) {
    window.dispatchEvent(new Event('duospace-reload')) // ambil data terbaru untuk percobaan berikutnya
    throw new Error('DATA_BERUBAH')
  }
}
