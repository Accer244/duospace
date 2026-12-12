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
