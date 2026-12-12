import { getSupabase } from '@/lib/supabase'
import type { Message } from '@/types/goals'

const COLUMNS = 'id, sender_id, is_bot, reply_to, body, read_at, created_at'

/** Pesan terbaru `limit` buah, urut dari yang lama ke yang baru. */
export async function listMessages(workspaceId: string, limit: number): Promise<Message[]> {
  const { data, error } = await getSupabase()
    .from('messages')
    .select(COLUMNS)
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data as Message[]).reverse()
}

/** id dibuat di klien sehingga percobaan ulang tidak menghasilkan pesan ganda. */
export async function sendMessage(workspaceId: string, id: string, body: string): Promise<void> {
  const { error } = await getSupabase().from('messages').insert({ id, workspace_id: workspaceId, body })
  if (error && error.code !== '23505') throw error
}

/**
 * Slug fungsi = bagian akhir alamat di Dashboard (Edge Functions > kolom URL), bukan nama tampilan.
 * Editor Dashboard memberi slug otomatis (mis. "quick-api"); ganti di sini jika fungsimu berslug lain.
 */
const BOT_FUNCTION = 'quick-api'

export const BOT_MENTION = /(^|\s)@bot\b/i

/** Minta bot membalas pesan yang menyebut @bot. Balasan tiba lewat realtime/polling. */
export async function askBot(messageId: string): Promise<void> {
  const { error } = await getSupabase().functions.invoke(BOT_FUNCTION, { body: { message_id: messageId } })
  if (error) throw error
}

/** Penyebab bot gagal menjawab, dalam bahasa yang bisa langsung ditindaklanjuti. */
export async function botErrorMessage(error: unknown): Promise<string> {
  const e = error as { name?: string; context?: Response } | null
  if (e?.name === 'FunctionsFetchError')
    return `Fungsi "${BOT_FUNCTION}" tidak bisa dihubungi. Pastikan sudah di-deploy di Supabase dengan nama persis itu.`
  if (e?.name === 'FunctionsHttpError' && e.context) {
    const status = e.context.status
    let code = ''
    try {
      code = String(((await e.context.clone().json()) as { error?: unknown }).error ?? '')
    } catch {
      // isi respons bukan JSON
    }
    if (status === 404) return `Fungsi "${BOT_FUNCTION}" tidak ditemukan. Cek nama fungsi di Supabase > Edge Functions.`
    if (status === 401) return 'Sesi ditolak oleh fungsi bot. Keluar lalu masuk lagi.'
    if (status === 429) return 'Batas balasan bot per jam sudah tercapai. Coba lagi nanti.'
    if (status === 403) return 'Pesan ditolak bot. Pastikan SQL 008 dan 009 sudah dijalankan.'
    return `Fungsi bot error (HTTP ${status}${code ? `: ${code}` : ''}). Lihat Edge Functions > Logs di Supabase.`
  }
  return 'Bot belum bisa menjawab. Coba lagi.'
}

export async function markRead(workspaceId: string, senderId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('workspace_id', workspaceId)
    .eq('sender_id', senderId)
    .is('read_at', null)
  if (error) throw error
}

export async function deleteMessage(id: string): Promise<void> {
  const { data, error } = await getSupabase().from('messages').delete().eq('id', id).select('id')
  if (error) throw error
  if (data.length === 0) throw new Error('Pesan tidak ditemukan.')
}
