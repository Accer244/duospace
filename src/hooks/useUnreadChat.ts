import { useCallback } from 'react'
import { useLive } from '@/hooks/useLive'
import { useAuth } from '@/hooks/useAuth'
import { getSupabase } from '@/lib/supabase'

/** Jumlah pesan dari pasangan yang belum dibaca (pesan bot tidak dihitung). */
export function useUnreadChat(): number {
  const { membership } = useAuth()
  const partnerId = membership?.partner?.id ?? null
  const fetcher = useCallback(async () => {
    if (!partnerId) return 0
    const { count, error } = await getSupabase()
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('sender_id', partnerId)
      .is('read_at', null)
    if (error) throw error
    return count ?? 0
  }, [partnerId])
  return useLive(fetcher, 'messages', 20_000).data ?? 0
}
