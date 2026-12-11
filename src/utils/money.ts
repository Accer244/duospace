import type { Transaction } from '@/types/money'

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
