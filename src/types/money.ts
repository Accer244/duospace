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
  /** Dompet tempat uang keluar/masuk; null = tanpa dompet. */
  wallet_id: string | null
  /** Metode pembayaran, teks bebas (boleh kosong). */
  method: string
}

export interface Transaction extends TransactionInput {
  id: string
  created_by: string | null
  created_at: string
}

/** Saran saja; metode tetap teks bebas. */
export const METHOD_SUGGESTIONS = ['Tunai', 'Transfer', 'QRIS', 'Kartu debit', 'Kartu kredit', 'E-wallet']

export type WalletKind = 'cash' | 'bank' | 'ewallet' | 'savings' | 'other'

export const WALLET_KIND_LABEL: Record<WalletKind, string> = {
  cash: 'Tunai',
  bank: 'Rekening bank',
  ewallet: 'E-wallet',
  savings: 'Tabungan',
  other: 'Lainnya',
}

export interface WalletInput {
  name: string
  kind: WalletKind
  opening_balance: number
  /** Hanya bisa ditentukan saat dompet dibuat. */
  is_private: boolean
}

export interface Wallet extends WalletInput {
  id: string
  archived: boolean
  created_at: string
}

export interface WalletTotals {
  income: number
  expense: number
  transfer_in: number
  transfer_out: number
}

export interface TransferInput {
  from_wallet_id: string
  to_wallet_id: string
  amount: number
  occurred_on: string
  note: string
}

export interface Transfer extends TransferInput {
  id: string
  created_by: string | null
  created_at: string
}
