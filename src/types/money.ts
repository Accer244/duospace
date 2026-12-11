export type TransactionKind = 'income' | 'expense'

export const KIND_LABEL: Record<TransactionKind, string> = {
  income: 'Pemasukan',
  expense: 'Pengeluaran',
}

/** Saran saja; kategori tetap teks bebas. */
export const CATEGORY_SUGGESTIONS: Record<TransactionKind, string[]> = {
  income: ['Gaji', 'Bonus', 'Hadiah', 'Lainnya'],
  expense: ['Makan', 'Transport', 'Belanja', 'Tagihan', 'Hiburan', 'Kesehatan', 'Lainnya'],
}

export interface TransactionInput {
  kind: TransactionKind
  amount: number
  category: string
  note: string
  /** Tanggal kalender Asia/Jakarta, "YYYY-MM-DD". */
  occurred_on: string
}

export interface Transaction extends TransactionInput {
  id: string
  created_by: string | null
  created_at: string
}
