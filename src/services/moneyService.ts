import { getSupabase } from '@/lib/supabase'
import type { Transaction, TransactionInput, Wallet, WalletInput, WalletTotals } from '@/types/money'
import { addMonths } from '@/utils/jakarta'

function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error
  return data as T
}

const COLUMNS = 'id, kind, amount, category, note, occurred_on, wallet_id, method, created_by, created_at'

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

export async function listWallets(workspaceId: string): Promise<Wallet[]> {
  return unwrap(await getSupabase().from('wallets').select('id, name, kind, opening_balance, archived, created_at').eq('workspace_id', workspaceId).order('created_at'))
}

export async function saveWallet(workspaceId: string, input: WalletInput, id?: string): Promise<void> {
  const table = getSupabase().from('wallets')
  const query = id ? table.update(input).eq('id', id) : table.insert({ ...input, workspace_id: workspaceId })
  unwrap(await query.select('id').single())
}

export async function setWalletArchived(id: string, archived: boolean): Promise<void> {
  unwrap(await getSupabase().from('wallets').update({ archived }).eq('id', id).select('id').single())
}

/** Total masuk/keluar sepanjang waktu per dompet. */
export async function walletTotals(): Promise<Map<string, WalletTotals>> {
  const rows = unwrap<{ wallet_id: string; income: number | string; expense: number | string }[]>(await getSupabase().rpc('wallet_totals'))
  return new Map(rows.map((r) => [r.wallet_id, { income: Number(r.income), expense: Number(r.expense) }]))
}
