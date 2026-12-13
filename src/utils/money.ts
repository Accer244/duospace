import type { Transaction, Wallet, WalletTotals } from '@/types/money'

export interface PersonTotals {
  income: number
  expense: number
}

export interface MoneySummary {
  income: number
  expense: number
  balance: number
  /** Pengeluaran per kategori, terbesar dulu. */
  categories: { name: string; total: number }[]
  /** Kunci = created_by; transaksi tanpa pencatat memakai kunci "". */
  people: Map<string, PersonTotals>
}

export const UNCATEGORIZED = 'Tanpa kategori'

export function summarize(transactions: Transaction[]): MoneySummary {
  let income = 0
  let expense = 0
  const categories = new Map<string, number>()
  const people = new Map<string, PersonTotals>()

  for (const t of transactions) {
    const key = t.created_by ?? ''
    const person = people.get(key) ?? { income: 0, expense: 0 }
    if (t.kind === 'income') {
      income += t.amount
      person.income += t.amount
    } else {
      expense += t.amount
      person.expense += t.amount
      const name = t.category.trim() || UNCATEGORIZED
      categories.set(name, (categories.get(name) ?? 0) + t.amount)
    }
    people.set(key, person)
  }

  return {
    income,
    expense,
    balance: income - expense,
    categories: [...categories].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    people,
  }
}

/** Tanggal 1 pada bulan dari tanggal "YYYY-MM-DD". */
export const monthOf = (key: string) => `${key.slice(0, 7)}-01`

export const NO_METHOD = 'Tanpa metode'

export interface Breakdown {
  /** Per metode pembayaran, terbesar dulu (berdasarkan total masuk + keluar). */
  methods: { name: string; income: number; expense: number }[]
  /** Pemasukan per sumber (kategori), terbesar dulu. */
  sources: { name: string; total: number }[]
  /** Masuk/keluar bulan ini per dompet; kunci "" = tanpa dompet. */
  wallets: Map<string, PersonTotals>
}

export function breakdown(transactions: Pick<Transaction, 'kind' | 'amount' | 'category' | 'method' | 'wallet_id'>[]): Breakdown {
  const methods = new Map<string, PersonTotals>()
  const sources = new Map<string, number>()
  const wallets = new Map<string, PersonTotals>()
  for (const t of transactions) {
    const add = (map: Map<string, PersonTotals>, key: string) => {
      const row = map.get(key) ?? { income: 0, expense: 0 }
      row[t.kind] += t.amount
      map.set(key, row)
    }
    add(methods, t.method.trim() || NO_METHOD)
    add(wallets, t.wallet_id ?? '')
    if (t.kind === 'income') {
      const name = t.category.trim() || UNCATEGORIZED
      sources.set(name, (sources.get(name) ?? 0) + t.amount)
    }
  }
  return {
    methods: [...methods].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.income + b.expense - (a.income + a.expense)),
    sources: [...sources].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    wallets,
  }
}

/** Saldo = saldo awal + masuk - keluar + transfer masuk - transfer keluar (sepanjang waktu). */
export function balanceOf(wallet: Wallet, totals: Map<string, WalletTotals>): number {
  const t = totals.get(wallet.id)
  return wallet.opening_balance + (t?.income ?? 0) - (t?.expense ?? 0) + (t?.transfer_in ?? 0) - (t?.transfer_out ?? 0)
}
