import { useEffect, useRef } from 'react'
import { getSupabase } from '@/lib/supabase'

// Lawan komputer: "pemain" tambahan di room yang tokennya dipegang HP ini. Semua aturan tetap dijalankan server.
export const botToken = () => crypto.randomUUID()

export async function botRpc(game: 'monopoly' | 'ladder', action: string, token: string, code: string | null, name?: string) {
  const client = getSupabase()
  if (!client) return null
  const { data, error } = await client.rpc(game, { p_action: action, p_token: token, p_code: code, p_name: name ?? null })
  return error || data.error ? null : (data as { code: string })
}

/** Membuat room, memasukkan komputer, lalu langsung mulai. */
export async function createBotRoom(game: 'monopoly' | 'ladder', token: string, name: string, count: number) {
  const room = await botRpc(game, 'create', token, null, name)
  if (!room) return null
  const bots: string[] = []
  for (let i = 1; i <= count; i++) {
    bots.push(botToken())
    if (!(await botRpc(game, 'join', bots[i - 1]!, room.code, `Komputer ${i}`))) return null
  }
  return (await botRpc(game, 'start', token, room.code)) ? { code: room.code, token, bots } : null
}

/** Selama giliran komputer, jalankan `play` setelah jeda singkat (diulang jika gagal). `turnKey` kosong = bukan giliran komputer. */
export function useBotTurn(turnKey: string, play: () => Promise<unknown>) {
  const latest = useRef(play)
  useEffect(() => { latest.current = play })
  useEffect(() => {
    if (!turnKey) return
    let working = false
    const timer = setInterval(() => {
      if (working || document.hidden) return
      working = true
      void latest.current().finally(() => { working = false })
    }, 1500)
    return () => clearInterval(timer)
  }, [turnKey])
}
