import { getSupabase } from '@/lib/supabase'
import type { Transaction, TransactionInput } from '@/types/money'
import { addMonths } from '@/utils/jakarta'

function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

const COLUMNS = 'id, kind, amount, category, note, occurred_on, created_by, created_at'

/** Transaksi dalam satu bulan; `month` = tanggal 1 bulan itu ("YYYY-MM-01"). */
export async function listTransactions(workspaceId: string, month: string): Promise<Transaction[]> {
  return unwrap(
    await getSupabase()
      .from('transactions')
      .select(COLUMNS)
      .eq('workspace_id', workspaceId)
      .gte('occurred_on', month)
      .lt('occurred_on', addMonths(month, 1))
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false }),
  )
}

export async function saveTransaction(workspaceId: string, input: TransactionInput, id?: string): Promise<void> {
  const table = getSupabase().from('transactions')
  const query = id ? table.update(input).eq('id', id) : table.insert({ ...input, workspace_id: workspaceId })
  unwrap(await query.select('id').single())
}

export async function deleteTransaction(id: string): Promise<void> {
  unwrap(await getSupabase().from('transactions').delete().eq('id', id).select('id').single())
}
