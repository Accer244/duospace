import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'

export interface ChatMessage {
  id: number
  name: string
  body: string
  at: string
  mine: boolean
}
export interface ChatSnapshot {
  enabled: boolean
  messages: ChatMessage[]
}

/** Galat dengan pesan ramah pengguna; ditampilkan apa adanya. */
export class ChatError extends Error {
  override name = 'ChatError'
}

/** Ambil pesan. p_after = id terakhir yang sudah ada; 0 = muat ulang semuanya. Gagal (mis. migrasi 019 belum jalan) = null. */
export async function fetchChat(after = 0): Promise<ChatSnapshot | null> {
  if (!env.isSupabaseConfigured) return null
  const { data, error } = await getSupabase().rpc('public_chat_list', { p_after: after })
  const d = data as Partial<ChatSnapshot> | null
  if (error || !d || typeof d.enabled !== 'boolean' || !Array.isArray(d.messages)) return null
  return { enabled: d.enabled, messages: d.messages }
}

function friendly(message: string): string {
  const wait = /terlalu-cepat:(\d+)/.exec(message)
  if (wait) {
    const s = Number(wait[1])
    return s >= 60 ? 'Terlalu banyak pesan. Coba lagi beberapa menit lagi.' : `Terlalu cepat. Coba lagi ${s} detik lagi.`
  }
  if (/obrolan-mati/.test(message)) return 'Obrolan sedang dimatikan.'
  if (/nama-tidak-valid/.test(message)) return 'Nama samaran harus 2 sampai 24 karakter.'
  if (/pesan-tidak-valid/.test(message)) return 'Pesan harus 1 sampai 300 karakter.'
  if (/tautan-dilarang/.test(message)) return 'Tautan dan alamat situs tidak boleh dikirim.'
  if (/kata-terlarang/.test(message)) return 'Pesan memuat kata yang tidak diizinkan.'
  if (/pesan-sama/.test(message)) return 'Pesan yang sama baru saja dikirim.'
  if (/ramai/.test(message)) return 'Obrolan sedang ramai. Coba lagi sebentar.'
  return 'Pesan belum terkirim. Periksa sambungan lalu coba lagi.'
}

export async function sendChat(name: string, body: string): Promise<void> {
  const { error } = await getSupabase().rpc('public_chat_send', { p_name: name, p_body: body })
  if (error) throw new ChatError(friendly(error.message))
}

export async function reportChat(id: number): Promise<void> {
  const { error } = await getSupabase().rpc('public_chat_report', { p_id: id })
  if (error) throw new ChatError('Laporan belum terkirim. Coba lagi.')
}

// Anggota ruang
export interface ChatManage {
  enabled: boolean
  count: number
  reported: number
}
export async function getChatManage(): Promise<ChatManage> {
  const { data, error } = await getSupabase().rpc('chat_manage_get')
  if (error) throw error
  return data as ChatManage
}
export async function setChatEnabled(enabled: boolean): Promise<void> {
  const { error } = await getSupabase().rpc('chat_manage_set_enabled', { p_enabled: enabled })
  if (error) throw error
}
export async function deleteChatMessage(id: number): Promise<void> {
  const { error } = await getSupabase().rpc('chat_manage_delete', { p_id: id })
  if (error) throw error
}
export async function clearChat(): Promise<void> {
  const { error } = await getSupabase().rpc('chat_manage_clear')
  if (error) throw error
}
