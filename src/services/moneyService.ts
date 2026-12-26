import { assertUnchanged, insertOnce } from '@/services/safeSave'
import { getSupabase } from '@/lib/supabase'
import type { Transaction, TransactionInput, Transfer, TransferInput, Wallet, WalletInput, WalletTotals } from '@/types/money'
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

export async function saveTransaction(workspaceId: string, input: TransactionInput, id?: string, original?: object | null): Promise<void> {
  const table = getSupabase().from('transactions')
  if (!id) return insertOnce('transactions', { ...input, workspace_id: workspaceId })
  await assertUnchanged('transactions', 'id', id, original, input)
  const query = table.update(input).eq('id', id)
  unwrap(await query.select('id').single())
}

export async function deleteTransaction(id: string): Promise<void> {
  unwrap(await getSupabase().from('transactions').delete().eq('id', id).select('id').single())
}

export async function listWallets(workspaceId: string): Promise<Wallet[]> {
  return unwrap(await getSupabase().from('wallets').select('id, name, kind, opening_balance, is_private, archived, created_at').eq('workspace_id', workspaceId).order('created_at'))
}

export async function saveWallet(workspaceId: string, input: WalletInput, id?: string, original?: object | null): Promise<void> {
  const table = getSupabase().from('wallets')
  // is_private hanya boleh dikirim saat membuat.
  const { is_private, ...editable } = input
  if (!id) return insertOnce('wallets', { ...input, is_private, workspace_id: workspaceId })
  await assertUnchanged('wallets', 'id', id, original, editable)
  const query = table.update(editable).eq('id', id)
  unwrap(await query.select('id').single())
}

export async function setWalletArchived(id: string, archived: boolean): Promise<void> {
  unwrap(await getSupabase().from('wallets').update({ archived }).eq('id', id).select('id').single())
}

/** Hapus permanen dompet beserta transaksi dan transfernya (supabase/013_delete_wallet.sql). */
export async function deleteWallet(id: string): Promise<void> {
  const { error } = await getSupabase().rpc('delete_wallet', { p_wallet_id: id })
  if (error) throw error
}

/** Total masuk/keluar sepanjang waktu per dompet. */
export async function walletTotals(): Promise<Map<string, WalletTotals>> {
  type Row = { wallet_id: string; income: number | string; expense: number | string; transfer_in: number | string; transfer_out: number | string }
  const rows = unwrap<Row[]>(await getSupabase().rpc('wallet_totals'))
  return new Map(
    rows.map((r) => [
      r.wallet_id,
      { income: Number(r.income), expense: Number(r.expense), transfer_in: Number(r.transfer_in), transfer_out: Number(r.transfer_out) },
    ]),
  )
}

const TRANSFER_COLUMNS = 'id, from_wallet_id, to_wallet_id, amount, occurred_on, note, created_by, created_at'

export async function listTransfers(workspaceId: string, month: string): Promise<Transfer[]> {
  return unwrap(
    await getSupabase()
      .from('transfers')
      .select(TRANSFER_COLUMNS)
      .eq('workspace_id', workspaceId)
      .gte('occurred_on', month)
      .lt('occurred_on', addMonths(month, 1))
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false }),
  )
}

export async function saveTransfer(workspaceId: string, input: TransferInput): Promise<void> {
  await insertOnce('transfers', { ...input, workspace_id: workspaceId })
}

export async function deleteTransfer(id: string): Promise<void> {
  unwrap(await getSupabase().from('transfers').delete().eq('id', id).select('id').single())
}

/** Jumlah transaksi lama yang belum punya dompet. */
export async function countUnassigned(): Promise<number> {
  const { count, error } = await getSupabase().from('transactions').select('id', { count: 'exact', head: true }).is('wallet_id', null)
  if (error) throw error
  return count ?? 0
}

export async function assignUnassigned(walletId: string): Promise<void> {
  const { error } = await getSupabase().from('transactions').update({ wallet_id: walletId }).is('wallet_id', null)
  if (error) throw error
}

export type BreakdownRow = Pick<Transaction, 'kind' | 'amount' | 'category' | 'method' | 'wallet_id'>

/** Semua transaksi (kolom ringkas) untuk rincian "semua waktu". */
export async function listBreakdownRows(workspaceId: string): Promise<BreakdownRow[]> {
  return unwrap(await getSupabase().from('transactions').select('kind, amount, category, method, wallet_id').eq('workspace_id', workspaceId).limit(10000))
}
